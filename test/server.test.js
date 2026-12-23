// Checks that a busy port makes the server move to another one.
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

test('falls back to a free port, then stops', async () => {
  const blocker = net.createServer();
  await new Promise(resolve => blocker.listen(0, '127.0.0.1', resolve));
  const busy = blocker.address().port;
  const state = path.join(os.tmpdir(), `merge-markdown-test-${process.pid}.json`);
  const env = { ...process.env, MERGE_PORT: String(busy), MERGE_STATE: state };
  const launch = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL('../launch.js', import.meta.url)), ...args], { env, encoding: 'utf8' });

  try {
    const started = launch();
    assert.equal(started.status, 0, started.stderr);
    assert.match(started.stdout, /is busy/);
    const { port } = JSON.parse(readFileSync(state, 'utf8'));
    assert.notEqual(port, busy);
    assert.equal((await fetch(`http://127.0.0.1:${port}/`)).status, 200);
    assert.equal((await fetch(`http://127.0.0.1:${port}/../config.js`)).status, 404);
  } finally {
    assert.match(launch('--stop').stdout, /Stopped/);
    blocker.close();
    rmSync(state, { force: true });
  }
});
