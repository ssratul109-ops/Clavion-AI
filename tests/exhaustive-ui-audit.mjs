import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const CHROME_BIN =
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';
const TARGET_URL = process.env.AUDIT_URL || 'http://localhost:3000/';

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForCdp(port, retries = 30) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) return await res.json();
    } catch {
      // Wait for browser startup
    }
    await sleep(200);
  }
  throw new Error('Timed out waiting for Chromium CDP.');
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
  }

  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
    this.ws.addEventListener('close', () => {
      for (const [, { reject }] of this.pending) {
        reject(new Error('CDP WebSocket closed unexpectedly'));
      }
      this.pending.clear();
    });
  }

  send(method, params = {}, timeoutMs = 20000) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP timeout calling ${method}`));
        }
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (val) => {
          clearTimeout(timer);
          resolve(val);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        res.exceptionDetails.exception?.description ||
          res.exceptionDetails.text ||
          'Runtime evaluation failed',
      );
    }
    return res.result?.value;
  }

  close() {
    this.ws.close();
  }
}

async function setTextareaValue(cdp, text) {
  await cdp.eval(`(() => {
    const ta = document.querySelector('textarea[aria-label="Message input"]');
    if (!ta) throw new Error('Missing Message input textarea');
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    setter.call(ta, ${JSON.stringify(text)});
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
}

async function waitForTurn(cdp, expectedCopyMin = 1, maxMs = 45000) {
  const steps = Math.ceil(maxMs / 250);
  for (let i = 0; i < steps; i++) {
    await sleep(250);
    const s = await cdp.eval(`(() => {
      const hasStop = Boolean(document.querySelector('button[aria-label="Stop generating"]'));
      const copyCount = Array.from(document.querySelectorAll('article button')).filter(b => b.textContent.trim() === 'Copy').length;
      const errBanner = document.querySelector('[role="alert"]')?.innerText || '';
      const lastText = document.querySelector('article')?.innerText || '';
      return { hasStop, copyCount, errBanner, lastText: lastText.slice(0, 500) };
    })()`);
    if (!s.hasStop && (s.copyCount >= expectedCopyMin || s.errBanner)) {
      return { completed: true, ...s };
    }
  }
  return { completed: false, timedOut: true };
}

async function waitForSelector(cdp, selector, maxMs = 4000) {
  const steps = Math.ceil(maxMs / 100);
  for (let i = 0; i < steps; i++) {
    if (await cdp.eval(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)) {
      return true;
    }
    await sleep(100);
  }
  return false;
}

async function run() {
  const port = 9224;
  const userDataDir = fs.mkdtempSync('/tmp/clavion-exhaustive-');
  const chrome = spawn(
    CHROME_BIN,
    [
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--headless=new',
      'about:blank',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );

  const log = (s) => process.stderr.write(`[e2e] ${s}\n`);

  try {
    await waitForCdp(port);
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const page = targets.find((t) => t.type === 'page') || targets[0];
    const cdp = new CdpClient(page.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');

    const consoleErrors = [];
    const pageExceptions = [];
    const httpFailures = [];

    cdp.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
        const txt = (msg.params.args || []).map((a) => a.value || a.description || '').join(' ');
        consoleErrors.push(txt);
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        pageExceptions.push(msg.params?.exceptionDetails?.text || 'Uncaught exception');
      }
      if (msg.method === 'Network.responseReceived') {
        const resp = msg.params?.response;
        if (resp && resp.status >= 400) {
          httpFailures.push({ url: resp.url, status: resp.status });
        }
      }
    });

    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });

    await cdp.send('Page.navigate', { url: TARGET_URL });
    for (let i = 0; i < 40; i++) {
      if (await cdp.eval(`Boolean(document.querySelector('[data-testid="engine-menu-btn"]'))`)) break;
      await sleep(150);
    }
    await sleep(500);

    const results = {};

    // 1. Engine Selector
    log('1:engine_selector');
    await cdp.eval(`document.querySelector('[data-testid="engine-menu-btn"]').click()`);
    await sleep(100);
    await cdp.eval(`document.querySelector('[data-engine-option="gemini-4-hydrogen"]').click()`);
    await sleep(100);
    const engineSelectedHydrogen = await cdp.eval(
      `document.querySelector('[data-testid="engine-menu-btn"]').innerText.includes('Hydrogen')`,
    );
    await cdp.eval(`document.querySelector('[data-testid="engine-menu-btn"]').click()`);
    await sleep(100);
    await cdp.eval(`document.querySelector('[data-engine-option="auto"]').click()`);
    await sleep(100);
    results.engineSelector = { engineSelectedHydrogen, passed: engineSelectedHydrogen };

    // 2. Slash Commands & Prompt Enhance + Undo
    log('2:slash_and_enhance');
    await setTextareaValue(cdp, '/');
    await sleep(150);
    const slashMenuOpen = await cdp.eval(`Boolean(document.querySelector('[role="listbox"][aria-label="Slash commands"]'))`);
    await cdp.eval(`(() => {
      const opts = Array.from(document.querySelectorAll('[role="listbox"][aria-label="Slash commands"] [role="option"]'));
      const web = opts.find(o => o.textContent.includes('/webapp'));
      if (!web) throw new Error('Missing /webapp option');
      web.click();
    })()`);
    await sleep(150);
    const webappTemplateApplied = await cdp.eval(
      `document.querySelector('textarea[aria-label="Message input"]').value.includes('interactive web app')`,
    );
    await setTextareaValue(cdp, 'Explain WebAssembly memory safety in brief');
    await sleep(150);
    await cdp.eval(`document.querySelector('button[aria-label="Enhance prompt with AI"]')?.click()`);
    let enhancedText = '';
    for (let i = 0; i < 60; i++) {
      await sleep(250);
      const hasUndo = await cdp.eval(`Boolean(document.querySelector('button[aria-label="Undo prompt enhancement"]'))`);
      if (hasUndo) {
        enhancedText = await cdp.eval(`document.querySelector('textarea[aria-label="Message input"]').value`);
        break;
      }
    }
    await cdp.eval(`document.querySelector('button[aria-label="Undo prompt enhancement"]')?.click()`);
    await sleep(100);
    const undoRestored = await cdp.eval(
      `document.querySelector('textarea[aria-label="Message input"]').value === 'Explain WebAssembly memory safety in brief'`,
    );
    await setTextareaValue(cdp, '');
    results.slashAndEnhance = {
      slashMenuOpen,
      webappTemplateApplied,
      enhancedWorked: enhancedText.length > 42,
      undoRestored,
      passed: Boolean(slashMenuOpen && webappTemplateApplied && enhancedText.length > 42 && undoRestored),
    };

    // 3. EmptyState Pillars
    log('3:emptystate_pillars');
    await cdp.eval(`Array.from(document.querySelectorAll('[aria-label="Clavion workspace pillars"] button')).find(b => b.textContent.includes('Clavion Studio')).click()`);
    const studioModalReady = await waitForSelector(cdp, '[aria-labelledby="workbench-title"]');
    const studioOpenedFromPillar = studioModalReady && await cdp.eval(`document.body.innerText.includes('Text-to-Visual Vector')`);
    await cdp.eval(`document.querySelector('button[aria-label="Close intelligence lab"]')?.click()`);
    await sleep(150);
    results.pillars = { studioOpenedFromPillar, passed: studioOpenedFromPillar };

    // 4. Temporary Chat isolation check
    log('4:temporary_chat');
    await cdp.eval(`Array.from(document.querySelectorAll('aside button')).find(b => b.textContent.includes('Temp chat'))?.click()`);
    await sleep(200);
    const tempBanner = await cdp.eval(`document.body.innerText.includes('Temporary Chat') && document.body.innerText.includes('Not saved to history or memory')`);
    await setTextareaValue(cdp, 'Reply with only the word QUARTZ');
    await sleep(100);
    await cdp.eval(`document.querySelector('button[aria-label="Send message"]')?.click()`);
    const tempTurn = await waitForTurn(cdp, 1, 35000);
    const notSavedInSidebar = await cdp.eval(`!document.querySelector('aside').innerText.includes('QUARTZ')`);
    await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === 'Exit')?.click()`);
    await sleep(200);
    results.temporaryChat = { tempBanner, completed: tempTurn.completed, notSavedInSidebar, passed: Boolean(tempBanner && tempTurn.completed && notSavedInSidebar) };

    // 5. Projects & Workspaces CRUD
    log('5:projects_crud');
    await cdp.eval(`Array.from(document.querySelectorAll('aside button')).find(b => b.textContent.includes('Projects'))?.click()`);
    await waitForSelector(cdp, '[aria-labelledby="project-modal-title"]');
    await sleep(150);
    await cdp.eval(`(() => {
      const modal = document.querySelector('[aria-labelledby="project-modal-title"]');
      const nameInput = modal.querySelector('input[placeholder*="Project name"]');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(nameInput, 'QA Launchpad');
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
      modal.querySelector('button[type="submit"]').click();
    })()`);
    await sleep(150);
    const projectCreated = await cdp.eval(`document.querySelector('[aria-labelledby="project-modal-title"]').innerText.includes('QA Launchpad')`);
    await cdp.eval(`document.querySelector('[aria-labelledby="project-modal-title"] button[aria-label="Delete QA Launchpad"]')?.click()`);
    await sleep(150);
    const projectDeleted = await cdp.eval(`!document.querySelector('[aria-labelledby="project-modal-title"]').innerText.includes('QA Launchpad')`);
    await cdp.eval(`document.querySelector('button[aria-label="Close projects dialog"]')?.click()`);
    await sleep(150);
    results.projects = { projectCreated, projectDeleted, passed: Boolean(projectCreated && projectDeleted) };

    // 6. Maps Tools Preset + Places cards + Canvas Drawer + Message Actions (Copy, Listen, Verify) + ShareModal
    log('6:maps_canvas_actions_share');
    await cdp.eval(`document.querySelector('[data-testid="tools-menu-btn"]').click()`);
    await sleep(100);
    await cdp.eval(`document.querySelector('[data-tool-option="maps"]').click()`);
    await sleep(100);
    await setTextareaValue(cdp, 'Find 2 cafes near Gulshan, Dhaka');
    await sleep(100);
    await cdp.eval(`document.querySelector('button[aria-label="Send message"]')?.click()`);
    const mapsTurn = await waitForTurn(cdp, 1, 45000);
    const hasPlacesSection = await cdp.eval(`document.body.innerText.includes('Google Maps Places')`);
    await cdp.eval(`document.querySelector('button[aria-label="Clear tool preset"]')?.click()`);
    await sleep(150);

    // Message Action: Copy
    await cdp.eval(`Array.from(document.querySelectorAll('article button')).find(b => b.textContent.trim() === 'Copy')?.click()`);
    await sleep(150);
    // Message Action: Verify (gemini-decision-1 audit rubric)
    await cdp.eval(`Array.from(document.querySelectorAll('article button')).find(b => b.textContent.trim() === 'Verify')?.click()`);
    let rubricRendered = false;
    for (let i = 0; i < 40; i++) {
      await sleep(250);
      if (await cdp.eval(`document.body.innerText.includes('Calibrated Quality Rubric')`)) {
        rubricRendered = true;
        break;
      }
    }
    // Message Action: Listen (TTS fetch + inline audio player)
    await cdp.eval(`Array.from(document.querySelectorAll('article button')).find(b => b.textContent.trim() === 'Listen')?.click()`);
    let ttsLoaded = false;
    for (let i = 0; i < 60; i++) {
      await sleep(250);
      const state = await cdp.eval(`(() => {
        const player = document.querySelector('[data-testid="message-audio-player"]');
        const audio = player?.querySelector('audio');
        return {
          hasReadout: Boolean(player && player.innerText.includes('Voice Readout')),
          hasWav: Boolean(audio && audio.src.startsWith('data:audio/wav;base64,')),
        };
      })()`);
      if (state.hasReadout && state.hasWav) {
        ttsLoaded = true;
        await cdp.eval(`document.querySelector('button[aria-label="Close audio player"]')?.click()`);
        await sleep(100);
        break;
      }
    }

    // Message Action: Audio overview (2-host podcast WAV + inline audio player)
    await cdp.eval(`Array.from(document.querySelectorAll('article button')).find(b => b.textContent.trim() === 'Audio overview')?.click()`);
    let overviewLoaded = false;
    for (let i = 0; i < 80; i++) {
      await sleep(250);
      const state = await cdp.eval(`(() => {
        const player = document.querySelector('[data-testid="message-audio-player"]');
        const audio = player?.querySelector('audio');
        return {
          hasOverview: Boolean(player && player.innerText.includes('2-Host Audio Overview')),
          hasWav: Boolean(audio && audio.src.startsWith('data:audio/wav;base64,')),
        };
      })()`);
      if (state.hasOverview && state.hasWav) {
        overviewLoaded = true;
        await cdp.eval(`document.querySelector('button[aria-label="Close audio player"]')?.click()`);
        await sleep(100);
        break;
      }
    }

    // Canvas drawer on message
    await cdp.eval(`Array.from(document.querySelectorAll('article button')).find(b => b.textContent.trim() === 'Canvas')?.click()`);
    const canvasOpen = await waitForSelector(cdp, 'aside[aria-label="Clavion Interactive Canvas"]');
    await cdp.eval(`Array.from(document.querySelectorAll('aside[aria-label="Clavion Interactive Canvas"] button')).find(b => b.textContent.trim() === 'Edit')?.click()`);
    const editorVisible = await waitForSelector(cdp, 'textarea[aria-label="Canvas editor"]');
    await cdp.eval(`document.querySelector('button[aria-label="Close canvas"]')?.click()`);
    await sleep(150);

    // Share modal + Markdown & HTML download buttons
    await cdp.eval(`document.querySelector('button[aria-label="Share or export conversation"]')?.click()`);
    const shareOpen = await waitForSelector(cdp, '[aria-labelledby="share-modal-title"]');
    await cdp.eval(`Array.from(document.querySelectorAll('[aria-labelledby="share-modal-title"] button')).find(b => b.textContent.includes('Download Markdown'))?.click()`);
    await cdp.eval(`Array.from(document.querySelectorAll('[aria-labelledby="share-modal-title"] button')).find(b => b.textContent.includes('Download standalone HTML'))?.click()`);
    await sleep(100);
    await cdp.eval(`document.querySelector('button[aria-label="Close share dialog"]')?.click()`);
    await sleep(150);

    results.mapsActionsCanvasShare = {
      mapsCompleted: mapsTurn.completed,
      hasPlacesSection,
      rubricRendered,
      ttsLoaded,
      overviewLoaded,
      canvasOpen,
      editorVisible,
      shareOpen,
      passed: Boolean(mapsTurn.completed && hasPlacesSection && rubricRendered && ttsLoaded && overviewLoaded && canvasOpen && editorVisible && shareOpen),
    };

    // 7. Interactive HTML CodeSandbox check (vendor three / html rendering)
    log('7:html_codesandbox');
    await cdp.eval(`Array.from(document.querySelectorAll('aside button')).find(b => b.textContent.includes('New chat'))?.click()`);
    await sleep(200);
    await setTextareaValue(cdp, 'Reply with ONLY one fenced ```html code block showing a simple button that changes text to Clavion Verified on click.');
    await sleep(100);
    await cdp.eval(`document.querySelector('button[aria-label="Send message"]')?.click()`);
    const htmlTurn = await waitForTurn(cdp, 1, 45000);
    await cdp.eval(`Array.from(document.querySelectorAll('article pre button, article button')).find(b => b.textContent.trim() === 'Canvas')?.click()`);
    await waitForSelector(cdp, 'aside[aria-label="Clavion Interactive Canvas"] iframe');
    await sleep(250);
    const htmlIframeExists = await cdp.eval(`Boolean(document.querySelector('aside[aria-label="Clavion Interactive Canvas"] iframe'))`);
    await cdp.eval(`document.querySelector('button[aria-label="Mobile preview"]')?.click()`);
    await sleep(100);
    await cdp.eval(`document.querySelector('button[aria-label="Desktop preview"]')?.click()`);
    await sleep(100);
    const previewErrorText = await cdp.eval(`document.querySelector('aside[aria-label="Clavion Interactive Canvas"] [role="status"]')?.innerText || ''`);
    await cdp.eval(`document.querySelector('button[aria-label="Close canvas"]')?.click()`);
    await sleep(150);
    results.htmlCanvas = {
      completed: htmlTurn.completed,
      htmlIframeExists,
      previewErrorText,
      passed: Boolean(htmlTurn.completed && htmlIframeExists && !previewErrorText),
    };

    // 8. WorkbenchModal ALL 7 Tabs + Live Executions (Structured, Decision, Visual Studio SVG + Canvas Editor)
    log('8:workbench_all_tabs');
    await cdp.eval(`document.querySelector('button[aria-label="Open Clavion Intelligence Lab"]')?.click()`);
    await waitForSelector(cdp, '[aria-labelledby="workbench-title"]');
    await sleep(100);
    // Switch through Deep Research, Multi-Agent Team, UI-to-Code Vision, Audio Overview
    for (const label of ['Deep Research', 'Multi-Agent Team', 'UI-to-Code Vision', 'Audio Overview']) {
      await cdp.eval(`Array.from(document.querySelectorAll('[aria-labelledby="workbench-title"] button')).find(b => b.textContent.includes(${JSON.stringify(label)})).click()`);
      await sleep(80);
    }
    // Tab: Visual Studio (SVG + Image Editor)
    await cdp.eval(`Array.from(document.querySelectorAll('[aria-labelledby="workbench-title"] button')).find(b => b.textContent.includes('Visual Studio')).click()`);
    await sleep(100);
    await cdp.eval(`(() => {
      const ta = document.querySelector('[aria-labelledby="workbench-title"] textarea');
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setter.call(ta, 'Minimal crescent moon emblem');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      Array.from(document.querySelectorAll('[aria-labelledby="workbench-title"] button')).find(b => b.textContent.includes('Generate Visual')).click();
    })()`);
    let visualSvgGenerated = false;
    for (let i = 0; i < 120; i++) {
      await sleep(250);
      if (await cdp.eval(`Boolean(document.querySelector('[aria-labelledby="workbench-title"] img[alt="Generated Clavion Studio vector graphic"]'))`)) {
        visualSvgGenerated = true;
        break;
      }
    }
    // Switch to Image Editor & test uploading tiny valid PNG via canvas
    await cdp.eval(`Array.from(document.querySelectorAll('[aria-labelledby="workbench-title"] button')).find(b => b.textContent.includes('Image Enhancer')).click()`);
    await sleep(100);
    const editorLoaded = await cdp.eval(`(() => {
      const c = document.createElement('canvas');
      c.width = 24; c.height = 24;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#2563eb'; ctx.fillRect(0, 0, 24, 24);
      const dataUrl = c.toDataURL('image/png');
      const bin = atob(dataUrl.split(',')[1]);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const dt = new DataTransfer();
      dt.items.add(new File([bytes], 'test.png', { type: 'image/png' }));
      const inp = document.querySelector('[aria-labelledby="workbench-title"] input[type="file"]');
      inp.files = dt.files;
      inp.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    await sleep(300);
    const editorCanvasActive = await cdp.eval(`Boolean(document.querySelector('[aria-labelledby="workbench-title"] canvas'))`);
    if (editorCanvasActive) {
      await cdp.eval(`Array.from(document.querySelectorAll('[aria-labelledby="workbench-title"] button')).find(b => b.textContent.includes('Auto Enhance'))?.click()`);
      await sleep(100);
    }

    // Tab: Structured Extractor
    await cdp.eval(`Array.from(document.querySelectorAll('[aria-labelledby="workbench-title"] button')).find(b => b.textContent.includes('Structured Extractor')).click()`);
    await sleep(100);
    await cdp.eval(`(() => {
      const ta = document.querySelector('[aria-labelledby="workbench-title"] textarea');
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setter.call(ta, 'Launch v2 auth by Friday. Owner: Tariq. Risk: token expiry.');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      Array.from(document.querySelectorAll('[aria-labelledby="workbench-title"] button')).find(b => b.textContent.includes('Extract Structured JSON')).click();
    })()`);
    let structJsonDone = false;
    for (let i = 0; i < 60; i++) {
      await sleep(250);
      if (await cdp.eval(`document.querySelector('[aria-labelledby="workbench-title"]').innerText.includes('Structured Output')`)) {
        structJsonDone = true;
        break;
      }
    }

    // Tab: Decision Calibrator
    await cdp.eval(`Array.from(document.querySelectorAll('[aria-labelledby="workbench-title"] button')).find(b => b.textContent.includes('Decision Calibrator')).click()`);
    await sleep(100);
    await cdp.eval(`(() => {
      const modal = document.querySelector('[aria-labelledby="workbench-title"]');
      const ta = modal.querySelector('textarea');
      const inp = modal.querySelector('input[type="text"]');
      const taSet = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      const inpSet = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      taSet.call(ta, 'All unit tests pass and staging metrics show 0% error rate.');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      inpSet.call(inp, 'Is this safe to deploy to production?');
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      Array.from(modal.querySelectorAll('button')).find(b => b.textContent.includes('Run Calibrated Evaluation')).click();
    })()`);
    let decisionDone = false;
    for (let i = 0; i < 40; i++) {
      await sleep(250);
      if (await cdp.eval(`document.querySelector('[aria-labelledby="workbench-title"]').innerText.includes('Calibrated Decision Output')`)) {
        decisionDone = true;
        break;
      }
    }

    await cdp.eval(`document.querySelector('button[aria-label="Close intelligence lab"]')?.click()`);
    await sleep(150);
    results.workbench = {
      visualSvgGenerated,
      editorLoaded,
      editorCanvasActive,
      structJsonDone,
      decisionDone,
      passed: Boolean(visualSvgGenerated && editorCanvasActive && structJsonDone && decisionDone),
    };

    // 9. LiveStudioModal + Ambient Audio + Settings/PWA Guide + /admin route
    log('9:livestudio_ambient_pwa_admin');
    await cdp.eval(`document.querySelector('button[aria-label="Open Clavion Live Studio"]')?.click()`);
    await waitForSelector(cdp, '[aria-labelledby="live-studio-title"]');
    await sleep(250);
    const voiceOptionsCount = await cdp.eval(`document.querySelectorAll('[aria-labelledby="live-studio-title"] select option').length`);
    await cdp.eval(`Array.from(document.querySelectorAll('[aria-labelledby="live-studio-title"] button')).find(b => b.textContent.includes('Live Translator'))?.click()`);
    await sleep(100);
    await cdp.eval(`Array.from(document.querySelectorAll('[aria-labelledby="live-studio-title"] button')).find(b => b.textContent.includes('Live Dictation'))?.click()`);
    await sleep(100);
    await cdp.eval(`document.querySelector('button[aria-label="Close live studio"]')?.click()`);
    await sleep(150);

    await cdp.eval(`document.querySelector('[data-testid="ambient-audio-toggle"]')?.click()`);
    await sleep(150);
    const ambientPressedOn = await cdp.eval(`document.querySelector('[data-testid="ambient-audio-toggle"]')?.getAttribute('aria-pressed') === 'true'`);
    await cdp.eval(`document.querySelector('[data-testid="ambient-audio-toggle"]')?.click()`);
    await sleep(100);

    await cdp.eval(`document.querySelector('button[aria-label="Install Clavion mobile app"]')?.click()`);
    await sleep(150);
    const pwaGuideOpen = await cdp.eval(`Boolean(document.querySelector('[aria-labelledby="pwa-install-guide-title"]'))`);
    await cdp.eval(`document.querySelector('button[aria-label="Close install guide"]')?.click()`);
    await sleep(150);

    // /admin route check
    await cdp.send('Page.navigate', { url: `${TARGET_URL.replace(/\/$/, '')}/admin` });
    let adminLoadedText = '';
    for (let i = 0; i < 40; i++) {
      const txt = await cdp.eval(`document.body ? document.body.innerText : ''`);
      if (txt && (txt.includes('Admin') || txt.includes('Clavion') || txt.includes('Sign in'))) {
        adminLoadedText = txt;
        break;
      }
      await sleep(150);
    }
    await sleep(250);
    const adminRouteClean = adminLoadedText.length > 20;

    results.liveStudioAmbientPwaAdmin = {
      voiceOptionsCount,
      ambientPressedOn,
      pwaGuideOpen,
      adminRouteClean,
      passed: Boolean(voiceOptionsCount >= 5 && pwaGuideOpen && adminRouteClean),
    };

    console.log(
      JSON.stringify(
        {
          results,
          consoleErrors,
          pageExceptions,
          httpFailures: httpFailures.filter((h) => !h.url.includes('/api/admin/session')),
        },
        null,
        2,
      ),
    );
    cdp.close();
  } finally {
    chrome.kill('SIGKILL');
    await sleep(200);
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
