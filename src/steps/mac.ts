import { existsSync } from 'node:fs';
import { appendFile, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Trouble, type Context, type Step, type Ui } from '../types.ts';

const ROOM_GB = 5; // the app takes about 3
const PORT = 4280;
const REFRESH_MS = 60_000;
const HOMEBREW = 'https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh';
export const OFFLINE = 'There seems to be no internet. Check the connection, then try again.';

export const mac: Step = {
  id: 'mac', title: 'This Mac',
  isDone: async () => false,
  async run(c) {
    const { run } = c.commands;
    // First of all: never replace an app that is already in use from somewhere else.
    const plist = join(c.home, 'Library/LaunchAgents/com.route-roulette.app.plist');
    const runsFrom = (await run('/usr/bin/plutil', ['-extract', 'WorkingDirectory', 'raw', '-o', '-', plist])).out.trim();
    if (runsFrom && runsFrom !== c.appDir) throw new Trouble(`Route Roulette already runs on this Mac, from ${runsFrom}. Nothing was changed.`);
    if (!runsFrom) {
      const holder = (await run('/usr/sbin/lsof', ['-nP', `-iTCP:${PORT}`, '-sTCP:LISTEN', '-Fc'])).out.match(/^c(.+)$/m)?.[1];
      if (holder) throw new Trouble(`Another program (${holder}) is using port ${PORT}, which Route Roulette needs. Quit it, then try again.`);
    }
    if (!existsSync(join(c.appDir, 'node_modules'))) {
      const free = Number((await run('/bin/df', ['-Pk', c.home])).out.trim().split('\n').at(-1)!.split(/\s+/)[3]) / 1024 ** 2;
      if (free < ROOM_GB) throw new Trouble(`This needs ${ROOM_GB} GB of free space, and there is ${free.toFixed(1)} GB. Make some room, then try again.`);
    }
    if (!(await findBrew(c)) && !(await run('/usr/bin/id', ['-Gn'])).out.split(/\s+/).includes('admin')) {
      throw new Trouble('Your account on this Mac is not an administrator, which installing Homebrew needs. Ask whoever looks after the Mac, or use their account.');
    }
    if ((await run('/usr/bin/uname', ['-m'])).out.trim() !== 'arm64') return 'This Mac has an Intel chip. It should work, but nobody has tried it yet.';
  },
};

export const homebrew: Step = {
  id: 'homebrew', title: 'Homebrew',
  isDone: async (c) => (await findBrew(c)) !== null,
  async run(c, ui) {
    ui.stage('Fetching Homebrew, which installs the tools the app needs');
    const script = await c.fetch(HOMEBREW).then((res) => (res.ok ? res.text() : null), () => null);
    if (!script) throw new Trouble(OFFLINE);
    await withPassword(c, ui, 'Homebrew needs your Mac password to install.', async () => {
      ui.stage('Installing Homebrew and Apple’s command line tools. This is the longest wait.');
      await c.commands.run('/bin/bash', ['-c', script], { env: { NONINTERACTIVE: '1' }, onLine: ui.say });
    });
    const brew = await findBrew(c);
    if (!brew) throw new Trouble('Homebrew could not be installed. Check the internet connection, then try again.');
    // So that it also works in Terminal windows opened later.
    const profile = join(c.home, '.zprofile');
    const before = await readFile(profile, 'utf8').catch(() => '');
    if (!before.includes('brew shellenv')) await appendFile(profile, `${before && !before.endsWith('\n') ? '\n' : ''}eval "$(${brew} shellenv)"\n`);
  },
};

/** Where Homebrew is, if it is there. Its programs can then be run by name. */
export async function findBrew(c: Context): Promise<string | null> {
  for (const brew of ['/opt/homebrew/bin/brew', '/usr/local/bin/brew']) {
    if ((await c.commands.run('/bin/test', ['-x', brew])).code === 0) {
      c.commands.addPath(dirname(brew));
      return brew;
    }
  }
  return null;
}

/** Does work that needs the Mac password. It is typed in Terminal, straight to macOS: the installer never sees it. */
export async function withPassword<T>(c: Context, ui: Ui, why: string, work: () => Promise<T>): Promise<T> {
  ui.show({ kind: 'terminal', text: `${why} Type it in the Terminal window, then press Enter. Nothing shows as you type.` });
  const { code } = await c.commands.run('/usr/bin/sudo', ['-v', '-p', 'Your Mac password: '], { tty: true });
  ui.show(null);
  if (code !== 0) throw new Trouble("That password didn't work. Try again.");
  const refresh = setInterval(() => void c.commands.run('/usr/bin/sudo', ['-n', '-v']), REFRESH_MS);
  try {
    return await work();
  } finally {
    clearInterval(refresh);
  }
}
