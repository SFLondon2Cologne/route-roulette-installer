import type { Engine } from './engine.ts';
import type { Need, StepState } from './types.ts';

export type Io = { print(s: string): void; prompt(q: string, o?: { hidden?: boolean }): Promise<string>; open(url: string): void; qr: string };

const MARKS: Partial<Record<StepState['status'], string>> = { done: '✓', 'not-now': '-', unavailable: '-' };
const saysYes = (text: string) => /^y(es)?$/i.test(text.trim());
const saysNo = (text: string) => /^no?$/i.test(text.trim());

const LEAVE = Symbol('not now');

/** Shows the steps here instead of on the page. Gives true once all are settled, and false if the friend gave up. */
export async function runTerminal(engine: Engine, io: Io): Promise<boolean> {
  let changes = 0;
  let wake = () => {};
  engine.onChange(() => { changes++; wake(); });
  const shown = new Map<string, string>(); // the last thing said about each step
  const handled = new Set<string>(); // extras done or offered in this run

  /** True the first time a step has this to say. */
  const isNew = (s: StepState, what: unknown) => {
    const key = JSON.stringify(what);
    if (shown.get(s.id) === key) return false;
    shown.set(s.id, key);
    return true;
  };

  for (;;) {
    const seen = changes;
    const { steps, finished } = engine.state();
    for (const s of steps) {
      if (MARKS[s.status] && isNew(s, [s.status, s.note])) io.print(`${MARKS[s.status]} ${s.title}${s.note ? `\n${indent(s.note)}` : ''}`);
    }
    if (finished) {
      const old = steps.find((s) => s.status === 'done' && s.again && !handled.has(s.id));
      if (!old) return true;
      handled.add(old.id);
      if (saysYes(await io.prompt(`${old.again}? [y/N] `))) engine.act(old.id, 'again');
      continue;
    }

    const now = steps.find((s) => ['asking', 'failed', 'needs-you', 'running'].includes(s.status));
    if (now?.status === 'asking') {
      io.print(`\n${now.question!.ask}\n${indent(now.question!.why)}`);
      const yes = saysYes(await io.prompt('Yes? [y/N] '));
      handled.add(now.id);
      engine.act(now.id, yes ? 'yes' : 'not-now');
      continue;
    }
    if (now?.status === 'failed') {
      shown.delete(now.id);
      io.print(`\n✗ ${now.title}\n${indent(now.problem!)}`);
      if (!saysNo(await io.prompt('Try again? [Y/n] '))) engine.act(now.id, 'retry');
      else if (now.question) engine.act(now.id, 'not-now');
      else {
        io.print('Nothing more was done. Paste the same line again when you are ready to carry on.');
        return false;
      }
      continue;
    }
    if (now?.need && isNew(now, now.need)) {
      const answer = await help(now.need, io, !!now.question);
      if (answer === LEAVE) engine.act(now.id, 'not-now');
      else if (answer !== null) engine.act(now.id, 'answer', answer as string);
      if (answer !== null) shown.delete(now.id);
      continue;
    }
    if (now?.status === 'running' && now.stage && isNew(now, now.stage)) io.print(`… ${now.title}: ${now.stage}`);
    if (changes === seen) await new Promise<void>((done) => { wake = done; });
  }
}

/** Shows what the friend has to do. Gives their answer, LEAVE for not now, or null when none is waited for. */
async function help(need: Need, io: Io, canLeave: boolean): Promise<string | null | typeof LEAVE> {
  const todo = 'todo' in need ? need.todo.map((t, i) => `  ${i + 1}. ${t}`).join('\n') : '';
  switch (need.kind) {
    case 'terminal':
      io.print(`\n${need.text}`);
      return null;
    case 'code':
      io.print(`\n${need.text}\n\n    ${need.code}\n\n  ${need.url}`);
      io.open(need.url);
      return null;
    case 'visit':
      // The code has its light parts filled in, so it is white on black whatever the window's colours are.
      if (need.qr) io.print(`\n${need.qr.split('\n').map((l) => `\x1b[97;40m${l}\x1b[0m`).join('\n')}`);
      io.print(`\n${todo}\n\n  ${need.url}`);
      io.open(need.url);
      if (!need.done) return null;
      await io.prompt('Press Enter when that is done. ');
      return 'done';
    case 'qr':
      io.print(`\n${io.qr}\n${todo}`);
      await io.prompt('Press Enter when that is done. ');
      return 'done';
    case 'choice': {
      io.print(`\n${need.text}${need.url ? `\n  ${need.url}` : ''}\n${need.options.map((o, i) => `  ${i + 1}  ${o.label}`).join('\n')}`);
      for (;;) {
        const picked = need.options[Number(await io.prompt('Type a number: ')) - 1];
        if (picked) return picked.value;
      }
    }
    case 'secret': {
      io.print(`\n${need.problem ? `${need.problem}\n` : ''}${todo}\n\n  ${need.url}`);
      io.open(need.url);
      for (;;) {
        const value = await io.prompt(`${need.label} (it will not show${canLeave ? ', or just Enter for not now' : ''}): `, { hidden: true });
        if (value.trim()) return value;
        if (canLeave) return LEAVE;
      }
    }
  }
}

const indent = (text: string) => text.split('\n').map((l) => `  ${l}`).join('\n');
