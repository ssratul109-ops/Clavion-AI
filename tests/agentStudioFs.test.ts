import assert from 'node:assert/strict';
import test from 'node:test';
import {
  composePreviewHtml,
  deleteStudioFile,
  normalizeStudioPath,
  upsertStudioFile,
} from '../src/lib/agentStudioFs';

test('normalizeStudioPath blocks traversal, hidden files, and unsafe characters', () => {
  assert.equal(normalizeStudioPath('index.html'), 'index.html');
  assert.equal(normalizeStudioPath('./src/app.js'), 'src/app.js');
  assert.equal(normalizeStudioPath('styles/main.css'), 'styles/main.css');
  assert.equal(normalizeStudioPath('../secret.txt'), null);
  assert.equal(normalizeStudioPath('src/../../etc/passwd'), null);
  assert.equal(normalizeStudioPath('.env'), null);
  assert.equal(normalizeStudioPath('bad\0name.js'), null);
});

test('upsertStudioFile and deleteStudioFile manage virtual project files cleanly', () => {
  const first = upsertStudioFile([], 'index.html', '<h1>Hello</h1>');
  assert.ok(first);
  assert.equal(first.files.length, 1);

  const second = upsertStudioFile(first.files, 'styles.css', 'h1 { color: teal; }');
  assert.ok(second);
  assert.equal(second.files.length, 2);

  const replaced = upsertStudioFile(second.files, 'index.html', '<h1>Updated</h1>');
  assert.ok(replaced);
  assert.equal(replaced.files.length, 2);
  assert.equal(replaced.files.find((f) => f.path === 'index.html')?.content, '<h1>Updated</h1>');

  const removed = deleteStudioFile(replaced.files, 'styles.css');
  assert.equal(removed.length, 1);
  assert.equal(removed[0].path, 'index.html');
});

test('composePreviewHtml inlines linked local CSS and JS into a single sandboxed doc', () => {
  const files = [
    {
      path: 'index.html',
      content:
        '<!doctype html><html><head><link rel="stylesheet" href="styles.css"></head><body><h1>Hi</h1><script src="app.js"></script></body></html>',
      updatedAtMs: 1,
    },
    {
      path: 'styles.css',
      content: 'h1 { font-size: 28px; }',
      updatedAtMs: 1,
    },
    {
      path: 'app.js',
      content: 'console.log("studio-ready");',
      updatedAtMs: 1,
    },
  ];
  const html = composePreviewHtml(files, 'test_proj');
  assert.ok(html.includes('h1 { font-size: 28px; }'));
  assert.ok(html.includes('console.log("studio-ready");'));
  assert.ok(html.includes('clavion-studio-console'));
  assert.ok(html.includes('clavion-preview-error'));
});

test('composePreviewHtml executes <head> defer scripts after body and enforces hidden baseline guard', () => {
  const files = [
    {
      path: 'index.html',
      content:
        '<!doctype html><html><head><link rel="stylesheet" href="./styles.css?v=2"><script src="./app.js?v=2" defer></script></head><body><main id="app"></main></body></html>',
      updatedAtMs: 1,
    },
    {
      path: 'styles.css',
      content: '.btn { color: #111; }',
      updatedAtMs: 1,
    },
    {
      path: 'app.js',
      content: 'document.getElementById("app").textContent = "ok";',
      updatedAtMs: 1,
    },
  ];
  const html = composePreviewHtml(files, 'storefront');
  assert.ok(html.includes('.btn { color: #111; }'));
  assert.ok(html.includes('[hidden],.hidden{display:none!important;}'));
  const bodyIdx = html.indexOf('<main id="app">');
  const scriptIdx = html.indexOf('document.getElementById("app").textContent = "ok";');
  assert.ok(bodyIdx > 0 && scriptIdx > bodyIdx, 'Deferred head script must run after body DOM');
});

