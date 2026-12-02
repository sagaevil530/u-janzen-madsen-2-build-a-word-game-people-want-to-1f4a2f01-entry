// board.js — the letter well: an 8x8 grid of falling tiles.
// A tile is { letter, id }. Columns are stacks: index 0 is the top row.
// Gravity pulls tiles down after a detonation; a fresh row pushes in from
// the top on a timer, and the well overflows when a column is already full.

const BOARD_COLS = 8;
const BOARD_ROWS = 8;

class LetterWell {
  constructor(random) {
    this.random = random;
    this.nextId = 1;
    // grid[row][col], null where empty. Row 0 is the top of the well.
    this.grid = [];
    for (let r = 0; r < BOARD_ROWS; r++) {
      const row = [];
      for (let c = 0; c < BOARD_COLS; c++) row.push(null);
      this.grid.push(row);
    }
    this.path = []; // selected cells, in order: { row, col }
    this.fillTo(6); // start 6 rows deep so the player has room to breathe
  }

  /** Fill empty cells from the top until every column holds `rows` tiles. */
  fillTo(rows) {
    for (let c = 0; c < BOARD_COLS; c++) {
      let count = 0;
      for (let r = 0; r < BOARD_ROWS; r++) if (this.grid[r][c]) count++;
      for (let r = BOARD_ROWS - count - 1; r >= BOARD_ROWS - rows; r--) {
        if (!this.grid[r][c]) this.grid[r][c] = this.newTile();
      }
    }
  }

  newTile() {
    return { letter: drawLetter(this.random), id: this.nextId++ };
  }

  tileAt(row, col) {
    if (row < 0 || row >= BOARD_ROWS || col < 0 || col >= BOARD_COLS) return null;
    return this.grid[row][col];
  }

  /** A cell may join the path when it holds a tile, is unused, and touches the last cell. */
  canSelect(row, col) {
    if (!this.tileAt(row, col)) return false;
    if (this.path.some((p) => p.row === row && p.col === col)) return false;
    if (this.path.length === 0) return true;
    const last = this.path[this.path.length - 1];
    const dr = Math.abs(last.row - row);
    const dc = Math.abs(last.col - col);
    return dr + dc === 1; // orthogonal neighbours only: no diagonals
  }

  /** Toggle a cell: tap a selected cell to walk the path back to it. */
  select(row, col) {
    const at = this.path.findIndex((p) => p.row === row && p.col === col);
    if (at !== -1) {
      this.path = this.path.slice(0, at + 1);
      return true;
    }
    if (!this.canSelect(row, col)) return false;
    this.path.push({ row, col });
    return true;
  }

  undoLast() {
    this.path.pop();
  }

  clearPath() {
    this.path = [];
  }

  currentWord() {
    return this.path.map((p) => this.grid[p.row][p.col].letter).join('').toLowerCase();
  }

  /** Remove the path's tiles, then let everything above fall. Returns the letters. */
  detonate() {
    const letters = this.currentWord();
    const removed = this.path.map((p) => ({ row: p.row, col: p.col }));
    for (const p of removed) this.grid[p.row][p.col] = null;
    this.path = [];
    this.applyGravity();
    return { letters, removed };
  }

  applyGravity() {
    for (let c = 0; c < BOARD_COLS; c++) {
      let write = BOARD_ROWS - 1;
      for (let r = BOARD_ROWS - 1; r >= 0; r--) {
        if (this.grid[r][c]) {
          if (write !== r) {
            this.grid[write][c] = this.grid[r][c];
            this.grid[r][c] = null;
          }
          write--;
        }
      }
    }
  }

  /** Drop one fresh tile onto every column's stack. False when any column is full: overflow. */
  pushRow() {
    for (let c = 0; c < BOARD_COLS; c++) {
      if (this.grid[0][c]) return false; // top cell taken: the well is full
    }
    for (let c = 0; c < BOARD_COLS; c++) {
      let count = 0;
      for (let r = 0; r < BOARD_ROWS; r++) if (this.grid[r][c]) count++;
      // Gravity keeps each column bottom-packed, so the new tile lands
      // directly on top of the stack, at row 8 - count - 1.
      this.grid[BOARD_ROWS - count - 1][c] = this.newTile();
    }
    return true;
  }

  /** How full the well is, 0..1 — drives the danger meter. */
  fullness() {
    let filled = 0;
    for (let r = 0; r < BOARD_ROWS; r++) {
      for (let c = 0; c < BOARD_COLS; c++) if (this.grid[r][c]) filled++;
    }
    return filled / (BOARD_COLS * BOARD_ROWS);
  }

  /** Number of tiles stacked in the tallest column. */
  tallestColumn() {
    let tallest = 0;
    for (let c = 0; c < BOARD_COLS; c++) {
      let count = 0;
      for (let r = 0; r < BOARD_ROWS; r++) if (this.grid[r][c]) count++;
      tallest = Math.max(tallest, count);
    }
    return tallest;
  }
}
