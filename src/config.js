// Every number that affects how hard the game is lives here.
export const PLAYER_SPEED = 6; // metres per second
export const PLAYER_RADIUS = 0.35;
export const EYE_HEIGHT = 1.65;

export const LOCK_HOLD = 20; // seconds a locked door holds the horde
export const PUZZLE_TIME_SCALE = 0.25; // horde clock speed while a puzzle is open
export const WRONG_ANSWER_DELAY = 2; // seconds input is blocked after a wrong answer
export const CATCH_DISTANCE = 1; // metres

// hordeFloorTime: seconds the horde needs to cross one unlocked floor.
// headStart: seconds on the timer when the run begins.
// tiers: puzzle difficulty (1-3) at the first and last floor.
export const DIFFICULTIES = {
  easy: { label: 'Easy', floors: 4, hordeFloorTime: 5, headStart: 20, tiers: [1, 1] },
  normal: { label: 'Normal', floors: 6, hordeFloorTime: 3, headStart: 18, tiers: [1, 2] },
  hard: { label: 'Hard', floors: 10, hordeFloorTime: 2, headStart: 20, tiers: [2, 3] },
};
