import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Trouble, type Context, type Step } from '../types.ts';
import { noAppHere, restartApp } from './app.ts';

const PAGE = 'https://connect.garmin.com/app/settings/personalApiToken';
const GUIDE = 'https://developer.garmin.com/gc-developer-program/personal/personal-faq/';
const SIGN_IN = 'https://personal.connectapi.garmin.com/personalapitoken-service/personal-api/personal-api-key/token'; // as in the app's src/server/garmin.ts

export const garmin: Step = {
  id: 'garmin', title: 'Garmin',
  question: {
    ask: 'Use your Garmin rides to help plan routes?',
    why: 'The app learns the roads you know and your real speed, logs your rides, and offers your own past loops. Your rides stay on this Mac.',
  },
  again: 'Use a new key',
  unavailable: noAppHere,
  async isDone(c) {
    const key = await readKey(c);
    return key !== '' && (await tryKey(key, c.fetch)) !== 'refused';
  },
  async run(c, ui) {
    let problem: string | undefined;
    for (;;) {
      const key = (await ui.ask({
        kind: 'secret', label: 'Garmin key', url: PAGE, button: 'Open Garmin', problem,
        todo: [
          'Open Garmin and sign in.',
          'On the Personal API Key page, choose Create Key, and accept the terms.',
          'Choose how long it lasts: one year means doing this least often. Then choose Create.',
          'Copy the key before you choose Done, as Garmin shows it only once. If you lose it, delete it there and make another.',
          'Come back and paste it below. Treat it like a password: never share it.',
          `If Garmin’s pages look different, see its own guide: ${GUIDE}`,
        ],
      })).trim();
      if (!/^[\x21-\x7e]+$/.test(key)) { problem = 'That does not look like a Garmin key. Copy it again and paste the whole of it.'; continue; }
      ui.stage('Trying the key with Garmin');
      const answer = await tryKey(key, c.fetch);
      if (answer === 'no-answer') throw new Trouble('Garmin is not answering, so the key could not be tried. Check the internet connection, then try again.');
      if (answer === 'refused') { problem = 'Garmin did not accept that key. Copy it again and paste the whole of it.'; continue; }
      ui.stage('Saving the key and restarting the app');
      await saveKey(c, key);
      await restartApp(c);
      return 'The app is now reading your last three years of rides in the background. You can carry on.\nThe key lasts a year at most. When it runs out, paste the same line into Terminal again to use a new one.';
    }
  },
};

const fileFor = (c: Context) => join(c.appDir, 'data/garmin-key');
export const readKey = async (c: Context) => (await readFile(fileFor(c), 'utf8').catch(() => '')).trim();

/** Whole or not at all, and readable by nobody else at any moment. */
async function saveKey(c: Context, key: string): Promise<void> {
  const file = fileFor(c);
  await mkdir(join(c.appDir, 'data'), { recursive: true });
  await writeFile(`${file}.tmp`, key, { mode: 0o600 });
  await rename(`${file}.tmp`, file);
}

export async function tryKey(key: string, f: typeof fetch): Promise<'ok' | 'refused' | 'no-answer'> {
  try {
    // Never follow a redirect: it could carry the key somewhere else.
    const res = await f(SIGN_IN, { method: 'POST', headers: { Accept: '*/*', Authorization: `ApiKey ${key}` }, redirect: 'error', signal: AbortSignal.timeout(30_000) });
    return res.ok ? 'ok' : res.status === 401 || res.status === 403 ? 'refused' : 'no-answer';
  } catch {
    return 'no-answer';
  }
}
