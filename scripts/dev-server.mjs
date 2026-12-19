import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { IWA_SECURITY_HEADERS, getContentType } from './iwa-headers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_APP_DIR = path.resolve(__dirname, '../app');

export function createDevServer(appDir = DEFAULT_APP_DIR) {
  const rootDir = path.resolve(appDir);

  return http.createServer((req, res) => {
    const rawUrl = req.url || '/';
    let pathname;
    try {
      const parsed = new URL(rawUrl, 'http://localhost');
      pathname = decodeURIComponent(parsed.pathname);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8', ...IWA_SECURITY_HEADERS });
      res.end('Bad Request');
      return;
    }

    if (pathname.includes('\0')) {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8', ...IWA_SECURITY_HEADERS });
      res.end('Bad Request');
      return;
    }

    const relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const resolvedPath = path.resolve(rootDir, relativePath);
    const relativeToRoot = path.relative(rootDir, resolvedPath);

    if (relativeToRoot.startsWith('..') || path.isAbsolute(relativeToRoot)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8', ...IWA_SECURITY_HEADERS });
      res.end('Forbidden');
      return;
    }

    let filePath = resolvedPath;
    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }

    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...IWA_SECURITY_HEADERS });
      res.end('Not Found');
      return;
    }

    const content = fs.readFileSync(filePath);
    res.writeHead(200, {
      'Content-Type': getContentType(filePath),
      'Cache-Control': 'no-store',
      ...IWA_SECURITY_HEADERS,
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    res.end(content);
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 5193);
  const server = createDevServer(DEFAULT_APP_DIR);
  server.listen(port, host, () => {
    const url = `http://${host}:${port}`;
    console.log(`IWA Dev Mode Proxy server running at ${url}`);
    console.log('1. Enable chrome://flags/#enable-isolated-web-app-dev-mode and restart.');
    console.log(`2. Open chrome://web-app-internals and install from Dev Mode Proxy: ${url}`);
  });
}
