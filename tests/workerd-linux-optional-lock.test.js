import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));

test('pinned Linux Workerd optional binary has a verifiable registry source', () => {
  const workerd = lock.packages['node_modules/workerd'];
  const linuxBinary = lock.packages['node_modules/@cloudflare/workerd-linux-64'];

  assert.ok(workerd, 'Wrangler runtime dependency must stay in the lockfile');
  assert.ok(linuxBinary, 'Linux x64 Workerd binary must stay in the lockfile');
  assert.equal(workerd.resolved, `https://registry.npmjs.org/workerd/-/workerd-${workerd.version}.tgz`);
  assert.match(workerd.integrity, /^sha512-[A-Za-z0-9+/]+={0,2}$/);
  assert.equal(linuxBinary.version, workerd.version);
  assert.equal(workerd.optionalDependencies['@cloudflare/workerd-linux-64'], workerd.version);
  assert.equal(linuxBinary.optional, true);
  assert.deepEqual(linuxBinary.cpu, ['x64']);
  assert.deepEqual(linuxBinary.os, ['linux']);
  assert.equal(
    linuxBinary.resolved,
    `https://registry.npmjs.org/@cloudflare/workerd-linux-64/-/workerd-linux-64-${workerd.version}.tgz`,
  );
  assert.match(linuxBinary.integrity, /^sha512-[A-Za-z0-9+/]+={0,2}$/);
});
