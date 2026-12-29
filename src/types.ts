export type StepId = 'mac' | 'homebrew' | 'github' | 'download' | 'setup' | 'front-door' | 'maps' | 'awake' | 'garmin' | 'video' | 'tailscale' | 'shortcut';
export type Status = 'waiting' | 'asking' | 'running' | 'needs-you' | 'done' | 'not-now' | 'unavailable' | 'failed';
/** Something only the friend can do. */
export type Need =
  | { kind: 'terminal'; text: string } // type the Mac password there
  | { kind: 'code'; code: string; url: string; text: string }
  | { kind: 'choice'; text: string; url?: string; button?: string; options: { value: string; label: string }[] }
  | { kind: 'visit'; url: string; button: string; todo: string[]; done?: string; qr?: string } // qr = a code for the same address, in block characters, light ones filled. done = label of the button that carries on; missing = noticed by itself
  | { kind: 'secret'; label: string; url: string; button: string; todo: string[]; problem?: string }
  | { kind: 'qr'; todo: string[]; done: string };
export type Ui = { say(line: string): void; stage(text: string): void; show(need: Need | null): void; ask(need: Need): Promise<string> };
export type Step = {
  id: StepId; title: string;
  question?: { ask: string; why: string }; // only optional steps
  again?: string; // label for redoing a finished optional step, such as 'Use a new key'
  unavailable?(c: Context): Promise<string | null>; // the reason, in plain words
  isDone(c: Context): Promise<boolean>;
  run(c: Context, ui: Ui): Promise<string | void>; // returns a closing note, such as the https address
};
export type Context = { home: string; appDir: string; commands: Commands; fetch: typeof fetch; wait(ms: number): Promise<void> };
export type StepState = {
  id: StepId; title: string; status: Status; stage?: string; need?: Need; note?: string; problem?: string; details: string[]; question?: Step['question']; again?: string;
};
export type State = { steps: StepState[]; finished: boolean };
export type Action = 'yes' | 'not-now' | 'retry' | 'again' | 'answer';

export type RunOptions = { cwd?: string; env?: Record<string, string>; onLine?(line: string): void; tty?: boolean };
/** out and err are what the program printed. A program that is missing gives code 127. */
export type Result = { code: number; out: string; err: string };
export type Commands = { run(file: string, args: string[], o?: RunOptions): Promise<Result>; addPath(folder: string): void; stopAll(): Promise<void> };

/** A problem whose message is shown to the friend as it is. */
export class Trouble extends Error {
  override name = 'Trouble';
}
