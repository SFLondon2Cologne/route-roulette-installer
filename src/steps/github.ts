import { Trouble, type Context, type Step, type Ui } from '../types.ts';
import { OFFLINE } from './mac.ts';

export const REPO = 'SFLondon2Cologne/route-roulette';
const LOGIN = ['auth', 'login', '--hostname', 'github.com', '--git-protocol', 'https', '--skip-ssh-key', '--clipboard', '--web'];

export const github: Step = {
  id: 'github', title: 'GitHub',
  isDone: async (c) => (await access(c)) === 'yes',
  async run(c, ui) {
    if ((await access(c)) === 'no-gh') {
      ui.stage('Installing GitHub’s tool');
      if ((await c.commands.run('brew', ['install', 'gh'], { onLine: ui.say })).code !== 0) throw new Trouble('GitHub’s tool could not be installed. Check the internet connection, then try again.');
      ui.stage('Checking your account');
    }
    for (;;) {
      const now = await access(c);
      if (now === 'yes') return `Signed in as ${await account(c)}.`;
      if (now === 'signed-out') await signIn(c, ui);
      else if (now === 'not-invited') {
        const next = await ui.ask({
          kind: 'choice',
          text: `You are signed in to GitHub as ${await account(c)}, which cannot see Route Roulette yet. Accept the invitation, or use the account that was invited: sign out of GitHub in your browser first.`,
          url: `https://github.com/${REPO}/invitations`, button: 'See the invitation',
          options: [{ value: 'accepted', label: 'I’ve accepted it' }, { value: 'other', label: 'Use another account' }],
        });
        if (next === 'other') await signIn(c, ui);
      } else throw new Trouble(OFFLINE);
    }
  },
};

type Access = 'yes' | 'signed-out' | 'not-invited' | 'no-gh' | 'no-answer';
async function access(c: Context): Promise<Access> {
  const { code, err } = await c.commands.run('gh', ['api', `repos/${REPO}`, '--silent']);
  if (code === 0) return 'yes';
  if (code === 127) return 'no-gh';
  if (/HTTP 404/.test(err)) return 'not-invited';
  if (code === 4 || /gh auth login|HTTP 401/.test(err)) return 'signed-out';
  return 'no-answer';
}

const account = async (c: Context) => (await c.commands.run('gh', ['api', 'user', '--jq', '.login'])).out.trim() || 'an account';

/** GitHub gives a code, which the friend enters on its page. One that runs out is replaced. */
async function signIn(c: Context, ui: Ui): Promise<void> {
  for (;;) {
    const { code, err } = await c.commands.run('gh', LOGIN, {
      onLine(line) {
        const shown = /\b([A-Z0-9]{4}-[A-Z0-9]{4})\b/.exec(line)?.[1];
        if (shown) ui.show({ kind: 'code', code: shown, url: 'https://github.com/login/device', text: 'Sign in to GitHub with the account that was invited, and enter this code. It is already copied, so you can paste it. If you are signed in somewhere else, open github.com/login/device there instead: any phone or computer will do.' });
      },
    });
    ui.show(null);
    if (code === 0) return;
    if (/expired/i.test(err)) continue;
    if (/no such host|dial tcp|network|connect|timeout/i.test(err)) throw new Trouble(OFFLINE);
    throw new Trouble('GitHub did not sign you in. Try again.');
  }
}
