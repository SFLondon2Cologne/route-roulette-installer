import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { StringDecoder } from 'node:string_decoder';
import type { Commands, Result } from './types.ts';

const GRACE_MS = 1000;

/** Runs programs. They stay in this Terminal's group, as `sudo` has to share it. */
export function openCommands(baseEnv: NodeJS.ProcessEnv): Commands {
  const running = new Set<ChildProcess>();
  const folders: string[] = [];
  let stopped = false;

  return {
    addPath(folder) { if (!folders.includes(folder)) folders.unshift(folder); },

    run: (file, args, o = {}) => new Promise<Result>((finish) => {
      if (stopped) return finish({ code: 130, out: '', err: 'The installer is stopping.' });
      const env = { ...baseEnv, ...o.env, PATH: [...folders, o.env?.PATH ?? baseEnv.PATH].filter(Boolean).join(':') };
      const child = spawn(file, args, { cwd: o.cwd, env, stdio: [o.tty ? 'inherit' : 'ignore', 'pipe', 'pipe'] });
      running.add(child);
      const text = { out: '', err: '' };
      const flush = (['out', 'err'] as const).map((name) => {
        const decoder = new StringDecoder('utf8');
        let rest = '';
        const take = (more: string) => {
          text[name] += more;
          const lines = (rest + more).split(/[\r\n]+/); // progress bars use \r
          rest = lines.pop()!;
          for (const line of lines) if (line) o.onLine?.(line);
        };
        child[name === 'out' ? 'stdout' : 'stderr']!.on('data', (d: Buffer) => take(decoder.write(d)));
        return () => { take(decoder.end()); if (rest) o.onLine?.(rest); };
      });
      const end = (code: number) => { if (running.delete(child)) finish({ code, ...text }); };
      child.on('error', (e: NodeJS.ErrnoException) => { text.err += e.message; end(e.code === 'ENOENT' ? 127 : 126); });
      child.on('close', (code) => { flush.forEach((f) => f()); end(code ?? 130); });
    }),

    async stopAll() {
      stopped = true;
      const pids = await descendants([...running].flatMap((child) => child.pid ?? []));
      signal(pids, 'SIGTERM');
      const until = Date.now() + GRACE_MS;
      while (pids.some(isAlive) && Date.now() < until) await new Promise((done) => { setTimeout(done, 20); });
      signal(pids, 'SIGKILL');
    },
  };
}

/** These processes and everything they started. */
async function descendants(roots: number[]): Promise<number[]> {
  if (!roots.length) return [];
  const list = await new Promise<string>((done) => { execFile('/bin/ps', ['-axo', 'pid=,ppid='], (_e, out) => done(out)); });
  const pairs = list.trim().split('\n').map((l) => l.trim().split(/\s+/).map(Number));
  const found = [...roots];
  for (const pid of found) found.push(...pairs.filter(([child, parent]) => parent === pid && !found.includes(child)).map(([child]) => child));
  return found;
}

function signal(pids: number[], name: NodeJS.Signals): void {
  for (const pid of pids) try { process.kill(pid, name); } catch { /* gone already, or not ours to stop, such as sudo */ }
}

function isAlive(pid: number): boolean {
  try { process.kill(pid, 0); return true; } catch { return false; }
}
