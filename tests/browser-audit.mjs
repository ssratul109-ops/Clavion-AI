import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const CHROME_BIN =
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';
const TARGET_URL = process.env.AUDIT_URL || 'http://localhost:3000/';
const MODE = process.argv.includes('--full') ? 'full' : 'layout';
const OUT_DIR = process.env.AUDIT_OUT_DIR || path.resolve('tests/audit-out');

fs.mkdirSync(OUT_DIR, { recursive: true });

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
    this.events = [];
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
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
    this.ws.addEventListener('close', () => {
      for (const [, { reject }] of this.pending) {
        reject(new Error('CDP WebSocket closed unexpectedly'));
      }
      this.pending.clear();
    });
    this.ws.addEventListener('error', () => {
      for (const [, { reject }] of this.pending) {
        reject(new Error('CDP WebSocket error'));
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

const VIEWPORTS = [
  { name: 'desktop_1366x768', width: 1366, height: 768, mobile: false },
  { name: 'desktop_1440x900', width: 1440, height: 900, mobile: false },
  { name: 'desktop_1600x900', width: 1600, height: 900, mobile: false },
  { name: 'desktop_1920x1080', width: 1920, height: 1080, mobile: false },
  { name: 'mobile_390x844', width: 390, height: 844, mobile: true },
];

async function measureViewport(cdp, vp) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: vp.width,
    height: vp.height,
    deviceScaleFactor: 1,
    mobile: vp.mobile,
  });

  const t0 = Date.now();
  await cdp.send('Page.navigate', { url: TARGET_URL });
  for (let i = 0; i < 40; i++) {
    const ready = await cdp.eval(`Boolean(document.querySelector('header') && document.querySelector('textarea'))`);
    if (ready) break;
    await sleep(150);
  }
  await sleep(650);
  const loadMs = Date.now() - t0;

  const metrics = await cdp.eval(`(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const docEl = document.documentElement;
    const main = document.querySelector('main');
    const aside = document.querySelector('aside');
    const header = document.querySelector('header');
    const orb = document.querySelector('[data-testid="intelligence-orb"], svg[viewBox="0 0 80 80"]');
    const h1 = document.querySelector('h1');
    const tabs = document.querySelector('[role="tablist"]');
    const cards = Array.from(document.querySelectorAll('main button')).filter(b => b.querySelector('svg') && b.innerText.length > 20 && !b.closest('[role="tablist"]'));
    const textarea = document.querySelector('textarea');
    const sendBtn = document.querySelector('button[aria-label="Send message"]');
    const modeMenuBtn = document.querySelector('[data-testid="mode-menu-btn"]');
    const toolsMenuBtn = document.querySelector('[data-testid="tools-menu-btn"]');

    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        left: Math.round(r.left),
        right: Math.round(r.right),
        width: Math.round(r.width),
        height: Math.round(r.height),
        visibleInViewport: r.width > 0 && r.height > 0 && r.top >= -1 && r.bottom <= vh + 1 && r.left >= -1 && r.right <= vw + 1
      };
    };

    const cardBoxes = cards.map(box);
    const firstTab = tabs?.querySelector('[role="tab"]');
    const firstTabClippedLeft = firstTab && tabs ? firstTab.getBoundingClientRect().left < tabs.getBoundingClientRect().left - 1 : false;

    const composerCard = textarea?.closest('.rounded-2xl');
    const composerToolbar = document.querySelector('[data-testid="composer-toolbar"]');
    const composerRect = (composerCard || composerToolbar)?.getBoundingClientRect();
    const visibleToolbarBtns = composerToolbar
      ? Array.from(composerToolbar.querySelectorAll('button')).filter(
          (b) => b.getBoundingClientRect().width > 0 && b.getBoundingClientRect().height > 0,
        )
      : [];
    const clippedToolbarBtns = composerRect
      ? visibleToolbarBtns
          .filter((b) => {
            const r = b.getBoundingClientRect();
            return r.left < composerRect.left + 2 || r.right > composerRect.right - 2;
          })
          .map((b) => b.innerText || b.getAttribute('aria-label'))
      : ['missing_toolbar'];

    return {
      viewport: { vw, vh },
      wholePageOverflowX: docEl.scrollWidth > docEl.clientWidth,
      wholePageOverflowY: docEl.scrollHeight > docEl.clientHeight,
      docScrollWidth: docEl.scrollWidth,
      docClientWidth: docEl.clientWidth,
      docScrollHeight: docEl.scrollHeight,
      docClientHeight: docEl.clientHeight,
      mainScrollHeight: main ? main.scrollHeight : null,
      mainClientHeight: main ? main.clientHeight : null,
      mainNeedsScroll: main ? main.scrollHeight > main.clientHeight + 2 : false,
      header: box(header),
      sidebarVisible: aside ? getComputedStyle(aside).display !== 'none' && aside.getBoundingClientRect().width > 0 : false,
      sidebarBox: box(aside),
      orb: box(orb),
      h1: box(h1),
      tabs: box(tabs),
      firstTabClippedLeft,
      cardCount: cardBoxes.length,
      allCardsVisibleInViewport: cardBoxes.length > 0 && cardBoxes.every(c => c && c.visibleInViewport),
      lastCardBottom: cardBoxes.length ? Math.max(...cardBoxes.map(c => c.bottom)) : null,
      composerBox: box(textarea?.closest('.rounded-2xl') || textarea),
      composerToolbarClipped: clippedToolbarBtns,
      modeMenuBtn: box(modeMenuBtn),
      toolsMenuBtn: box(toolsMenuBtn),
      sendBtn: box(sendBtn),
      perfNav: (() => {
        const nav = performance.getEntriesByType('navigation')[0];
        return nav ? { domInteractive: Math.round(nav.domInteractive), loadEventEnd: Math.round(nav.loadEventEnd) } : null;
      })(),
    };
  })()`);

  const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
  const shotPath = path.join(OUT_DIR, `${MODE}_${vp.name}.png`);
  fs.writeFileSync(shotPath, Buffer.from(shot.data, 'base64'));

  return { name: vp.name, loadMs, screenshot: shotPath, ...metrics };
}

async function waitForAssistantTurnComplete(cdp, expectedAssistantCount = 1, maxMs = 45000) {
  const steps = Math.ceil(maxMs / 250);
  for (let i = 0; i < steps; i++) {
    await sleep(250);
    const state = await cdp.eval(`(() => {
      const articles = Array.from(document.querySelectorAll('article'));
      const assistantArticles = articles.filter(a => a.innerText.includes('Clavion') || a.querySelector('button'));
      const copyBtns = Array.from(document.querySelectorAll('article button')).filter(b => b.textContent.trim() === 'Copy');
      const hasStop = Boolean(document.querySelector('button[aria-label="Stop generating"]'));
      const errBanner = document.querySelector('[role="alert"]')?.innerText || '';
      const lastArticleText = articles[articles.length - 1]?.innerText || '';
      return {
        articleCount: articles.length,
        copyCount: copyBtns.length,
        hasStop,
        errBanner,
        lastArticleText: lastArticleText.slice(0, 600),
      };
    })()`);
    if (!state.hasStop && (state.copyCount >= expectedAssistantCount || state.errBanner)) {
      return { completed: true, ...state };
    }
  }
  return { completed: false, timedOut: true };
}

async function setTextareaValue(cdp, text) {
  await cdp.eval(`(() => {
    const ta = document.querySelector('textarea[aria-label="Message input"]');
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    setter.call(ta, ${JSON.stringify(text)});
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
}

async function run() {
  const port = 9223;
  const userDataDir = fs.mkdtempSync('/tmp/clavion-chrome-');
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

  try {
    await waitForCdp(port);
    const listRes = await fetch(`http://127.0.0.1:${port}/json/list`);
    const targets = await listRes.json();
    const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
    if (!pageTarget?.webSocketDebuggerUrl) {
      throw new Error('No page target available.');
    }

    const cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('DOM.enable');

    const consoleErrors = [];
    const pageExceptions = [];
    cdp.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
        const text = (msg.params.args || []).map((a) => a.value || a.description || '').join(' ');
        consoleErrors.push(text);
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        pageExceptions.push(msg.params?.exceptionDetails?.text || 'Uncaught exception');
      }
    });

    const logStep = (name) => process.stderr.write(`[audit] ${name}\n`);

    const viewportResults = [];
    for (const vp of VIEWPORTS) {
      logStep(`viewport:${vp.name}`);
      viewportResults.push(await measureViewport(cdp, vp));
    }

    let workflowResults = null;
    if (MODE === 'full') {
      logStep('full:themes');
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 1440,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await cdp.send('Page.navigate', { url: TARGET_URL });
      for (let i = 0; i < 40; i++) {
        if (await cdp.eval(`Boolean(document.querySelector('button[aria-label="Select color theme"]'))`)) break;
        await sleep(150);
      }
      await sleep(600);

      workflowResults = {};

      // 1. Three-theme verification: Header selector + computed styles + Settings preview cards + reload persistence
      const readThemeSnapshot = async () =>
        cdp.eval(`(() => {
          const root = document.documentElement;
          const bodyStyle = getComputedStyle(document.body);
          const backdropStyle = getComputedStyle(document.querySelector('.clavion-ambient-backdrop'));
          const asideStyle = getComputedStyle(document.querySelector('aside'));
          const composerEl = document.querySelector('textarea[aria-label="Message input"]')?.closest('.rounded-2xl');
          const composerStyle = composerEl ? getComputedStyle(composerEl) : null;
          return {
            hasDarkClass: root.classList.contains('dark'),
            hasGoldenClass: root.classList.contains('golden'),
            bodyBg: bodyStyle.backgroundColor,
            bodyBgImg: bodyStyle.backgroundImage,
            backdropBgImg: backdropStyle.backgroundImage,
            bodyColor: bodyStyle.color,
            asideBg: asideStyle.backgroundColor,
            composerBg: composerStyle ? composerStyle.backgroundColor : null,
            composerShadow: composerStyle ? composerStyle.boxShadow : null,
          };
        })()`);

      const selectHeaderTheme = async (themeId) => {
        await cdp.eval(`document.querySelector('button[aria-label="Select color theme"]').click()`);
        await sleep(100);
        await cdp.eval(`document.querySelector('[data-header-theme-option="${themeId}"]').click()`);
        await sleep(450);
      };

      // Switch to Pure Black via Header Menu
      await selectHeaderTheme('dark');
      const pureBlackSnap = await readThemeSnapshot();
      const pureBlackShot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(OUT_DIR, 'full_pure_black.png'), Buffer.from(pureBlackShot.data, 'base64'));

      // Reload & assert Pure Black persisted
      const waitReloadLoaded = () =>
        new Promise((resolve) => {
          const onMsg = (ev) => {
            const msg = JSON.parse(String(ev.data));
            if (msg.method === 'Page.loadEventFired') {
              cdp.ws.removeEventListener('message', onMsg);
              resolve();
            }
          };
          cdp.ws.addEventListener('message', onMsg);
          setTimeout(resolve, 4000);
        });
      const reloadPromise1 = waitReloadLoaded();
      await cdp.send('Page.reload', {});
      await reloadPromise1;
      for (let i = 0; i < 30; i++) {
        if (await cdp.eval(`Boolean(document.querySelector('.clavion-ambient-backdrop') && document.querySelector('aside') && document.querySelector('button[aria-label="Select color theme"]'))`)) break;
        await sleep(150);
      }
      await sleep(300);
      const pureBlackAfterReload = await readThemeSnapshot();

      // Switch to Golden Light via Settings Modal preview cards + custom instructions persistence check
      await cdp.eval(`Array.from(document.querySelectorAll('aside button')).find(b => b.textContent.includes('Preferences')).click()`);
      for (let i = 0; i < 20; i++) {
        if (await cdp.eval(`Boolean(document.querySelector('#custom-instructions'))`)) break;
        await sleep(100);
      }
      const settingsOpenShot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(OUT_DIR, 'full_settings_modal.png'), Buffer.from(settingsOpenShot.data, 'base64'));

      await cdp.eval(`(() => {
        const goldenCard = document.querySelector('[data-theme-option="golden"]');
        if (!goldenCard) throw new Error('Missing golden preview card');
        goldenCard.click();
        const ta = document.querySelector('#custom-instructions');
        if (!ta) throw new Error('Missing #custom-instructions');
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
        setter.call(ta, 'Keep answers structured and precise.');
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        const saveBtn = Array.from(document.querySelectorAll('[aria-labelledby="settings-modal-title"] button')).find(b => b.textContent.includes('Save preferences'));
        saveBtn.click();
      })()`);
      await sleep(450);
      const goldenSnap = await readThemeSnapshot();
      const goldenShot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(OUT_DIR, 'full_golden_light.png'), Buffer.from(goldenShot.data, 'base64'));

      // Reload & assert Golden Light + custom instructions persisted
      const reloadPromise2 = waitReloadLoaded();
      await cdp.send('Page.reload', {});
      await reloadPromise2;
      for (let i = 0; i < 30; i++) {
        if (await cdp.eval(`Boolean(document.querySelector('.clavion-ambient-backdrop') && document.querySelector('aside button'))`)) break;
        await sleep(150);
      }
      await sleep(350);
      const goldenAfterReload = await readThemeSnapshot();
      const persistedPrefsRaw = await cdp.eval(`localStorage.getItem('clavion_workspace_prefs_v1')`);

      // Switch to Classic Light via Header Menu & capture
      await selectHeaderTheme('light');
      const classicLightSnap = await readThemeSnapshot();
      const classicLightShot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(OUT_DIR, 'full_classic_light.png'), Buffer.from(classicLightShot.data, 'base64'));

      const pureBlackPassed =
        pureBlackSnap.hasDarkClass &&
        !pureBlackSnap.hasGoldenClass &&
        pureBlackSnap.bodyBg === 'rgb(5, 5, 7)' &&
        pureBlackSnap.bodyColor === 'rgb(228, 225, 233)' &&
        Boolean(pureBlackSnap.asideBg && pureBlackSnap.composerBg) &&
        pureBlackAfterReload.hasDarkClass &&
        pureBlackAfterReload.bodyBg === 'rgb(5, 5, 7)' &&
        pureBlackAfterReload.bodyColor === 'rgb(228, 225, 233)';

      const goldenPassed =
        goldenSnap.hasGoldenClass &&
        !goldenSnap.hasDarkClass &&
        goldenSnap.bodyBg === 'rgb(244, 227, 181)' &&
        goldenSnap.bodyBgImg === 'none' &&
        goldenSnap.backdropBgImg === 'none' &&
        goldenSnap.asideBg === 'rgb(235, 212, 155)' &&
        goldenSnap.composerBg === 'rgb(255, 248, 232)' &&
        goldenSnap.bodyColor === 'rgb(73, 52, 20)' &&
        goldenSnap.composerShadow === 'none' &&
        goldenAfterReload.bodyBg === 'rgb(244, 227, 181)' &&
        goldenAfterReload.composerBg === 'rgb(255, 248, 232)';

      const classicLightPassed =
        !classicLightSnap.hasDarkClass &&
        !classicLightSnap.hasGoldenClass &&
        classicLightSnap.bodyBg === 'rgb(250, 248, 244)' &&
        classicLightSnap.asideBg === 'rgb(243, 240, 234)' &&
        classicLightSnap.composerBg === 'rgb(255, 255, 255)' &&
        classicLightSnap.bodyColor === 'rgb(25, 27, 34)';

      workflowResults.themeAndPrefsPersistence = {
        pureBlackSnap,
        pureBlackAfterReload,
        goldenSnap,
        goldenAfterReload,
        classicLightSnap,
        persistedInstructionsMatch: Boolean(
          persistedPrefsRaw && persistedPrefsRaw.includes('Keep answers structured and precise.'),
        ),
        pureBlackPassed,
        goldenPassed,
        classicLightPassed,
        passed:
          pureBlackPassed &&
          goldenPassed &&
          classicLightPassed &&
          Boolean(persistedPrefsRaw?.includes('Keep answers structured and precise.')),
      };

      // Switch to Pure Black before chat workflow so full_conversation.png checks Pure Black messages/code/table too
      await selectHeaderTheme('dark');

      // 2. Category shortcut tabs
      await cdp.eval(`Array.from(document.querySelectorAll('[role="tab"]')).find(b => b.textContent.includes('Research')).click()`);
      await sleep(150);
      const researchTabSelected = await cdp.eval(`Array.from(document.querySelectorAll('[role="tab"]')).find(b => b.textContent.includes('Research')).getAttribute('aria-selected')`);
      workflowResults.categoryTabs = { researchTabSelected, passed: researchTabSelected === 'true' };

      // 4. Memory CRUD (Add, Filter, Edit, Delete)
      await cdp.eval(`Array.from(document.querySelectorAll('aside button')).find(b => b.textContent.includes('Memory')).click()`);
      for (let i = 0; i < 20; i++) {
        if (await cdp.eval(`Boolean(document.querySelector('[aria-labelledby="memory-modal-title"] input[type="text"]'))`)) break;
        await sleep(100);
      }
      await cdp.eval(`(() => {
        const input = document.querySelector('[aria-labelledby="memory-modal-title"] input[type="text"]');
        if (!input) throw new Error('Missing memory input');
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(input, 'Prefer concise TypeScript examples in audits');
        input.dispatchEvent(new Event('input', { bubbles: true }));
        const addBtn = Array.from(document.querySelectorAll('[aria-labelledby="memory-modal-title"] button')).find(b => b.textContent.trim() === 'Add');
        addBtn.click();
      })()`);
      await sleep(200);
      const memAdded = await cdp.eval(`document.querySelector('[aria-labelledby="memory-modal-title"]').innerText.includes('Prefer concise TypeScript examples in audits')`);
      await cdp.eval(`document.querySelector('button[aria-label="Edit memory"]')?.click()`);
      await sleep(100);
      await cdp.eval(`(() => {
        const modal = document.querySelector('[aria-labelledby="memory-modal-title"]');
        const inputs = modal.querySelectorAll('input');
        const editInput = inputs[inputs.length - 1];
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(editInput, 'Prefer concise TypeScript and SQL examples');
        editInput.dispatchEvent(new Event('input', { bubbles: true }));
        const saveBtn = modal.querySelector('button[aria-label="Save memory"]');
        saveBtn?.click();
      })()`);
      await sleep(150);
      const memEdited = await cdp.eval(`document.querySelector('[aria-labelledby="memory-modal-title"]').innerText.includes('Prefer concise TypeScript and SQL examples')`);
      await cdp.eval(`document.querySelector('button[aria-label="Delete memory"]')?.click()`);
      await sleep(150);
      const memDeleted = await cdp.eval(`!document.querySelector('[aria-labelledby="memory-modal-title"]').innerText.includes('Prefer concise TypeScript and SQL examples')`);
      await cdp.eval(`document.querySelector('button[aria-label="Close memory manager"]').click()`);
      await sleep(150);
      workflowResults.memoryCrud = { memAdded, memEdited, memDeleted, passed: Boolean(memAdded && memEdited && memDeleted) };

      // 5. Sidebar collapse & reopen desktop
      await cdp.eval(`document.querySelector('button[aria-label="Collapse sidebar"]').click()`);
      await sleep(150);
      const openBtnVisible = await cdp.eval(`Boolean(document.querySelector('button[aria-label="Open sidebar"]'))`);
      await cdp.eval(`document.querySelector('button[aria-label="Open sidebar"]').click()`);
      await sleep(150);
      workflowResults.sidebarCollapse = { openBtnVisible, passed: Boolean(openBtnVisible) };

      // 5b. Live Studio & Intelligence Lab modals
      await cdp.eval(`document.querySelector('button[aria-label="Open Clavion Live Studio"]')?.click()`);
      for (let i = 0; i < 20; i++) {
        if (await cdp.eval(`document.body.innerText.includes('Clavion Live Studio')`)) break;
        await sleep(100);
      }
      await sleep(150);
      const liveStudioOpen = await cdp.eval(`document.body.innerText.includes('Live Voice & Vision') && document.body.innerText.includes('Live Translator') && document.body.innerText.includes('Live Dictation')`);
      await cdp.eval(`document.querySelector('button[aria-label="Close live studio"]')?.click()`);
      await sleep(150);
      const liveStudioClosed = await cdp.eval(`!document.querySelector('[aria-labelledby="live-studio-title"]')`);

      await cdp.eval(`document.querySelector('button[aria-label="Open Clavion Intelligence Lab"]')?.click()`);
      for (let i = 0; i < 20; i++) {
        if (await cdp.eval(`document.body.innerText.includes('Clavion Intelligence Lab')`)) break;
        await sleep(100);
      }
      await sleep(150);
      const workbenchOpen = await cdp.eval(`document.body.innerText.includes('Structured Extractor') && document.body.innerText.includes('Decision Calibrator') && document.body.innerText.includes('Audio Overview')`);
      await cdp.eval(`document.querySelector('button[aria-label="Close intelligence lab"]')?.click()`);
      await sleep(150);
      const workbenchClosed = await cdp.eval(`!document.querySelector('[aria-labelledby="workbench-title"]')`);

      workflowResults.advancedModals = {
        liveStudioOpen,
        liveStudioClosed,
        workbenchOpen,
        workbenchClosed,
        passed: Boolean(liveStudioOpen && liveStudioClosed && workbenchOpen && workbenchClosed),
      };

      const ensureReadyToSend = async () => {
        const stopBtn = await cdp.eval(`Boolean(document.querySelector('button[aria-label="Stop generating"]'))`);
        if (stopBtn) {
          await cdp.eval(`document.querySelector('button[aria-label="Stop generating"]')?.click()`);
          await sleep(250);
        }
        for (let i = 0; i < 20; i++) {
          if (await cdp.eval(`Boolean(document.querySelector('button[aria-label="Send message"]'))`)) return true;
          await sleep(100);
        }
        return false;
      };

      // 6. Real Auto chat + markdown/code output
      await ensureReadyToSend();
      await setTextareaValue(cdp, 'Provide a tiny 3-line TypeScript function add(a, b) inside a code block and a 2-row summary table.');
      await sleep(100);
      await cdp.eval(`document.querySelector('button[aria-label="Send message"]')?.click()`);
      const turn1 = await waitForAssistantTurnComplete(cdp, 1, 45000);
      const hasCodeAndTable = await cdp.eval(`Boolean(document.querySelector('article pre code') && document.querySelector('article table'))`);
      workflowResults.liveChatAuto = { ...turn1, hasCodeAndTable };
      await sleep(4000);

      // Edit & resubmit user message check
      await ensureReadyToSend();
      const editBtnExists = await cdp.eval(`Boolean(document.querySelector('button[aria-label="Edit message"]'))`);
      if (editBtnExists) {
        await cdp.eval(`document.querySelector('button[aria-label="Edit message"]').click()`);
        for (let i = 0; i < 15; i++) {
          if (await cdp.eval(`Boolean(document.querySelector('textarea[aria-label="Edit user message"]'))`)) break;
          await sleep(100);
        }
        await cdp.eval(`(() => {
          const ta = document.querySelector('textarea[aria-label="Edit user message"]');
          if (!ta) throw new Error('Missing Edit user message textarea');
          const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
          setter.call(ta, 'What is the capital of Japan? Reply in one short sentence.');
          ta.dispatchEvent(new Event('input', { bubbles: true }));
          const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Save & Run'));
          btn?.click();
        })()`);
        await sleep(300);
        const editDone = await waitForAssistantTurnComplete(cdp, 1, 45000);
        workflowResults.editResubmit = { clicked: true, ...editDone };
      } else {
        workflowResults.editResubmit = { clicked: false };
      }
      await sleep(4000);

      // Regenerate button check
      await ensureReadyToSend();
      const regenExists = await cdp.eval(`Boolean(Array.from(document.querySelectorAll('article button')).find(b => b.textContent.includes('Regenerate')))`);
      if (regenExists) {
        await cdp.eval(`Array.from(document.querySelectorAll('article button')).find(b => b.textContent.includes('Regenerate')).click()`);
        await sleep(300);
        const regenDone = await waitForAssistantTurnComplete(cdp, 1, 45000);
        workflowResults.regenerate = { clicked: true, ...regenDone };
      } else {
        workflowResults.regenerate = { clicked: false };
      }

      const convShot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(OUT_DIR, 'full_conversation.png'), Buffer.from(convShot.data, 'base64'));
      await sleep(4000);

      // 7. Deep Think mode + brief check
      logStep('full:deep_think');
      await cdp.eval(`Array.from(document.querySelectorAll('aside button')).find(b => b.textContent.includes('New chat'))?.click()`);
      await sleep(200);
      await ensureReadyToSend();
      await cdp.eval(`document.querySelector('[data-testid="mode-menu-btn"]')?.click()`);
      await sleep(100);
      await cdp.eval(`document.querySelector('[data-mode-option="deep_think"]')?.click()`);
      await sleep(100);
      await setTextareaValue(cdp, 'Compare PostgreSQL and Firestore for multi-tenant SaaS architectures in 5 bullet points.');
      await sleep(100);
      await cdp.eval(`document.querySelector('button[aria-label="Send message"]')?.click()`);
      const deepDone = await waitForAssistantTurnComplete(cdp, 1, 50000);
      const hasBriefToggle = await cdp.eval(`document.body.innerText.includes('Analysis brief & assumptions')`);
      if (hasBriefToggle) {
        await cdp.eval(`Array.from(document.querySelectorAll('article button')).find(b => b.textContent.includes('Analysis brief'))?.click()`);
        await sleep(150);
      }
      workflowResults.deepThinkAndBrief = { ...deepDone, hasBriefToggle };

      // Sidebar rename, pin, search, delete on the created guest conversation
      await cdp.eval(`document.querySelector('button[aria-label="Pin conversation"]')?.click()`);
      await sleep(120);
      await cdp.eval(`document.querySelector('button[aria-label="Rename conversation"]')?.click()`);
      await sleep(100);
      await cdp.eval(`(() => {
        const input = document.querySelector('aside input:not([aria-label="Search conversations"])');
        if (!input) return;
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(input, 'Renamed Architecture Thread');
        input.dispatchEvent(new Event('input', { bubbles: true }));
        document.querySelector('button[aria-label="Save title"]')?.click();
      })()`);
      await sleep(120);
      const renamedVisible = await cdp.eval(`document.querySelector('aside')?.innerText.includes('Renamed Architecture Thread')`);
      const searchWorks = await cdp.eval(`(() => {
        const searchInput = document.querySelector('aside input[aria-label="Search conversations"]');
        if (!searchInput) return false;
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(searchInput, 'NO_MATCH_XYZ_999');
        searchInput.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      })()`);
      await sleep(120);
      const emptySearchShown = await cdp.eval(`document.querySelector('aside')?.innerText.includes('No conversations match that query.')`);
      await cdp.eval(`(() => {
        const searchInput = document.querySelector('aside input[aria-label="Search conversations"]');
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(searchInput, '');
        searchInput.dispatchEvent(new Event('input', { bubbles: true }));
      })()`);
      await sleep(120);
      await cdp.eval(`document.querySelector('button[aria-label="Delete conversation"]')?.click()`);
      await sleep(4000);
      workflowResults.conversationManagement = {
        renamedVisible,
        searchWorks,
        emptySearchShown,
        passed: Boolean(renamedVisible && searchWorks && emptySearchShown),
      };

      // 8. Research mode live search + citations check
      logStep('full:research_citations');
      await cdp.eval(`Array.from(document.querySelectorAll('aside button')).find(b => b.textContent.includes('New chat'))?.click()`);
      await sleep(200);
      await ensureReadyToSend();
      await cdp.eval(`document.querySelector('[data-testid="mode-menu-btn"]')?.click()`);
      await sleep(100);
      await cdp.eval(`document.querySelector('[data-mode-option="research"]')?.click()`);
      await sleep(100);
      await setTextareaValue(cdp, 'What is the latest stable version of TypeScript? Cite official sources.');
      await sleep(100);
      await cdp.eval(`document.querySelector('button[aria-label="Send message"]')?.click()`);
      const researchDone = await waitForAssistantTurnComplete(cdp, 1, 50000);
      const citationCount = await cdp.eval(`document.querySelectorAll('article a[target="_blank"]').length`);
      workflowResults.researchCitations = { ...researchDone, citationCount };

      // 9. File attachment UI test
      logStep('full:file_attach');
      await ensureReadyToSend();
      const fileAttachResult = await cdp.eval(`(() => {
        const input = document.querySelector('input[type="file"]');
        if (!input) return { hasInput: false };
        const dt = new DataTransfer();
        dt.items.add(new File(['hello Clavion document text'], 'notes.txt', { type: 'text/plain' }));
        input.files = dt.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
        return { hasInput: true };
      })()`);
      await sleep(200);
      const chipVisible = await cdp.eval(`document.body.innerText.includes('notes.txt')`);
      workflowResults.fileAttach = { ...fileAttachResult, chipVisible, passed: Boolean(chipVisible) };

      // 10. Mobile drawer open/close check at 390x844
      logStep('full:mobile_drawer');
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 390,
        height: 844,
        deviceScaleFactor: 1,
        mobile: true,
      });
      await sleep(200);
      await cdp.eval(`document.querySelector('button[aria-label="Open sidebar"]')?.click()`);
      await sleep(250);
      const drawerOpenedLeft = await cdp.eval(`Math.round(document.querySelector('aside').getBoundingClientRect().left)`);
      await cdp.eval(`document.querySelector('button[aria-label="Collapse sidebar"]')?.click()`);
      await sleep(250);
      const drawerClosedLeft = await cdp.eval(`Math.round(document.querySelector('aside').getBoundingClientRect().left)`);
      workflowResults.mobileDrawer = {
        drawerOpenedLeft,
        drawerClosedLeft,
        passed: drawerOpenedLeft === 0 && drawerClosedLeft < -100,
      };
    }
    logStep('done');

    console.log(
      JSON.stringify(
        {
          mode: MODE,
          targetUrl: TARGET_URL,
          viewports: viewportResults,
          workflows: workflowResults,
          consoleErrors,
          pageExceptions,
        },
        null,
        2,
      ),
    );
    cdp.close();
  } finally {
    chrome.kill('SIGKILL');
    await sleep(250);
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // Ignore busy tmp profile cleanup
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
