export const COLORS = [
  { fill: "#B8FF2C", hi: "#e4ff8a", lo: "#5FD300" },
  { fill: "#FF3ED6", hi: "#ff8ae8", lo: "#B8119E" },
  { fill: "#FF8C1A", hi: "#ffc078", lo: "#E04A00" },
  { fill: "#00F5D4", hi: "#7dffec", lo: "#00A896" },
  { fill: "#7C6CFF", hi: "#b4aaff", lo: "#4B32E8" },
  { fill: "#FF5470", hi: "#ff8ea0", lo: "#D91E48" },
  { fill: "#FFE033", hi: "#fff08a", lo: "#E69F00" },
];

const SHAPES = [
  [[0, 0]],
  [[0, 0], [0, 1]],
  [[0, 0], [1, 0]],
  [[0, 0], [0, 1], [0, 2]],
  [[0, 0], [1, 0], [2, 0]],
  [[0, 0], [0, 1], [0, 2], [0, 3]],
  [[0, 0], [1, 0], [2, 0], [3, 0]],
  [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]],
  [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]],
  [[0, 0], [0, 1], [1, 0], [1, 1]],
  [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]],
  [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [2, 1]],
  [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]],
  [[0, 0], [1, 0], [1, 1]],
  [[0, 1], [1, 0], [1, 1]],
  [[0, 0], [0, 1], [1, 0]],
  [[0, 0], [0, 1], [1, 1]],
  [[0, 0], [1, 0], [2, 0], [2, 1]],
  [[0, 0], [0, 1], [0, 2], [1, 0]],
  [[0, 0], [0, 1], [1, 1], [2, 1]],
  [[0, 2], [1, 0], [1, 1], [1, 2]],
  [[0, 1], [1, 1], [2, 0], [2, 1]],
  [[0, 0], [1, 0], [1, 1], [1, 2]],
  [[0, 0], [0, 1], [1, 0], [2, 0]],
  [[0, 0], [0, 1], [0, 2], [1, 2]],
  [[0, 0], [0, 1], [0, 2], [1, 1]],
  [[0, 1], [1, 0], [1, 1], [2, 1]],
  [[0, 1], [1, 0], [1, 1], [1, 2]],
  [[0, 0], [1, 0], [1, 1], [2, 0]],
  [[0, 1], [0, 2], [1, 0], [1, 1]],
  [[0, 0], [1, 0], [1, 1], [2, 1]],
  [[0, 0], [0, 1], [1, 1], [1, 2]],
  [[0, 1], [1, 0], [1, 1], [2, 0]],
  [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]],
  [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2]],
  [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]],
  [[0, 0], [0, 1], [0, 2], [1, 0], [2, 0]],
];

export function normalizeCells(cells) {
  const minR = Math.min(...cells.map((c) => c.r));
  const minC = Math.min(...cells.map((c) => c.c));
  return cells
    .map((c) => ({ r: c.r - minR, c: c.c - minC }))
    .sort((a, b) => a.r - b.r || a.c - b.c);
}

export function rotateCells(cells) {
  return normalizeCells(cells.map(({ r, c }) => ({ r: c, c: -r })));
}

export function shapeSize(cells) {
  return {
    rows: Math.max(...cells.map((c) => c.r)) + 1,
    cols: Math.max(...cells.map((c) => c.c)) + 1,
  };
}

let uid = 1;

export function makePiece(rand = Math.random) {
  const shape = SHAPES[Math.floor(rand() * SHAPES.length)];
  const color = COLORS[Math.floor(rand() * COLORS.length)].fill;
  const gem = rand() < 0.12;
  return {
    uid: `p${uid++}`,
    color,
    gem,
    cells: shape.map(([r, c]) => ({ r, c })),
  };
}

export function dealTray(rand = Math.random) {
  return [makePiece(rand), makePiece(rand), makePiece(rand)];
}

export function colorStyle(fill) {
  const found = COLORS.find((c) => c.fill === fill) || { fill, hi: fill, lo: fill };
  return {
    "--gem": found.fill,
    "--gem-hi": found.hi,
    "--gem-lo": found.lo,
  };
}
