import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLanHandler } from './lan-server.mjs';
import { isPublicFile } from './public-files.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const types = {
  '.js': 'text/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.flac': 'audio/flac',
  '.mp3': 'audio/mpeg',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
};
const handleLan = createLanHandler();
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/lan/')) {
      await handleLan(req, res, url.pathname);
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    const path = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
    if (!isPublicFile(path)) {
      res.writeHead(404).end();
      return;
    }
    let data;
    try {
      data = await readFile(resolve(root, path));
    } catch (error) {
      if (error.code !== 'ENOENT' || !path.startsWith('vendor/')) throw error;
      data = await readFile(resolve(root, 'node_modules/three/build', path.slice('vendor/'.length)));
    }
    res.writeHead(200, {
      'Content-Type': types[extname(path)] || 'application/octet-stream',
      'Content-Length': data.length,
    }).end(req.method === 'HEAD' ? undefined : data);
  } catch {
    res.writeHead(404).end();
  }
});

server.on('error', error => {
  console.error(error.code === 'EADDRINUSE'
    ? 'Порт уже занят. Откройте запущенную игру или укажите другой PORT.'
    : error.message);
  process.exitCode = 1;
});
const localOnly = process.argv.includes('--local');
server.listen(Number(process.env.PORT || 4173), localOnly ? '127.0.0.1' : '0.0.0.0', () => {
  const { port } = server.address();
  console.log('После смены — http://127.0.0.1:' + port);
  if (localOnly) return;
  for (const address of Object.values(networkInterfaces()).flat()) {
    if (address?.family === 'IPv4' && !address.internal) {
      console.log('В локальной сети — http://' + address.address + ':' + port);
    }
  }
});
