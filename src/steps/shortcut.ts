import type { Step } from '../types.ts';
import { homeAddress, noAppHere } from './app.ts';
import { privateAddress } from './tailscale.ts';

/** What the QR codes hold. After a change, make both again: page/shortcut-qr.svg and shortcut/shortcut-qr.txt. */
export const SHORTCUT_URL = 'https://raw.githubusercontent.com/SFLondon2Cologne/route-roulette-installer/main/shortcut/Roulette%20to%20Garmin.shortcut';

export const shortcut: Step = {
  id: 'shortcut', title: 'iPhone shortcut',
  question: {
    ask: 'Will you add Route Roulette to your iPhone’s Home Screen?',
    why: 'It then opens full screen, like an app, and needs a small shortcut to send routes to Garmin Connect. In Safari you don’t need it. The shortcut holds no address, key or name. If you have added it before, there is no need to do it again.',
  },
  unavailable: noAppHere,
  isDone: async () => false, // the Mac cannot see the phone
  async run(c, ui) {
    // The shortcut holds no address: the app hands it whichever one it was opened at.
    const away = await privateAddress(c);
    await ui.ask({
      kind: 'qr', done: 'It’s on my iPhone',
      todo: [
        'Have Garmin Connect installed on the iPhone.',
        'Point the iPhone’s camera at the code, and open the link. If it downloads a file, open that.',
        'Tap Add Shortcut. Keep its name, Roulette to Garmin, as the app looks for it.',
        away
          ? `In Safari on the iPhone, open ${away}. Tap Share, then Add to Home Screen.`
          : `In Safari on the iPhone, on your home Wi-Fi, open ${await homeAddress(c)}. Tap Share, then Add to Home Screen. It only works at home, unless you set up Tailscale.`,
        'Try it: open Route Roulette from the Home Screen, choose a route, and tap Save for Garmin.',
        'The first time, the iPhone asks for permission a couple of times. Allow it each time.',
      ],
    });
  },
};
