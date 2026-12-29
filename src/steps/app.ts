import { readdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { Trouble, type Context, type Step, type Ui } from '../types.ts';
import { REPO } from './github.ts';
import { OFFLINE } from './mac.ts';

export const APP = 'http://localhost:4280';
const LOOK_MS = 2000;
const PATIENCE = 45; // looks in a row without an answer, so a minute and a half

const HELPER = 'credential.https://github.com.helper';
const SIGN_IN = ['-c', `${HELPER}=`, '-c', `${HELPER}=!gh auth git-credential`]; // for this folder only: the Mac's own git settings stay as they are
const OURS = new RegExp(`^(https://github\\.com/|git@github\\.com:|ssh://git@github\\.com/)${REPO}(\\.git)?/?$`, 'i');
const GIVE_UP = ['-c', 'http.lowSpeedLimit=1000', '-c', 'http.lowSpeedTime=60']; // a download that stalls for a minute
const isOffline = (err: string) => /could not resolve|unable to access|timed out|failed to connect|connection|RPC failed|early EOF|too slow/i.test(err);

export const download: Step = {
  id: 'download', title: 'Download',
  isDone: async () => false, // so that a second run updates
  async run(c, ui) {
    const git = (...args: string[]) => c.commands.run('git', [...GIVE_UP, ...args], { onLine: ui.say, env: { GIT_TERMINAL_PROMPT: '0' } });
    const there = await filesIn(c.appDir);
    if (!there.length) {
      const part = `${c.appDir}.part`;
      const left = await filesIn(part);
      if (left.length && !left.includes('.git')) throw new Trouble(`The folder ${part} holds something else. Move it away, then try again.`);
      await rm(part, { recursive: true, force: true }); // an earlier download, cut off
      ui.stage('Fetching the app');
      const { code, err } = await git('clone', ...SIGN_IN, `https://github.com/${REPO}`, part);
      if (code !== 0) throw new Trouble(isOffline(err) ? OFFLINE : 'The app could not be downloaded. Try again, or send the details to whoever invited you.');
      await rename(part, c.appDir);
      return;
    }

    const ask = async (...args: string[]) => (await c.commands.run('git', ['-C', c.appDir, ...args])).out.trim();
    if (!there.includes('.git') && there.includes('data')) {
      throw new Trouble(`${c.appDir} holds an older copy of Route Roulette that cannot update itself. Rename that folder to route-roulette-old, then try again. When the new one is installed, copy the old one’s data folder, which has your rides, over the new one’s, then paste the line into Terminal again. Nothing was changed.`);
    }
    if (!there.includes('.git') || !OURS.test(await ask('config', '--get', 'remote.origin.url'))) throw new Trouble(`The folder ${c.appDir} holds something else. Move or rename it, then try again. Nothing was changed.`);
    if ((await ask('branch', '--show-current')) !== 'main') throw new Trouble(`The app in ${c.appDir} is on another branch than main, so it was not updated. Nothing was changed.`);
    if (await ask('status', '--porcelain', '--untracked-files=no')) throw new Trouble(`Some of the app’s own files in ${c.appDir} have been changed, so it was not updated. Nothing was changed.`);
    ui.stage('Looking for a newer version');
    const { code, err } = await git(...SIGN_IN, '-C', c.appDir, 'pull', '--ff-only');
    if (code !== 0) throw new Trouble(isOffline(err) ? OFFLINE : 'The app could not be updated. Send the details to whoever invited you.');
  },
};

export const setup: Step = {
  id: 'setup', title: 'Set up',
  isDone: async () => false, // so that a second run updates
  async run(c, ui) {
    await runScript(c, ui, 'ops/setup.sh', 'Setting up did not finish. Check the internet connection, then try again: it carries on.');
    return `On a phone at home, on the same Wi-Fi, the app is at ${await homeAddress(c)}\nIf macOS asks whether “node” may accept incoming connections, allow it, or your phone cannot reach the app.`;
  },
};

/** Runs one of the app's own scripts, showing its stages. If it stops, its own reason is shown, or else `problem`. */
export async function runScript(c: Context, ui: Ui, script: string, problem: string): Promise<void> {
  let stopped = '';
  const { code } = await c.commands.run(join(c.appDir, script), [], {
    cwd: c.appDir,
    onLine(line) {
      const stage = /^== (.+)/.exec(line)?.[1];
      if (stage) ui.stage(stage);
      else ui.say(line);
      stopped ||= /^Stopped: (.+)/.exec(line)?.[1] ?? '';
    },
  });
  if (code !== 0) throw new Trouble(stopped ? stopped[0].toUpperCase() + stopped.slice(1) : problem);
}

/** Where a phone finds the app on the home network. */
export const homeAddress = async (c: Context) => `http://${(await c.commands.run('/usr/sbin/scutil', ['--get', 'LocalHostName'])).out.trim()}.local:4280`;

type Settings = { home?: unknown };
export const frontDoor: Step = {
  id: 'front-door', title: 'Front door',
  isDone: (c) => askApp<Settings>(c, '/api/settings').then((s) => !!s.home, () => false),
  async run(c, ui) {
    if ((await fromApp<Settings>(c, '/api/settings')).home) return;
    ui.show({
      kind: 'visit', url: APP, button: 'Open Route Roulette',
      todo: ['Find your street or zoom in on the map, then tap your front door.', 'Set your average speed, then tap Save.', 'Come back here. This page notices by itself.'],
    });
    do await c.wait(LOOK_MS); while (!(await fromApp<Settings>(c, '/api/settings')).home);
    ui.show(null);
  },
};

type Area = { state: 'no-home' | 'getting' | 'ready' | 'failed' | 'not-yet'; got: number; of: number; roadworks: boolean; untried: boolean; problem?: string };
export const maps: Step = {
  id: 'maps', title: 'Maps',
  isDone: async () => false, // it ends at once if they are there, and has something to say
  async run(c, ui) {
    let area = await fromApp<Area>(c, '/api/area');
    if (area.state === 'failed') area = await fromApp<Area>(c, '/api/area/retry', 'POST'); // the friend has just asked for another try
    for (;;) {
      if (area.state === 'failed') throw new Trouble(area.problem ?? 'The maps could not be fetched. Check the internet connection, then try again.');
      if (area.state === 'not-yet') return 'Not ready here yet: Dutch routes need cycle paths, which are coming. Your front door is saved, so run this again later.';
      if (area.state === 'ready') {
        const notes = [!area.roadworks && 'Roadworks are not known there, so check locally for closures.', area.untried && 'Route Roulette is new there. Please tell us how the routes are.'];
        return notes.filter(Boolean).join('\n') || undefined;
      }
      if (area.state === 'getting') ui.stage(`Map ${Math.min(area.got + 1, area.of)} of ${area.of}`);
      await c.wait(LOOK_MS);
      area = await fromApp<Area>(c, '/api/area');
    }
  },
};

/** Why the extras make no sense yet, if they don't. */
export const noAppHere = async (c: Context): Promise<string | null> =>
  ((await fromApp<Area>(c, '/api/area')).state === 'not-yet' ? 'Route Roulette is not ready where you live yet, so this can wait.' : null);

export const awake: Step = {
  id: 'awake', title: 'Stay awake',
  isDone: async (c) => /^ *sleep +0\b/m.test((await power(c)).split('AC Power:')[1] ?? ''),
  async run(c, ui) {
    const laptop = (await power(c)).includes('Battery Power:');
    await ui.ask({
      kind: 'visit', button: 'Open settings', done: 'Done',
      url: `x-apple.systempreferences:com.apple.${laptop ? 'Battery' : 'Energy-Saver'}-Settings.extension`,
      todo: laptop
        ? ['Click Options.', 'Turn on “Prevent automatic sleeping on power adapter when the display is off”.', 'Keep the Mac plugged in with its lid open: it sleeps when closed.']
        : ['Turn on “Prevent automatic sleeping when the display is off”.'],
    });
    return 'The app only answers while this Mac is on and awake.';
  },
};
const power = async (c: Context) => (await c.commands.run('/usr/bin/pmset', ['-g', 'custom'])).out;

/** Restarts the app, and waits until it answers. */
export async function restartApp(c: Context): Promise<void> {
  await c.commands.run('/bin/launchctl', ['kickstart', '-k', `gui/${process.getuid!()}/com.route-roulette.app`]);
  await fromApp(c, '/api/settings');
}

async function askApp<T>(c: Context, path: string, method?: 'POST'): Promise<T> {
  const res = await c.fetch(APP + path, { ...(method && { method }), signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`${path} gave ${res.status}`);
  return (await res.json()) as T;
}

/** Asks the app, giving it time to start. */
async function fromApp<T>(c: Context, path: string, method?: 'POST'): Promise<T> {
  for (let tries = 1; ; tries++) {
    try {
      return await askApp<T>(c, path, method);
    } catch {
      if (tries >= PATIENCE) throw new Trouble('Route Roulette is not answering. Try again in a minute. If it goes on, send ~/Library/Logs/route-roulette/app.log to whoever invited you.');
      await c.wait(LOOK_MS);
    }
  }
}

const filesIn = (folder: string) => readdir(folder).catch(() => [] as string[]);
