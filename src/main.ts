import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { openCommands } from './commands.ts';
import { openEngine } from './engine.ts';
import { startServer } from './server.ts';
import { steps } from './steps/index.ts';
import { runTerminal, type Io } from './terminal.ts';

const here = import.meta.dirname;
const home = homedir();
const commands = openCommands(process.env);
let closeServer = async () => {};
let leaving = false;

/** Stops whatever runs, and ends. */
async function leave(code: number): Promise<void> {
  if (leaving) return;
  leaving = true;
  await commands.stopAll();
  await closeServer();
  process.exit(code);
}
process.on('SIGINT', () => { console.log('\nStopping. Paste the same line again to carry on.'); void leave(130); });
process.on('SIGTERM', () => void leave(143));
process.on('SIGHUP', () => void leave(129));
for (const s of [process.stdout, process.stderr]) s.on('error', () => {}); // the window has gone

const io: Io = {
  print: (s) => console.log(s),
  open: (url) => void commands.run('/usr/bin/open', [url]),
  // Black on white, whatever the window's colours are, as cameras expect.
  get qr() { return readFileSync(join(here, '../shortcut/shortcut-qr.txt'), 'utf8').replace(/\n$/, '').split('\n').map((l) => `\x1b[30;107m${l}\x1b[0m`).join('\n'); },
  prompt: async (q, o) => {
    await dropTyped();
    return ask(q, o);
  },
};

/** Forgets what was typed while nothing was asked, so that a spare Enter does not answer the next question. */
async function dropTyped(): Promise<void> {
  const { stdin } = process;
  const drop = (typed: Buffer) => { if (typed.includes(3)) process.kill(process.pid, 'SIGINT'); }; // 3 = Ctrl-C
  stdin.setRawMode(true).on('data', drop).resume();
  await new Promise((done) => { setTimeout(done, 50); });
  stdin.off('data', drop).pause().setRawMode(false);
}

function ask(q: string, o?: { hidden?: boolean }): Promise<string> {
  return new Promise((done) => {
    // Opened for each question only, so that sudo can have the keyboard in between.
    const quiet = new Writable({ write: (_text, _encoding, next) => next() });
    if (o?.hidden) process.stdout.write(q);
    const lines = createInterface({ input: process.stdin, output: o?.hidden ? quiet : process.stdout, terminal: true, historySize: 0 });
    let answered = false;
    lines.on('SIGINT', () => process.kill(process.pid, 'SIGINT'));
    lines.on('close', () => { if (!answered) process.kill(process.pid, 'SIGINT'); }); // Ctrl-D
    lines.question(o?.hidden ? '' : q, (text) => {
      answered = true;
      lines.close();
      if (o?.hidden) console.log();
      done(text);
    });
  });
}

if (!process.stdin.isTTY) {
  console.error('Paste the whole line into Terminal, exactly as it was sent to you.');
  process.exit(1);
}
void commands.run('/usr/bin/caffeinate', ['-i', '-w', String(process.pid)]); // no sleeping half way

const engine = openEngine(steps, {
  home, appDir: join(home, 'route-roulette'), commands, fetch, wait: (ms) => new Promise((done) => { setTimeout(done, ms); }),
});

console.log('\nRoute Roulette\n\nHow would you like to install?\n  1  Guided web page (recommended)\n  2  Here in Terminal\n\nTo see how it goes first, watch the film: https://sflondon2cologne.github.io/route-roulette-installer/\n');
let choice: string;
do choice = (await io.prompt('Type 1 or 2, then Enter: ')).trim() || '1'; while (!['1', '2'].includes(choice));

if (choice === '1') {
  const server = await startServer(engine, { token: randomBytes(32).toString('hex'), pageDir: join(here, '../page'), onClose: () => { console.log('Finished.'); void leave(0); } });
  closeServer = server.close;
  engine.start();
  console.log(`\nThe page opens in your browser. If it does not, open this address yourself:\n\n  ${server.url}\n\nKeep this window open. Your Mac password is only ever asked for here.\n`);
  io.open(server.url);
} else {
  engine.start();
  const finished = await runTerminal(engine, io);
  if (finished) console.log('\nAll done. Route Roulette is at http://localhost:4280\nPaste the same line again to update, or to add an extra.');
  await leave(finished ? 0 : 1);
}
