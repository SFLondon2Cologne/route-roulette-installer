import { Trouble, type Action, type Context, type Need, type State, type Step, type StepId, type StepState, type Ui } from './types.ts';

const KEEP_LINES = 200;
const LEAST_SECRET = 8; // anything shorter is a slip, and hiding it would garble ordinary words
const UNEXPECTED = 'Something went wrong. Try again, or send the details to whoever invited you.';

/** The friend chose Not now while a step was waiting for them. */
class Left extends Error {}

export type Engine = {
  state(): State;
  start(): void;
  act(id: StepId, action: Action, value?: string): boolean; // false = not possible now
  onChange(f: () => void): void;
};

/** Runs the steps in order, one at a time, and keeps what the page and Terminal show. */
export function openEngine(steps: Step[], c: Context): Engine {
  const states: StepState[] = steps.map(({ id, title, question, again }) => ({ id, title, status: 'waiting', details: [], question, again }));
  const listeners: (() => void)[] = [];
  const secrets = new Set<string>();
  const agreed = new Set<StepId>(); // optional steps the friend said yes to
  let busy = false;
  let answer: { id: StepId; give(value: string): void } | null = null;
  let leaving = false;
  const leavers = new Set<() => void>(); // what to break off when a step is left

  const changed = () => listeners.forEach((f) => f());
  const hide = (text: string) => [...secrets].reduce((t, secret) => t.replaceAll(secret, '•••'), text);
  const set = (s: StepState, change: Partial<StepState>) => { Object.assign(s, change); changed(); };

  /** Waits for something, unless the step is left first. */
  function unlessLeft<T>(start: (done: (value: T) => void, fail: (e: unknown) => void) => void): Promise<T> {
    return new Promise<T>((done, fail) => {
      const leave = () => fail(new Left());
      if (leaving) return leave();
      leavers.add(leave);
      const settle = <A>(f: (value: A) => void) => (value: A) => { leavers.delete(leave); f(value); };
      start(settle(done), settle(fail));
    });
  }
  const leavable: Context = { ...c, wait: (ms) => unlessLeft<void>((done, fail) => { c.wait(ms).then(done, fail); }) };

  function uiFor(s: StepState): Ui {
    const say = (line: string) => set(s, { details: [...s.details, hide(line)].slice(-KEEP_LINES) });
    const show = (need: Need | null) => set(s, { need: need ?? undefined, status: need ? 'needs-you' : 'running' });
    return {
      say, show,
      stage: (text) => set(s, { stage: hide(text) }),
      async ask(need) {
        const value = await unlessLeft<string>((give) => { answer = { id: s.id, give }; show(need); });
        if (need.kind === 'secret') for (const secret of [value, value.trim()]) if (secret.trim().length >= LEAST_SECRET) secrets.add(secret);
        show(null);
        return value;
      },
    };
  }

  /** Does one piece of a step's work, and turns any error into words. */
  async function attempt(s: StepState, work: () => Promise<void>): Promise<void> {
    busy = true;
    set(s, { status: 'running', problem: undefined, need: undefined, stage: undefined });
    try {
      await work();
    } catch (e) {
      const error = e as Error;
      if (!(error instanceof Trouble)) uiFor(s).say(String(error?.stack ?? error));
      set(s, { status: 'failed', problem: error instanceof Trouble ? hide(error.message) : UNEXPECTED, need: undefined, stage: undefined });
    } finally {
      busy = false;
      answer = null;
      leaving = false;
      leavers.clear();
    }
  }

  const perform = (step: Step, s: StepState) => attempt(s, async () => {
    try {
      const note = await step.run(leavable, uiFor(s));
      set(s, { status: 'done', note: note ? hide(note) : undefined, need: undefined, stage: undefined });
    } catch (e) {
      if (!(e instanceof Left)) throw e;
      const worked = await step.isDone(c).catch(() => false); // as with a key that is still good
      set(s, { status: worked ? 'done' : 'not-now', need: undefined, stage: undefined });
    }
  });

  const check = (step: Step, s: StepState) => attempt(s, async () => {
    const reason = await step.unavailable?.(c);
    if (reason) return set(s, { status: 'unavailable', note: reason });
    if (await step.isDone(c)) return set(s, { status: 'done' });
    set(s, { status: step.question ? 'asking' : 'waiting' });
  });

  /** Carries on from the first step not settled, until one needs an answer or fails. */
  async function carryOn(): Promise<void> {
    for (const [i, step] of steps.entries()) {
      const s = states[i];
      if (s.status === 'waiting') {
        await check(step, s);
        if (s.status === 'waiting') await perform(step, s);
      }
      if (s.status === 'asking' || s.status === 'failed') return;
    }
  }

  return {
    state: () => structuredClone({ steps: states, finished: states.every((s) => ['done', 'not-now', 'unavailable'].includes(s.status)) }),
    start: () => void carryOn(),
    onChange: (f) => void listeners.push(f),
    act(id, action, value = '') {
      const i = steps.findIndex((s) => s.id === id);
      if (i < 0) return false;
      const [step, s] = [steps[i], states[i]];
      if (action === 'answer') {
        if (s.status !== 'needs-you' || answer?.id !== id) return false;
        const { give } = answer;
        answer = null;
        set(s, { status: 'running', need: undefined }); // at once, so that nobody asks again
        give(value);
        return true;
      }
      if (action === 'not-now' && s.status === 'needs-you' && step.question && s.need!.kind !== 'terminal' && !leaving) {
        leaving = true;
        answer = null;
        set(s, { status: 'running', need: undefined });
        for (const leave of [...leavers]) leave();
        return true;
      }
      if (busy) return false;
      const begin = () => { agreed.add(id); void perform(step, s).then(() => {
        // What could not be done without this may be possible now.
        if (s.status === 'done') for (const later of states.slice(i + 1)) if (later.status === 'unavailable') set(later, { status: 'waiting', note: undefined });
        return carryOn();
      }); };
      if (action === 'yes' && (s.status === 'asking' || (s.status === 'not-now' && step.question))) begin();
      else if (action === 'again' && s.status === 'done' && step.again) begin();
      else if (action === 'retry' && s.status === 'failed') {
        if (!step.question || agreed.has(id)) begin();
        else { set(s, { status: 'waiting', problem: undefined }); void carryOn(); }
      }
      else if (action === 'not-now' && (s.status === 'asking' || (s.status === 'failed' && step.question))) {
        set(s, { status: 'not-now', problem: undefined });
        void carryOn();
      } else return false;
      return true;
    },
  };
}
