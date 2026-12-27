const $ = (id) => document.getElementById(id);

export const formatTime = (sec) => {
  const s = Math.max(0, sec);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
};

const load = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(`zombie-escape-${key}`)) ?? fallback;
  } catch {
    return fallback;
  }
};
const save = (key, value) => {
  try {
    localStorage.setItem(`zombie-escape-${key}`, JSON.stringify(value));
  } catch { /* storage may be disabled */ }
};

export const settings = {
  sensitivity: load('sensitivity', 1),
  volume: load('volume', 0.7),
  difficulty: load('difficulty', 'normal'),
  best: load('best', {}),
  set(key, value) {
    this[key] = value;
    save(key, value);
  },
};

const text = (id, value) => {
  const el = $(id);
  if (el.textContent !== value) el.textContent = value;
};

export const ui = {
  $,
  show(screen) {
    for (const id of ['menu', 'pause', 'end']) $(id).hidden = id !== screen;
    $('hud').hidden = screen === 'menu' || screen === 'end';
  },

  hud({ eta, slowed, floor, floors, locks, time, playerT, hordeT, blocked }) {
    // Round up so the clock only shows 00:00 when you are caught.
    text('timer', formatTime(Math.ceil(eta)));
    $('timer-box').className = eta <= 6 ? 'danger' : eta <= 14 ? 'warn' : '';
    text('timer-note', slowed ? 'ZOMBIES SLOWED' : blocked ? 'HELD AT A LOCKED DOOR' : '');
    text('floor', floor > floors ? 'TERRACE' : `FLOOR ${floor} / ${floors}`);
    text('locks', `Doors locked: ${locks}`);
    text('clock', formatTime(time));
    $('mark-player').style.left = `${playerT * 100}%`;
    $('mark-horde').style.left = `${hordeT * 100}%`;
    $('vignette').style.opacity = Math.max(0, Math.min(1, (13 - eta) / 12)).toFixed(3);
  },

  prompt(html) {
    const el = $('prompt');
    el.hidden = !html;
    if (html && el.innerHTML !== html) el.innerHTML = html;
  },

  toast(message, tone = '') {
    const el = $('toast');
    el.textContent = message;
    el.className = '';
    void el.offsetWidth; // restart the animation
    el.className = `show ${tone}`;
  },

  openPuzzle(puzzle) {
    text('puzzle-title', puzzle.title);
    text('puzzle-question', puzzle.question);
    $('puzzle-question').className = puzzle.type;
    text('puzzle-message', '');
    const input = $('puzzle-input');
    input.value = '';
    input.disabled = false;
    input.inputMode = puzzle.numeric ? 'numeric' : 'text';
    $('puzzle').hidden = false;
    input.focus();
  },

  puzzleWrong(blocked) {
    const input = $('puzzle-input');
    text('puzzle-message', blocked ? 'Wrong! The key jams for a moment…' : 'Try again');
    $('puzzle').classList.toggle('wrong', blocked);
    input.disabled = blocked;
    if (!blocked) {
      input.focus();
      input.select();
    }
  },

  closePuzzle() {
    $('puzzle').hidden = true;
    $('puzzle').classList.remove('wrong');
    $('puzzle-input').blur();
  },

  end({ won, time, floor, floors, locks, difficulty, isBest }) {
    $('end').className = won ? 'screen won' : 'screen lost';
    text('end-title', won ? 'You escaped' : 'They got you');
    text('end-detail', won
      ? `${difficulty} cleared in ${formatTime(time)}${isBest ? ' (new best!)' : ''}, with ${locks} doors locked.`
      : `You reached ${floor > floors ? 'the terrace' : `floor ${floor} of ${floors}`} and locked ${locks} door${locks === 1 ? '' : 's'}.`);
    text('end-tip', won ? '' : locks === 0 ? 'Tip: you can\'t outrun them. Lock doors behind you with E.' : 'Tip: every lock buys 20 seconds.');
    this.show('end');
    $('again').focus();
  },
};
