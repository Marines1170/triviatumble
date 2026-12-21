export const SIZE = 8;

export function emptyBoard() {
  return Array.from({ length: SIZE }, () => Array.from({ length: SIZE }, () => null));
}

export function cloneBoard(board) {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

export function canPlace(board, cells, row, col) {
  return cells.every(({ r, c }) => {
    const rr = row + r;
    const cc = col + c;
    return rr >= 0 && cc >= 0 && rr < SIZE && cc < SIZE && board[rr][cc] == null;
  });
}

export function placePiece(board, piece, row, col) {
  const next = cloneBoard(board);
  for (const { r, c } of piece.cells) {
    next[row + r][col + c] = {
      color: piece.color,
      gem: Boolean(piece.gem),
    };
  }
  return next;
}

export function findClears(board) {
  const rows = [];
  const cols = [];
  for (let r = 0; r < SIZE; r += 1) {
    if (board[r].every((cell) => cell != null)) rows.push(r);
  }
  for (let c = 0; c < SIZE; c += 1) {
    if (board.every((row) => row[c] != null)) cols.push(c);
  }
  return { rows, cols, lines: rows.length + cols.length };
}

export function applyClears(board, clears) {
  const next = cloneBoard(board);
  const cleared = [];
  const keys = new Set();
  for (const r of clears.rows) {
    for (let c = 0; c < SIZE; c += 1) keys.add(`${r}:${c}`);
  }
  for (const c of clears.cols) {
    for (let r = 0; r < SIZE; r += 1) keys.add(`${r}:${c}`);
  }
  for (const key of keys) {
    const [r, c] = key.split(":").map(Number);
    if (next[r][c]) cleared.push({ r, c, ...next[r][c] });
    next[r][c] = null;
  }
  return { board: next, cleared };
}

export function anyMove(board, tray) {
  return tray.some((piece) => {
    if (!piece) return false;
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        if (canPlace(board, piece.cells, r, c)) return true;
      }
    }
    return false;
  });
}

export function bombArea(board, row, col, radius = 1) {
  const next = cloneBoard(board);
  const cleared = [];
  for (let r = row - radius; r <= row + radius; r += 1) {
    for (let c = col - radius; c <= col + radius; c += 1) {
      if (r < 0 || c < 0 || r >= SIZE || c >= SIZE) continue;
      if (next[r][c]) cleared.push({ r, c, ...next[r][c] });
      next[r][c] = null;
    }
  }
  return { board: next, cleared };
}

export function previewCells(cells, row, col) {
  return cells.map(({ r, c }) => ({ r: row + r, c: col + c }));
}

export function seedGems(board, count, rand = Math.random) {
  const next = cloneBoard(board);
  let placed = 0;
  let guard = 0;
  while (placed < count && guard < 80) {
    guard += 1;
    const r = Math.floor(rand() * SIZE);
    const c = Math.floor(rand() * SIZE);
    if (next[r][c]) continue;
    next[r][c] = { color: "#FFE033", gem: true };
    placed += 1;
  }
  return next;
}
