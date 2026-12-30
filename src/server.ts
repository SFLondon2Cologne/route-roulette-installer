import { createHash, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import type { Engine } from './engine.ts';
import type { Action, StepId } from './types.ts';

const MAX_BODY = 10_000;
const ACTIONS: Action[] = ['yes', 'not-now', 'retry', 'again', 'answer'];
const FILES: Record<string, [name: string, type: string]> = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/page.js': ['page.js', 'text/javascript; charset=utf-8'],
  '/page.css': ['page.css', 'text/css; charset=utf-8'],
  '/shortcut-qr.svg': ['shortcut-qr.svg', 'image/svg+xml'],
};
const PRIVATE = {
  'cache-control': 'no-store',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
  'content-security-policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; media-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

/** Serves the guided page to this Mac only. It can start the listed steps, and nothing else. */
export async function startServer(engine: Engine, o: { token: string; pageDir: string; onClose(): void }) {
  const same = (given: unknown) => typeof given === 'string' && timingSafeEqual(digest(given), digest(o.token));

  const server = createServer((req, res) => {
    answer(req, res).catch(() => { if (!res.headersSent) send(res, 500); else res.end(); });
  });
  await new Promise<void>((done, fail) => { server.once('error', fail).listen(0, '127.0.0.1', done); });
  const { port, address } = server.address() as AddressInfo;
  const origin = `http://127.0.0.1:${port}`;

  async function answer(req: IncomingMessage, res: ServerResponse): Promise<void> {
    // Another site can point its own name at this Mac, or send requests here, but cannot hide either.
    if (`http://${req.headers.host}` !== origin || (req.headers.origin !== undefined && req.headers.origin !== origin)) return send(res, 403);
    const path = req.url!.split('?')[0];

    if (req.method === 'GET' && Object.hasOwn(FILES, path)) {
      const [name, type] = FILES[path];
      const file = await readFile(join(o.pageDir, name)).catch(() => null);
      return file ? send(res, 200, file, type) : send(res, 404);
    }
    const film = req.method === 'GET' && engine.state().steps.find((s) => path === `/film/${s.id}.mp4`);
    if (film) {
      const file = await readFile(join(o.pageDir, 'film', `${film.id}.mp4`)).catch(() => null);
      return file ? sendFilm(res, file, req.headers.range) : send(res, 404);
    }
    const route = `${req.method} ${path}`;
    if (!['GET /state', 'POST /act', 'POST /close'].includes(route)) return send(res, 404);
    if (!same(req.headers['x-token'])) return send(res, 403);

    if (route === 'GET /state') return send(res, 200, JSON.stringify(engine.state()), 'application/json');
    if (route === 'POST /close') {
      res.on('finish', o.onClose);
      return send(res, 200);
    }
    const asked = parse(await bodyOf(req));
    if (!asked) return send(res, 400);
    send(res, engine.act(asked.id, asked.action, asked.value) ? 200 : 409);
  }

  return {
    url: `${origin}/?t=${o.token}`,
    address,
    close: () => new Promise<void>((done) => { server.close(() => done()); server.closeAllConnections(); }),
  };
}

function send(res: ServerResponse, status: number, body: string | Buffer = '', type = 'text/plain'): void {
  res.writeHead(status, { ...PRIVATE, 'content-type': type }).end(body);
}

/** Safari plays a film only if it can ask for pieces of it. */
function sendFilm(res: ServerResponse, film: Buffer, range = ''): void {
  const headers = { ...PRIVATE, 'content-type': 'video/mp4', 'accept-ranges': 'bytes' };
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(range) ?? [];
  if (!from && !to) return void res.writeHead(200, { ...headers, 'content-length': film.length }).end(film);
  const start = from ? Number(from) : Math.max(0, film.length - Number(to)); // "-500" means the last 500
  const end = from && to ? Math.min(Number(to), film.length - 1) : film.length - 1;
  if (start > end) return void res.writeHead(416, { ...headers, 'content-range': `bytes */${film.length}` }).end();
  res.writeHead(206, { ...headers, 'content-range': `bytes ${start}-${end}/${film.length}`, 'content-length': end - start + 1 }).end(film.subarray(start, end + 1));
}

/** What was sent, or nothing if it is too long. */
async function bodyOf(req: IncomingMessage): Promise<string | null> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of req as AsyncIterable<Buffer>) {
    size += part.length;
    if (size <= MAX_BODY) parts.push(part); // the rest is read and dropped, so that the answer gets through
  }
  return size > MAX_BODY ? null : Buffer.concat(parts).toString('utf8');
}

function parse(text: string | null): { id: StepId; action: Action; value?: string } | null {
  try {
    const { id, action, value } = JSON.parse(text ?? '');
    return typeof id === 'string' && ACTIONS.includes(action) && ['undefined', 'string'].includes(typeof value) ? { id: id as StepId, action, value } : null;
  } catch {
    return null;
  }
}

const digest = (text: string) => createHash('sha256').update(text).digest();
