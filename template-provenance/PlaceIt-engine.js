// ---------------------------------------------------------------------------
// Place It — core game engine (deterministic, seeded). Pure-ish: no DOM here.
// ---------------------------------------------------------------------------

export const COLS = 10;
export const ROWS = 20;
export const HIDDEN = 2; // spawn rows above the visible field
export const TOTAL_ROWS = ROWS + HIDDEN;

// Candy palette per the STYLE FORMULA, keyed by piece.
export const COLORS = {
  I: "#33c7e6", // aqua
  O: "#ffd23f", // sunshine yellow
  T: "#b06fd6", // grape
  S: "#9bd64a", // lime
  Z: "#ef5350", // cherry red
  J: "#3f7be6", // cobalt
  L: "#ff9a3f", // tangerine
};
export const PIECES = ["I", "O", "T", "S", "Z", "J", "L"];

// Rotation states as 4x4 (or 3x3) cell coordinate lists. SRS-like.
// Each entry: array of [x,y] filled cells for rotation 0; we rotate by formula.
const SHAPES = {
  I: [[0, 1], [1, 1], [2, 1], [3, 1]],
  O: [[1, 0], [2, 0], [1, 1], [2, 1]],
  T: [[1, 0], [0, 1], [1, 1], [2, 1]],
  S: [[1, 0], [2, 0], [0, 1], [1, 1]],
  Z: [[0, 0], [1, 0], [1, 1], [2, 1]],
  J: [[0, 0], [0, 1], [1, 1], [2, 1]],
  L: [[2, 0], [0, 1], [1, 1], [2, 1]],
};
// Bounding box size used for rotation pivot.
const BOX = { I: 4, O: 4, T: 3, S: 3, Z: 3, J: 3, L: 3 };

// Rotate a cell within an n x n box, dir = +1 (CW) or -1 (CCW).
function rotateCell([x, y], n, dir) {
  if (dir === 1) return [n - 1 - y, x];
  return [y, n - 1 - x];
}

export function pieceCells(type, rot) {
  const n = BOX[type];
  let cells = SHAPES[type].map((c) => c.slice());
  const turns = ((rot % 4) + 4) % 4;
  for (let t = 0; t < turns; t++) cells = cells.map((c) => rotateCell(c, n, 1));
  return cells;
}

// Wall-kick offsets (simplified SRS). Keyed by piece family and rotation transition.
const KICKS_JLSTZ = {
  "0>1": [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  "1>0": [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  "1>2": [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  "2>1": [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  "2>3": [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  "3>2": [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  "3>0": [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  "0>3": [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
};
const KICKS_I = {
  "0>1": [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  "1>0": [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  "1>2": [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  "2>1": [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  "2>3": [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  "3>2": [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  "3>0": [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  "0>3": [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
};

// Mulberry32 seeded RNG — deterministic.
export function makeRNG(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Gravity table: frames per cell drop at each level (60fps reference).
const GRAVITY_FRAMES = [48, 43, 38, 33, 28, 23, 18, 13, 8, 6, 5, 5, 4, 4, 4, 3, 3, 3, 2, 2, 2, 1];
function gravityForLevel(level) {
  const idx = Math.min(level, GRAVITY_FRAMES.length - 1);
  return GRAVITY_FRAMES[idx];
}

export class Game {
  constructor(seed = (Math.random() * 1e9) | 0) {
    this.seed = seed >>> 0;
    this.reset();
  }

  reset() {
    this.rng = makeRNG(this.seed);
    this.grid = Array.from({ length: TOTAL_ROWS }, () => new Array(COLS).fill(null));
    this.bag = [];
    this.queue = [];
    for (let i = 0; i < 5; i++) this.queue.push(this.nextFromBag());
    this.hold = null;
    this.holdUsed = false;
    this.score = 0;
    this.lines = 0;
    this.level = 0;
    this.over = false;
    this.dropFrames = 0;
    this.lockTimer = 0;
    this.lockMax = 30;        // ~0.5s lock delay
    this.lockResets = 0;
    this.maxLockResets = 15;
    this.softDrop = false;
    // events surfaced to the presentation layer (consumed & cleared each frame)
    this.events = [];
    this.spawn();
  }

  nextFromBag() {
    if (this.bag.length === 0) {
      this.bag = PIECES.slice();
      // Fisher–Yates with seeded RNG
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    return this.bag.pop();
  }

  spawn(type) {
    this.cur = {
      type: type || this.queue.shift(),
      rot: 0,
      x: 3,
      y: 0,
    };
    if (!type) this.queue.push(this.nextFromBag());
    this.holdUsed = false;
    this.lockTimer = 0;
    this.lockResets = 0;
    this.dropFrames = 0;
    // top-out check: if spawn collides, game over
    if (this.collides(this.cur.x, this.cur.y, this.cur.rot)) {
      this.over = true;
      this.events.push({ t: "gameover" });
    } else {
      this.events.push({ t: "spawn" });
    }
  }

  cells(piece = this.cur) {
    return pieceCells(piece.type, piece.rot).map(([cx, cy]) => [piece.x + cx, piece.y + cy]);
  }

  collides(x, y, rot, type = this.cur.type) {
    const cells = pieceCells(type, rot);
    for (const [cx, cy] of cells) {
      const gx = x + cx, gy = y + cy;
      if (gx < 0 || gx >= COLS || gy >= TOTAL_ROWS) return true;
      if (gy >= 0 && this.grid[gy][gx]) return true;
    }
    return false;
  }

  onGround() {
    return this.collides(this.cur.x, this.cur.y + 1, this.cur.rot);
  }

  move(dx) {
    if (this.over) return false;
    if (!this.collides(this.cur.x + dx, this.cur.y, this.cur.rot)) {
      this.cur.x += dx;
      this.touchLockReset();
      this.events.push({ t: "move" });
      return true;
    }
    return false;
  }

  rotate(dir) {
    if (this.over) return false;
    if (this.cur.type === "O") return false; // O doesn't rotate meaningfully
    const from = this.cur.rot;
    const to = ((from + dir) % 4 + 4) % 4;
    const key = `${from}>${to}`;
    const table = this.cur.type === "I" ? KICKS_I : KICKS_JLSTZ;
    const kicks = table[key] || [[0, 0]];
    for (const [kx, ky] of kicks) {
      const nx = this.cur.x + kx, ny = this.cur.y - ky; // y inverted vs SRS notation
      if (!this.collides(nx, ny, to)) {
        this.cur.x = nx; this.cur.y = ny; this.cur.rot = to;
        this.touchLockReset();
        this.events.push({ t: "rotate" });
        return true;
      }
    }
    return false;
  }

  touchLockReset() {
    if (this.onGround() && this.lockResets < this.maxLockResets) {
      this.lockTimer = 0;
      this.lockResets++;
    }
  }

  holdPiece() {
    if (this.over || this.holdUsed) return false;
    this.holdUsed = true;
    if (this.hold == null) {
      this.hold = this.cur.type;
      this.spawn();
    } else {
      const swap = this.hold;
      this.hold = this.cur.type;
      this.spawn(swap);
    }
    this.events.push({ t: "hold" });
    return true;
  }

  ghostY() {
    let gy = this.cur.y;
    while (!this.collides(this.cur.x, gy + 1, this.cur.rot)) gy++;
    return gy;
  }

  hardDrop() {
    if (this.over) return;
    const gy = this.ghostY();
    const dist = gy - this.cur.y;
    this.cur.y = gy;
    this.score += dist * 2; // hard drop bonus
    this.events.push({ t: "harddrop", dist });
    this.lockPiece();
  }

  lockPiece() {
    for (const [gx, gy] of this.cells()) {
      if (gy >= 0) this.grid[gy][gx] = this.cur.type;
    }
    this.events.push({ t: "lock" });
    this.clearLines();
    if (!this.over) this.spawn();
  }

  clearLines() {
    let cleared = [];
    for (let y = 0; y < TOTAL_ROWS; y++) {
      if (this.grid[y].every((c) => c !== null)) cleared.push(y);
    }
    if (cleared.length === 0) return;
    for (const y of cleared) this.grid.splice(y, 1);
    for (let i = 0; i < cleared.length; i++) this.grid.unshift(new Array(COLS).fill(null));
    const n = cleared.length;
    this.lines += n;
    const base = [0, 100, 300, 500, 800][n];
    this.score += base * (this.level + 1);
    const newLevel = Math.floor(this.lines / 10);
    if (newLevel > this.level) {
      this.level = newLevel;
      this.events.push({ t: "levelup", level: this.level });
    }
    this.events.push({ t: "clear", rows: cleared, n });
  }

  // Advance one fixed simulation step. cmds: {left,right,softDrop,...} handled outside;
  // this only ticks gravity & lock. Movement/rotation are event-driven calls above.
  tick() {
    if (this.over) return;
    const g = gravityForLevel(this.level);
    const speed = this.softDrop ? Math.min(g, 2) : g;
    this.dropFrames++;
    if (this.dropFrames >= speed) {
      this.dropFrames = 0;
      if (!this.collides(this.cur.x, this.cur.y + 1, this.cur.rot)) {
        this.cur.y++;
        if (this.softDrop) this.score += 1;
      }
    }
    if (this.onGround()) {
      this.lockTimer++;
      if (this.lockTimer >= this.lockMax) {
        this.lockPiece();
      }
    } else {
      this.lockTimer = 0;
    }
  }

  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }
}
