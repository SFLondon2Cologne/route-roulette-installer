// Draws what the installer is doing, and sends back what is pressed. It never decides anything itself.
const WORDS = {
  waiting: 'To do', asking: 'Your choice', running: 'Working', 'needs-you': 'Over to you', done: 'Done', 'not-now': 'Not now', unavailable: 'Not available', failed: 'Stopped',
};
const APP = 'http://localhost:4280';
const EVERY_MS = 1000;
let token;
let closing = false;
const drawn = new WeakMap(); // what each place last showed
const announced = new Map();

/** Makes an element. Text is only ever set as text. */
function el(tag, props = {}, ...inside) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...inside.filter((x) => x !== undefined && x !== null && x !== false));
  return e;
}
const list = (todo) => todo.length > 0 && el('ol', { className: 'todo' }, ...todo.map((t) => el('li', {}, ...linked(t))));
function link(url, name) {
  const a = el('a', { href: url, textContent: name, className: 'go' });
  if (/^https?:/.test(url)) Object.assign(a, { target: '_blank', rel: 'noreferrer' });
  return a;
}

/** A line of text, in which web addresses can be opened. */
const linked = (text) => text.split(/(https:\/\/[^\s]*[^\s.,)])/).map((t, i) => (i % 2 ? el('a', { href: t, textContent: t, target: '_blank', rel: 'noreferrer' }) : t));
const line = (text) => el('p', {}, ...linked(text));

function codeOf(text) {
  const code = el('pre', { className: 'qr', textContent: text });
  code.setAttribute('role', 'img');
  code.setAttribute('aria-label', 'QR code for the same address');
  return code;
}

/** Redraws a place only when what it shows has changed, so that typing and focus survive. */
function part(place, data, draw) {
  const now = JSON.stringify(data) ?? '';
  if (drawn.get(place) === now) return;
  drawn.set(place, now);
  const hadFocus = place.contains(document.activeElement);
  place.replaceChildren(...[draw()].flat().filter(Boolean));
  if (hadFocus) place.closest('.step')?.querySelector('h2').focus();
}

async function send(path, body) {
  try {
    await fetch(path, { method: 'POST', headers: { 'x-token': token, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  } catch { /* the next look says the installer has stopped */ }
  await look();
}

function drawNeed(id, need) {
  const answer = (value, name, className = 'go') => el('button', { textContent: name, className, onclick: () => send('/act', { id, action: 'answer', value }) });
  switch (need.kind) {
    case 'terminal':
      return el('p', { className: 'ask', textContent: need.text });
    case 'code':
      return [el('p', { textContent: need.text }), el('p', { className: 'code', textContent: need.code }), link(need.url, 'Open GitHub')];
    case 'choice':
      return [el('p', { textContent: need.text }), need.url && link(need.url, need.button), ...need.options.map((o) => answer(o.value, o.label, 'alt'))];
    case 'visit':
      return [need.qr && codeOf(need.qr), list(need.todo), link(need.url, need.button), need.done && answer('done', need.done, 'alt')];
    case 'qr':
      return [el('img', { src: '/shortcut-qr.svg', alt: 'QR code that adds the shortcut to an iPhone', width: 220, height: 220 }), list(need.todo), answer('done', need.done)];
    case 'secret': {
      const box = el('input', { type: 'password', autocomplete: 'off', spellcheck: false });
      return [
        list(need.todo), link(need.url, need.button), need.problem && el('p', { className: 'problem', textContent: need.problem }),
        el('form', {
          onsubmit: (e) => {
            e.preventDefault();
            const value = box.value;
            if (!value.trim()) return box.focus();
            box.value = '';
            send('/act', { id, action: 'answer', value });
          },
        }, el('label', {}, el('span', { textContent: need.label }), box), el('button', { textContent: 'Use this key', className: 'go' })),
      ];
    }
  }
}

/** Plays the step's film here, or puts it away. It has its own place, so a redraw leaves it alone. */
function filmFor(id) {
  const place = el('div', { className: 'film' });
  const button = el('button', { className: 'show', textContent: 'Show me' });
  const set = (open, ...inside) => {
    place.replaceChildren(...inside);
    button.textContent = open ? 'Hide film' : 'Show me';
    button.setAttribute('aria-expanded', String(open));
  };
  button.onclick = () => {
    if (place.querySelector('video')) return set(false);
    const film = el('video', {
      controls: true, autoplay: true, muted: true, playsInline: true,
      onerror: () => set(false, el('p', { textContent: 'The film will not play here. The written steps are all you need.' })),
    });
    film.setAttribute('src', `/film/${id}.mp4`);
    film.setAttribute('aria-label', `Film: ${place.closest('.step').querySelector('h2').textContent}`);
    set(true, film);
    film.scrollIntoView({ block: 'nearest' }); // browsers do not start a film that is out of sight
    film.play()?.catch(() => {}); // it can still be started by hand
  };
  set(false);
  return [button, place];
}

export function newStep(id) {
  const place = (name) => el('div', { className: name });
  const li = el('li', { className: 'step', id: `step-${id}` }, el('div', { className: 'head' }, el('h2', { tabIndex: -1 }), el('span', { className: 'status' })),
    place('stage'), place('body'), ...filmFor(id), place('details'));
  return li;
}

export function drawStep(li, s) {
  const act = (action, name, className) => el('button', { textContent: name, className, onclick: () => send('/act', { id: s.id, action }) });
  li.dataset.status = s.status;
  li.querySelector('h2').textContent = s.title;
  li.querySelector('.status').textContent = WORDS[s.status];
  part(li.querySelector('.stage'), [s.status, s.stage], () => s.stage && ['running', 'needs-you'].includes(s.status) && el('p', { textContent: s.stage }));
  part(li.querySelector('.body'), [s.status, s.need, s.note, s.problem, s.question], () => {
    if (s.status === 'asking') return [el('p', { className: 'ask', textContent: s.question.ask }), line(s.question.why), act('yes', 'Yes', 'go'), act('not-now', 'Not now', 'alt')];
    if (s.status === 'not-now') return act('yes', 'Set this up after all', 'alt');
    if (s.status === 'failed') return [el('p', { className: 'problem', textContent: s.problem }), act('retry', 'Try again', 'go'), s.question && act('not-now', 'Not now', 'alt')];
    if (s.need) return [drawNeed(s.id, s.need), s.question && s.need.kind !== 'terminal' && act('not-now', 'Not now', 'alt')].flat();
    return [...(s.note ?? '').split('\n').filter(Boolean).map(line), s.status === 'done' && s.again && act('again', s.again, 'alt')];
  });
  const folded = li.querySelector('.details');
  if (s.details.length && !folded.firstChild) folded.append(el('details', {}, el('summary', { textContent: 'Details' }), el('pre')));
  const pre = folded.querySelector('pre');
  if (pre && pre.textContent !== s.details.join('\n')) pre.textContent = s.details.join('\n');
}

function draw({ steps, finished }) {
  const home = document.getElementById('steps');
  const news = [];
  for (const s of steps) {
    let li = document.getElementById(`step-${s.id}`);
    if (!li) home.append(li = newStep(s.id));
    if (announced.has(s.id) && announced.get(s.id) !== s.status) news.push(`${s.title}: ${WORDS[s.status]}`);
    announced.set(s.id, s.status);
    drawStep(li, s);
  }
  if (news.length) document.getElementById('live').textContent = news.join('. ');
  part(document.getElementById('end'), finished, () => finished && [
    el('h2', { textContent: 'All done' }),
    el('p', { textContent: 'Paste the same line into Terminal again whenever you want to update, or add an extra.' }),
    link(APP, 'Open Route Roulette'),
    el('button', { textContent: 'Close the installer', className: 'alt', onclick: () => { closing = true; send('/close'); } }),
  ]);
}

const notice = (text) => part(document.getElementById('notice'), text, () => text && el('p', { className: 'problem', textContent: text }));

async function look() {
  try {
    const res = await fetch('/state', { headers: { 'x-token': token } });
    if (!res.ok) return notice('Open the address shown in Terminal.');
    draw(await res.json());
    notice('');
    document.body.classList.remove('stopped');
  } catch {
    document.body.classList.add('stopped');
    notice(closing ? 'The installer has closed. You can close this page too.' : 'The installer has stopped. Paste the line into Terminal again to carry on.');
  }
}

export function start() {
  const given = new URLSearchParams(location.search).get('t');
  if (given) {
    sessionStorage.setItem('token', given);
    history.replaceState(null, '', '/'); // out of the address and the history
  }
  token = sessionStorage.getItem('token') ?? '';
  const again = async () => { await look(); setTimeout(again, EVERY_MS); };
  again();
}
if (import.meta.url.startsWith('http')) start();
