import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const gameRoot = resolve(dirname(fileURLToPath(import.meta.url)), 'game');

function resolvePort(argv: string[]): number {
  const idx = argv.indexOf('--port');
  if (idx !== -1 && idx + 1 < argv.length) {
    const parsed = Number(argv[idx + 1]);
    if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) return parsed;
  }
  return 8080;
}

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
};

const port = resolvePort(process.argv.slice(2));

const server = createServer((req, res) => {
  const parsedUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
  let rawPath: string;
  try {
    rawPath = decodeURIComponent(parsedUrl.pathname);
  } catch {
    res.writeHead(400).end('Bad Request');
    return;
  }

  const relativePath = rawPath.endsWith('/') ? `${rawPath}index.html` : rawPath;
  const resolvedPath = resolve(join(gameRoot, normalize(relativePath)));

  if (resolvedPath !== gameRoot && !resolvedPath.startsWith(gameRoot + sep)) {
    res.writeHead(403).end('Forbidden');
    return;
  }

  try {
    const stats = statSync(resolvedPath);
    if (!stats.isFile()) {
      res.writeHead(404).end('Not Found');
      return;
    }
    const ext = extname(resolvedPath).toLowerCase();
    res.writeHead(200, {
      'content-type': CONTENT_TYPES[ext] ?? 'application/octet-stream',
      'content-length': stats.size,
      'cache-control': 'no-store',
    });
    createReadStream(resolvedPath).pipe(res);
  } catch {
    res.writeHead(404).end('Not Found');
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Sunstep Bastion ready at http://127.0.0.1:${port}`);
});
