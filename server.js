// Serves the public/ folder on 127.0.0.1 only. Files are merged in the browser and never sent here.
import http from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { DEFAULT_PORT, STATE_FILE, candidatePorts } from './config.js';

const FILES = {
  '/': ['index.html', 'text/html'],
  '/style.css': ['style.css', 'text/css'],
  '/theme.js': ['theme.js', 'text/javascript'],
  '/app.js': ['app.js', 'text/javascript'],
  '/merge.js': ['merge.js', 'text/javascript'],
};
const HEADERS = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};

let port = DEFAULT_PORT;

const server = http.createServer(async (req, res) => {
  const send = (code, type, body) => {
    res.writeHead(code, { ...HEADERS, 'Content-Type': `${type}; charset=utf-8` });
    res.end(body);
  };
  // Reject other host names (DNS rebinding protection).
  if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host)) return send(403, 'text/plain', 'Forbidden');
  if (req.method !== 'GET') return send(405, 'text/plain', 'Method not allowed');
  const path = req.url.split('?')[0];
  if (path === '/health') return send(200, 'application/json', JSON.stringify({ app: 'merge-markdown', pid: process.pid }));
  if (!Object.hasOwn(FILES, path)) return send(404, 'text/plain', 'Not found');
  const [name, type] = FILES[path];
  try {
    send(200, type, await readFile(new URL(`./public/${name}`, import.meta.url)));
  } catch {
    send(500, 'text/plain', 'Could not read file');
  }
});

const tryListen = candidate => new Promise((resolve, reject) => {
  const fail = error => { server.off('listening', done); reject(error); };
  const done = () => { server.off('error', fail); resolve(); };
  server.once('error', fail);
  server.once('listening', done);
  server.listen(candidate, '127.0.0.1');
});

// Busy (EADDRINUSE) or reserved by the system (EACCES): move on to the next port.
for (const candidate of candidatePorts()) {
  try {
    await tryListen(candidate);
    break;
  } catch (error) {
    if (!['EADDRINUSE', 'EACCES'].includes(error.code)) throw error;
  }
}

if (!server.listening) throw new Error('No free port found.');
port = server.address().port;
await writeFile(STATE_FILE, JSON.stringify({ port, pid: process.pid }));
console.log(`Open http://127.0.0.1:${port}`);
