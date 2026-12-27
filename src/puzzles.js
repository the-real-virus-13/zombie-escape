const RIDDLES = [
  [1, 'What has keys but can\'t open locks?', ['piano', 'keyboard']],
  [1, 'What has hands but can\'t clap?', ['clock', 'watch']],
  [1, 'What gets wetter the more it dries?', ['towel']],
  [1, 'What has to be broken before you can use it?', ['egg']],
  [1, 'What has one eye but can\'t see?', ['needle']],
  [1, 'What goes up but never comes down?', ['age']],
  [1, 'What has teeth but can\'t bite?', ['comb', 'saw', 'zipper']],
  [1, 'What has a neck but no head?', ['bottle', 'shirt', 'guitar']],
  [1, 'What can you catch but not throw?', ['cold', 'flu']],
  [1, 'I am tall when young and short when old. I give light. What am I?', ['candle']],
  [1, 'What belongs to you, but others use it more than you do?', ['name']],
  [1, 'What is full of holes but still holds water?', ['sponge']],
  [1, 'What has four legs and a top, but can\'t walk?', ['table', 'desk']],
  [1, 'What has a thumb and four fingers but is not alive?', ['glove']],
  [2, 'I follow you all day in the sun but vanish in the dark. What am I?', ['shadow']],
  [2, 'The more you take, the more you leave behind. What are they?', ['footsteps', 'footprints', 'steps']],
  [2, 'I speak without a mouth and hear without ears. I repeat your last words. What am I?', ['echo']],
  [2, 'I have cities but no houses, forests but no trees, and water but no fish. What am I?', ['map']],
  [2, 'What can travel around the world while staying in a corner?', ['stamp', 'postage stamp']],
  [2, 'What gets bigger the more you take away from it?', ['hole', 'pit']],
  [2, 'Feed me and I live. Give me water and I die. What am I?', ['fire', 'flame']],
  [2, 'I have branches but no fruit, trunk or leaves. People trust me with money. What am I?', ['bank']],
  [2, 'What runs but never walks, has a mouth but never talks, and has a bed but never sleeps?', ['river', 'stream']],
  [2, 'What building has the most stories?', ['library']],
  [2, 'What breaks the moment you say its name?', ['silence']],
  [2, 'What is always in front of you but can\'t be seen?', ['future', 'tomorrow']],
  [2, 'What goes up and down but never moves?', ['stairs', 'staircase', 'stairway', 'stair']],
  [2, 'I am lighter than a feather, yet the strongest person can\'t hold me for five minutes. What am I?', ['breath']],
  [3, 'What appears once in a minute, twice in a moment, but never in a thousand years?', ['m', 'letter m']],
  [3, 'The person who makes it sells it. The buyer never uses it. The user never sees it. What is it?', ['coffin', 'casket']],
  [3, 'Take off my skin and I won\'t cry, but you will. What am I?', ['onion']],
  [3, 'What five-letter word becomes shorter when you add two letters to it?', ['short']],
  [3, 'If you have me, you want to share me. If you share me, you no longer have me. What am I?', ['secret']],
  [3, 'What can fill a room but takes up no space?', ['light']],
  [3, 'I am not alive, but I grow. I have no lungs, but I need air. What am I?', ['fire', 'flame']],
  [3, 'What word is always spelled incorrectly in every dictionary?', ['incorrectly', 'wrong']],
  [3, 'What must you keep after giving it to someone else?', ['word', 'promise']],
  [3, 'What flies without wings and heals all wounds?', ['time']],
  [3, 'What English word has three double letters in a row and does your accounts?', ['bookkeeper', 'bookkeeping']],
  [3, 'What begins with T, ends with T, and has T in it?', ['teapot']],
];

const randomInt = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
const pick = (rng, list) => list[Math.floor(rng() * list.length)];

export function normalize(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(it is|its|an|a|the|your|my) /, '')
    .replace(/^(an|a|the|your|my) /, '');
}

export function checkAnswer(puzzle, input) {
  const given = normalize(input);
  if (!given) return false;
  if (puzzle.numeric) return /^-?\d+$/.test(given) && Number(given) === Number(puzzle.answers[0]);
  const singular = (w) => (w.length > 3 ? w.replace(/s$/, '') : w);
  return puzzle.answers.some((a) => a === given || singular(a) === singular(given));
}

const MATHS = {
  1: [
    (r) => {
      const [a, b] = [randomInt(r, 12, 49), randomInt(r, 11, 48)];
      return [`${a} + ${b} = ?`, a + b];
    },
    (r) => {
      const [a, b] = [randomInt(r, 3, 9), randomInt(r, 4, 12)];
      return [`${a} × ${b} = ?`, a * b];
    },
    (r) => {
      const [b, d] = [randomInt(r, 11, 39), randomInt(r, 6, 40)];
      return [`${b + d} − ${b} = ?`, d];
    },
  ],
  2: [
    (r) => {
      const [a, x, b] = [randomInt(r, 2, 9), randomInt(r, 2, 12), randomInt(r, 3, 25)];
      return [`${a}x + ${b} = ${a * x + b}`, x, 'Find x'];
    },
    (r) => {
      const [a, b, c] = [randomInt(r, 5, 30), randomInt(r, 3, 9), randomInt(r, 3, 9)];
      return [`${a} + ${b} × ${c} = ?`, a + b * c];
    },
    (r) => {
      const [a, q, b] = [randomInt(r, 3, 9), randomInt(r, 3, 12), randomInt(r, 4, 20)];
      return [`${a * q} ÷ ${a} + ${b} = ?`, q + b];
    },
  ],
  3: [
    (r) => {
      const [c, x, d] = [randomInt(r, 2, 5), randomInt(r, 3, 12), randomInt(r, 2, 4)];
      const a = c + d;
      const b = randomInt(r, 2, 15);
      return [`${a}x − ${b} = ${c}x + ${d * x - b}`.replace('+ -', '− '), x, 'Find x'];
    },
    (r) => {
      const [a, x, b] = [randomInt(r, 2, 7), randomInt(r, 2, 12), randomInt(r, 2, 9)];
      return [`${a}(x + ${b}) = ${a * (x + b)}`, x, 'Find x'];
    },
    (r) => {
      const [x, b] = [randomInt(r, 4, 12), randomInt(r, 3, 20)];
      return [`x² + ${b} = ${x * x + b}`, x, 'Find x (positive)'];
    },
  ],
};

const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));

// Each returns shown terms followed by the answer as the last item.
const PATTERNS = {
  1: [
    (r) => {
      const [a, d] = [randomInt(r, 1, 20), randomInt(r, 3, 9)];
      return range(6, (i) => a + d * i);
    },
    (r) => {
      const [a, d] = [randomInt(r, 60, 99), randomInt(r, 3, 9)];
      return range(6, (i) => a - d * i);
    },
    (r) => {
      const a = randomInt(r, 1, 7);
      return range(6, (i) => a * 2 ** i);
    },
  ],
  2: [
    (r) => {
      const o = randomInt(r, 1, 6);
      return range(6, (i) => (i + o) ** 2);
    },
    (r) => {
      const [a, d] = [randomInt(r, 1, 12), randomInt(r, 1, 4)];
      return range(6, (i) => a + d * i + (i * (i - 1)) / 2);
    },
    (r) => {
      const [a, b] = [randomInt(r, 1, 5), randomInt(r, 2, 7)];
      const t = [a, b];
      while (t.length < 7) t.push(t.at(-1) + t.at(-2));
      return t;
    },
    (r) => {
      const [start, step] = [randomInt(r, 0, 4), randomInt(r, 2, 4)];
      return range(6, (i) => String.fromCharCode(65 + start + step * i));
    },
  ],
  3: [
    (r) => {
      const [a, b, p] = [randomInt(r, 1, 9), randomInt(r, 30, 50), randomInt(r, 2, 6)];
      const q = randomInt(r, 2, 5);
      return range(8, (i) => (i % 2 ? b - q * ((i - 1) / 2) : a + p * (i / 2)));
    },
    (r) => {
      const [a, k] = [randomInt(r, 1, 4), randomInt(r, 1, 3)];
      const t = [a];
      while (t.length < 6) t.push(t.at(-1) * 2 + k);
      return t;
    },
    (r) => {
      const [k, o] = [randomInt(r, 1, 9), randomInt(r, 1, 4)];
      return range(6, (i) => (i + o) ** 2 + k);
    },
    (r) => {
      const start = randomInt(r, 0, 5);
      return range(6, (i) => String.fromCharCode(65 + start + (i * (i + 1)) / 2));
    },
  ],
};

const TYPES = ['maths', 'pattern', 'riddle'];

// Hands out puzzles for one run: types rotate and nothing repeats.
export class PuzzleDeck {
  constructor(rng = Math.random) {
    this.rng = rng;
    this.used = new Set();
    this.turn = Math.floor(rng() * TYPES.length);
  }

  next(tier) {
    const type = TYPES[this.turn++ % TYPES.length];
    let puzzle;
    for (let tries = 0; tries < 200; tries++) {
      puzzle = this.make(type, tier);
      if (!this.used.has(puzzle.question)) break;
    }
    this.used.add(puzzle.question);
    return puzzle;
  }

  make(type, tier) {
    const { rng } = this;
    if (type === 'maths') {
      const [question, answer, hint] = pick(rng, MATHS[tier])(rng);
      return { type, title: hint ?? 'Solve it', question, answers: [String(answer)], numeric: true };
    }
    if (type === 'pattern') {
      const terms = pick(rng, PATTERNS[tier])(rng);
      const answer = terms.at(-1);
      const numeric = typeof answer === 'number';
      return {
        type,
        title: numeric ? 'What number comes next?' : 'What letter comes next?',
        question: `${terms.slice(0, -1).join(',  ')},  ?`,
        answers: [String(answer).toLowerCase()],
        numeric,
      };
    }
    let pool = RIDDLES.filter((x) => x[0] === tier && !this.used.has(x[1]));
    if (!pool.length) pool = RIDDLES.filter((x) => !this.used.has(x[1]));
    if (!pool.length) pool = RIDDLES;
    const [, question, answers] = pick(rng, pool);
    return { type, title: 'Riddle', question, answers, numeric: false };
  }
}

export { RIDDLES, MATHS, PATTERNS };
