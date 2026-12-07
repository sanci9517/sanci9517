import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');

test('all routed Admin subpages use the shared shell while dashboard and full-screen editor retain their specialized workspaces', async () => {
  const pages = ['admin-tenant-home.html','admin-integrations.html','admin-chatbot.html','admin-media.html','admin-schedule.html','admin-forms.html','admin-design.html','admin-community.html','admin-tenant-twitch.html','admin-tenant-chatbot.html'];
  for (const page of pages) {
    const html = await read(`public/${page}`);
    assert.match(html, /\/admin-shell\.css\?v=20261207-admin-shell-v1/u, `${page} shell css`);
    assert.match(html, /\/admin-shell\.js\?v=20261207-admin-shell-v1/u, `${page} shell script`);
  }
  const home = await read('public/admin-home.html');
  assert.match(home, /class="sidebar"/u);
  assert.doesNotMatch(home, /admin-shell\.js/u);
  for (const page of ['admin-tenant-twitch.html','admin-tenant-chatbot.html']) {
    const html = await read(`public/${page}`);
    assert.match(html, /<main[^>]*data-site-role="admin"/u, `${page} role comes from its admin-only route`);
  }
  const editor = await read('public/editor-v2/index.html');
  assert.doesNotMatch(editor, /admin-shell\.js/u);
});

test('shared navigation only links to Admin routes implemented in the Worker and preserves capability-specific page ownership', async () => {
  const [shell, worker] = await Promise.all([read('public/admin-shell.js'), read('src/index.ts')]);
  for (const path of ['/admin','/admin/editor','/admin/design','/admin/media','/admin/forms','/admin/schedule','/admin/twitch','/admin/chatbot','/admin/community','/admin/integrations']) {
    assert.ok(shell.includes(`"${path}"`), `navigation includes ${path}`);
    if (path !== '/admin' && path !== '/admin/editor') assert.ok(worker.includes(`"${path}"`) || worker.includes(`=== "${path}"`) || worker.includes(`=== "${path}" ||`), `Worker route exists for ${path}`);
  }
  assert.match(shell, /role === "viewer"[\s\S]*?new Set\(\["\/admin"\]\)/u);
  assert.match(shell, /role === "editor"[\s\S]*?"\/admin\/forms"/u);
  assert.match(shell, /aria-current/u);
  assert.match(shell, /Escape/u);
  assert.match(shell, /event\.key === "Tab"[\s\S]*?aside\.contains\(document\.activeElement\)/u);
});
