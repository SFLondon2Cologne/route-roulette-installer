// Lists the chapters, with their captions as text, and jumps to them.
import { chapters } from './chapters.js';

const film = document.getElementById('film');
const el = (tag, props, ...inside) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside); return e; };
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const buttons = chapters.map((c) => {
  const button = el('button', { type: 'button', className: 'jump' }, el('span', { className: 'time', textContent: clock(c.from) }), el('span', { className: 'name', textContent: c.title }));
  if (c.optional) button.append(el('span', { className: 'optional', textContent: 'Optional' }));
  button.onclick = () => {
    film.currentTime = c.from + 0.01; // just inside, not on the last picture of the one before
    film.play().catch(() => {}); // it can still be started by hand
    film.scrollIntoView({ block: 'nearest' });
  };
  document.getElementById('chapters').append(el('li', {}, button,
    el('details', {}, el('summary', { textContent: 'Read it' }), el('ol', {}, ...c.captions.map((t) => el('li', { textContent: t }))))));
  return button;
});

film.addEventListener('timeupdate', () => {
  const now = chapters.findLastIndex((c) => film.currentTime >= c.from);
  buttons.forEach((b, i) => (i === now ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
});

document.getElementById('copy').onclick = async () => {
  const line = document.getElementById('line');
  const said = document.getElementById('copied');
  try {
    await navigator.clipboard.writeText(line.textContent);
    said.textContent = 'Copied. Now paste it into Terminal.';
  } catch {
    getSelection().selectAllChildren(line);
    said.textContent = 'It could not be copied, so the line is selected for you. Copy it by hand.';
  }
};
