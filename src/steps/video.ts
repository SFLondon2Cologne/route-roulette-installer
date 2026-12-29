import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Step } from '../types.ts';
import { noAppHere, runScript } from './app.ts';
import { readKey } from './garmin.ts';

const MACOS = 15;

export const video: Step = {
  id: 'video', title: 'Ride videos',
  question: {
    ask: 'Make 3D videos of your rides?',
    why: 'Each is about 30 seconds long, with home left out. It needs about 1 GB of space. It uses Remotion, which is free for individuals but has its own licence: https://www.remotion.dev/docs/license',
  },
  async unavailable(c) {
    const reason = await noAppHere(c);
    if (reason) return reason;
    if (parseInt((await c.commands.run('/usr/bin/sw_vers', ['-productVersion'])).out, 10) < MACOS) return `Videos need macOS ${MACOS} (Sequoia) or later.`;
    if (!(await readKey(c))) return 'Videos are made from your Garmin rides, so they need Garmin connected first.';
    return null;
  },
  isDone: async (c) => ['video/build/index.html', 'video/node_modules/@remotion/renderer'].every((f) => existsSync(join(c.appDir, f))),
  async run(c, ui) {
    ui.stage('Downloading and building. This takes a few minutes.');
    await runScript(c, ui, 'ops/install-video.sh', 'The ride videos could not be installed. Check the internet connection, then try again.');
    return 'Open one of your Garmin rides in “Your roads”, then tap “Make a video”.';
  },
};
