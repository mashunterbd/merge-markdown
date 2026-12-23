#!/usr/bin/env node
// Starts the server in the background (if needed) and prints its address.
// Options: --open opens the browser, --stop stops the server.
import { spawn } from 'node:child_process';
import { readFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { DEFAULT_PORT, STATE_FILE } from './config.js';

// Returns the running server's { port, pid }, or null.
async function findRunning() {
  try {
    const { port } = JSON.parse(await readFile(STATE_FILE, 'utf8'));
    const reply = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(800) });
    const health = await reply.json();
    return health.app === 'merge-markdown' ? { port, pid: health.pid } : null;
  } catch {
    return null;
  }
}

let running = await findRunning();

if (process.argv.includes('--stop')) {
  if (running) {
    process.kill(running.pid);
    await rm(STATE_FILE, { force: true });
    console.log('Stopped.');
  } else console.log('The merger is not running.');
} else {
  const started = !running;
  if (started) {
    spawn(process.execPath, [fileURLToPath(new URL('./server.js', import.meta.url))], {
      detached: true, stdio: 'ignore', windowsHide: true,
    }).unref();
    for (let i = 0; i < 40 && !running; i++) {
      await new Promise(r => setTimeout(r, 250));
      running = await findRunning();
    }
  }
  if (!running) {
    console.error('Could not start the server. Run "node server.js" to see the error.');
    process.exit(1);
  }
  const url = `http://127.0.0.1:${running.port}`;
  if (started && running.port !== DEFAULT_PORT) console.log(`Port ${DEFAULT_PORT} is busy, so port ${running.port} is used instead.`);
  console.log(`${started ? 'Running' : 'Already running'} at ${url}`);
  console.log('To stop it, run the same command with --stop (or double-click stop.bat).');
  if (process.argv.includes('--open')) {
    const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]]
      : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
    spawn(cmd, args, { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
  }
}
