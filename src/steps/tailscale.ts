import { Trouble, type Context, type Step, type Ui } from '../types.ts';
import { noAppHere } from './app.ts';
import { findBrew } from './mac.ts';
import { PAGES } from './tailscale-pages.ts';

const CLI = '/Applications/Tailscale.app/Contents/MacOS/Tailscale';
const PORT = '4280';
const LOOK_MS = 2000;
const FRIEND_LOOKS = 450; // a quarter of an hour, for signing in or changing settings
const MOST_TRIES = 5;
const ANSWER_LOOKS = 45; // a minute and a half, as the first certificate takes a while

export const tailscale: Step = {
  id: 'tailscale', title: 'Tailscale',
  question: {
    ask: 'Use Route Roulette on your phone away from home?',
    why: 'Tailscale makes a private link between your own devices, and is free for personal use. Starting a ride from where you are needs it too, as phones only share their location with secure pages.',
  },
  unavailable: noAppHere,
  isDone: async (c) => (await privateAddress(c)) !== null,
  async run(c, ui) {
    if (!(await isInstalled(c))) {
      await findBrew(c);
      ui.stage('Downloading Tailscale');
      await c.commands.run('brew', ['fetch', '--cask', 'tailscale-app'], { onLine: ui.say });
      ui.stage('Installing Tailscale');
      // Homebrew forgets any password given before, and asks for itself when it gets there.
      ui.show({ kind: 'terminal', text: 'Installing Tailscale needs your Mac password. Go to the Terminal window: when it says “Password:”, type it and press Enter. Nothing shows as you type.' });
      await c.commands.run('brew', ['install', '--cask', 'tailscale-app'], { onLine: ui.say, tty: true });
      ui.show(null);
      if (!(await isInstalled(c))) throw new Trouble('Tailscale could not be installed. Check the password and the internet connection, then try again.');
    }

    let now = await status(c);
    if (now?.BackendState !== 'Running') {
      now = await signIn(c, ui);
    }
    const host = hostOf(now);
    if (!now.CertDomains?.length) {
      ui.show({
        kind: 'visit', ...PAGES.dns, button: 'Open Tailscale’s settings',
        todo: [
          `First, look at this Mac’s Tailscale name: ${host.split('.')[0]}. The next step puts it in a public list. If it says anything about you, rename the Mac under Machines on the same website.`,
          'Open Tailscale’s settings: scan the code if you signed in on your phone, or use the button if you signed in on this Mac. If it offers to add devices first, choose Take me home, then DNS.',
          'On the DNS page, MagicDNS is usually on already. If not, turn it on.',
          'Further down, under HTTPS Certificates, choose Enable HTTPS and agree to the notice about names.',
          'This carries on by itself.',
        ],
      });
      now = await until(c, (s) => !!s?.CertDomains?.length, 'HTTPS Certificates are not turned on in Tailscale yet. Try again when they are.');
    }
    ui.show(null);

    if (now.Self.KeyExpiry) {
      await ui.ask({
        kind: 'visit', ...PAGES.machines, button: 'Open your list of devices', done: 'I’ve done that',
        todo: [
          'Tailscale signs each device out after about six months. Turn that off for this Mac, or the app will stop answering your phone.',
          `Open your list of devices, with the code or the button, and find ${hostOf(now).split('.')[0]}.`,
          'Open the menu at the far right of its row, and choose Disable Key Expiry.',
        ],
      });
    }
    if (!hasPhone(now)) {
      await ui.ask({
        kind: 'visit', ...PAGES.download, button: 'Open Tailscale’s downloads', done: 'My phone is connected',
        todo: [
          'On your phone, scan the code, or search its app store for Tailscale. Install it.',
          'Open Tailscale and tap Get Started. Allow the VPN configuration: it is the private link to this Mac.',
          'Log in the same way as you did for this Mac. Another way would make a second, separate account.',
          'Leave Tailscale switched on.',
        ],
      });
    }
    now = (await status(c)) ?? now;

    const address = `https://${hostOf(now)}`; // it may have been renamed just now
    const found = await serving(c, hostOf(now));
    if (found === 'open') throw new Trouble('Tailscale Funnel is on for this Mac’s address, which would open Route Roulette to the whole internet. It has no login, so turn Funnel off first. Nothing was changed.');
    if (found === 'other') throw new Trouble(`Tailscale already serves something else at ${address}. It was left alone, so this cannot be set up here.`);
    if (found === 'nothing') {
      ui.stage('Making the private address');
      await c.commands.run(CLI, ['serve', '--bg', PORT], { onLine: ui.say });
      if ((await serving(c, hostOf(now))) !== 'ours') throw new Trouble('Tailscale did not start serving the app. Try again.');
    }
    ui.stage('Waiting for the address to answer');
    for (let looks = 1; !(await answers(c, address)); looks++) {
      if (looks >= ANSWER_LOOKS) throw new Trouble(`${address} does not answer yet. Try again in a few minutes.`);
      await c.wait(LOOK_MS);
    }
    return [
      `Your private address is ${address}. Only your own devices can open it.`,
      'Try it on your phone, with Wi-Fi off and Tailscale on. On an iPhone, open it in Safari, tap Share, then Add to Home Screen.',
      ...(now.Self.KeyExpiry ? [`Tailscale still signs this Mac out after some months. To stop that, choose Disable Key Expiry for it at ${PAGES.machines.url}`] : []),
      ...(hasPhone(now) ? [] : ['Your phone is not there yet. Install Tailscale on it and log in the same way as on this Mac.']),
    ].join('\n');
  },
};

/**
 * Gets Tailscale allowed, open and signed in. The sign-in is started from here, not with the app's own buttons: those did nothing on a new Mac
 * where the app had opened before macOS allowed its background part.
 */
async function signIn(c: Context, ui: Ui): Promise<Status> {
  const open = () => c.commands.run('/usr/bin/open', ['-a', 'Tailscale']);
  let reopened = false;
  let waiting = false;
  let tries = 0;
  let link = '';
  let code: string[] = [];
  let shown = '';

  function start(...args: string[]): void {
    if (waiting || tries >= MOST_TRIES) return;
    tries++;
    waiting = true;
    code = [];
    void c.commands.run(CLI, args, {
      onLine(line) { // the link lets anyone sign this Mac in, so it is kept out of the details
        link = /https:\/\/login\.tailscale\.com\/\S+/.exec(line)?.[0] ?? link;
        if (/^[█▀▄ ]{20,}$/.test(line)) code.push(line);
      },
    }).then(() => { waiting = false; });
  }

  await open();
  ui.stage('Waiting for Tailscale');
  return until(c, async (s) => {
    if (s?.BackendState === 'Running') return true;
    if (s?.BackendState === 'Stopped') start('up', '--timeout', '30s');
    if (s?.BackendState === 'NeedsLogin') {
      if (!reopened) {
        reopened = true;
        await c.commands.run('/usr/bin/pkill', ['-x', '-U', String(process.getuid!()), 'Tailscale']);
        await c.wait(LOOK_MS); // it has to be gone before it can open again
        await open();
        return false; // time to start
      }
      start('login', '--qr', '--qr-format', 'small', '--timeout', '15m');
      if (link && link !== shown) {
        shown = link;
        ui.show({
          kind: 'visit', url: link, button: 'Sign in on this Mac', qr: code.join('\n') || undefined,
          todo: [
            'Scan the QR code with your phone, or use the button below.',
            'New to Tailscale? Choose Google, Apple, Microsoft or GitHub: signing in makes your free account, with no new password. Use a personal account, not a work one, and if it asks, choose Personal use.',
            'Already have an account? Sign in the same way as before.',
            'Approve this Mac when it asks. Remember which one you chose, as your phone needs the same. If Tailscale then offers to add more devices, leave that page: the next steps here do it.',
            'This carries on by itself once you are signed in.',
          ],
        });
      }
    } else if (!s && !shown) {
      shown = 'allow';
      ui.show({
        kind: 'visit', url: 'x-apple.systempreferences:com.apple.LoginItems-Settings.extension', button: 'Open System Settings',
        todo: [
          'Tailscale opens by itself. If macOS asks, allow it, and let it add a VPN configuration.',
          'If nothing happens, open General > Login Items & Extensions in System Settings. Beside Network Extensions, click ⓘ and turn on Tailscale. A window asks for your Mac password.',
          'This carries on by itself.',
        ],
      });
    }
    return false;
  }, 'Tailscale is not signed in yet. Try again when it is allowed in System Settings.');
}

/** The private https address, if it is set up. */
export async function privateAddress(c: Context): Promise<string | null> {
  const now = await status(c);
  return now?.BackendState === 'Running' && (await serving(c, hostOf(now))) === 'ours' ? `https://${hostOf(now)}` : null;
}

type Status = { BackendState: string; Self: { DNSName: string; UserID?: number; KeyExpiry?: string }; Peer?: Record<string, { OS?: string; UserID?: number }> | null; CertDomains?: string[] | null };
type Serve = { TCP?: Record<string, unknown>; Web?: Record<string, { Handlers?: Record<string, { Proxy?: string }> }>; AllowFunnel?: Record<string, boolean> };

const isInstalled = async (c: Context) => (await c.commands.run('/bin/test', ['-x', CLI])).code === 0;
const status = (c: Context) => ask<Status>(c, 'status', '--json');
const hostOf = (s: Status) => s.Self.DNSName.replace(/\.$/, '');

const hasPhone = (s: Status) => Object.values(s.Peer ?? {}).some((p) => /^(ios|android)$/i.test(p.OS ?? '') && p.UserID === s.Self.UserID);

/** What is at the Mac's https address: the app, something else, nothing, or anything at all open to the internet. */
async function serving(c: Context, host: string): Promise<'ours' | 'other' | 'nothing' | 'open'> {
  const now = await ask<Serve>(c, 'serve', 'status', '--json');
  if (!now) return 'other'; // unknown, so touch nothing
  if (now.AllowFunnel?.[`${host}:443`]) return 'open';
  if (/^(http:\/\/)?(127\.0\.0\.1|localhost):4280\/?$/.test(now.Web?.[`${host}:443`]?.Handlers?.['/']?.Proxy ?? '')) return 'ours';
  return now.TCP?.['443'] ? 'other' : 'nothing';
}

async function until(c: Context, ready: (s: Status | null) => boolean | Promise<boolean>, problem: string): Promise<Status> {
  for (let looks = 0; looks < FRIEND_LOOKS; looks++) {
    const now = await status(c);
    if ((await ready(now)) && now) return now;
    await c.wait(LOOK_MS);
  }
  throw new Trouble(problem);
}

const answers = (c: Context, address: string) =>
  c.fetch(`${address}/api/settings`, { signal: AbortSignal.timeout(30_000) }).then((res) => res.ok, () => false);

async function ask<T>(c: Context, ...args: string[]): Promise<T | null> {
  try {
    return JSON.parse((await c.commands.run(CLI, args)).out) as T | null;
  } catch {
    return null; // not running yet, or being installed
  }
}
