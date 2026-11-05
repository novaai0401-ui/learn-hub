---
title: Board games - tic-tac-toe, snake and ladder, chess
description: Three game LLD prompts that share one skeleton (Game, Board, Player, Move, rules) - an O(1) win check for tic-tac-toe, a deterministic snake-and-ladder with an injected dice, and chess pieces as move strategies with command-based undo.
minutes: 24
objectives:
  - Separate game flow, board state, rules and players so each varies independently
  - Detect an N x N tic-tac-toe win in O(1) per move, and simulate snake and ladder with injected dice
  - Model chess pieces with polymorphic move generation, validation and undo via commands
---

## Explain it like I'm 10

Board games are favourite design questions because they share a shape: a game, a board, players, moves and rules. This lesson covers tic-tac-toe, snake and ladder, and chess.

**Picture it:** a games cupboard where every box has a board, pieces, players taking turns and a rulebook. Learning that pattern once lets you design any of them. For chess, each piece type knows its own way of moving, like each character in a game having its own special move.

**Tiny example:** tic-tac-toe win check in one step: keep a counter for each row, column and both diagonals. X adds 1, O subtracts 1. If any counter reaches 3 or minus 3, someone won, with no need to scan the board. For snake and ladder, pass the dice in so a test can use "always roll 6".

**Words to know:**
- **Game / Board / Player / Move**: the shared core classes.
- **O(1) win check**: deciding a win in constant time per move.
- **Injected dice**: a dice object passed in, so tests can fix its rolls.
- **Move strategy**: each chess piece type computes its own legal moves.
- **Command-based undo**: each move is an object that can be reversed.
- **Legal move**: a move the rules allow.

## The shared skeleton

All board-game prompts have the same shape. Get it on the whiteboard first, then specialise:

```text
Game (turn loop, status: in_progress | won | draw)  ──uses──▶  RuleSet / MoveValidator
  ├─ Board (state only: cells, positions)
  ├─ Player[] (human | bot: «PlayerStrategy» chooseMove(board))
  └─ Move history: Command[]  (undo, replay, PGN export)
«Dice» roll() -> number     «Clock» (for timed games)     Observer: onMove, onGameOver
```

Responsibilities interviewers check: the **Board** does not know whose turn it is; the **Game**
owns turn order and status; **rules** are separate from the board so a variant (Connect Four,
misère tic-tac-toe, chess960) changes rules, not storage; **players** are strategies, so a bot and a
human share one interface; randomness (dice, shuffles) is **injected** so games are testable.

## Tic-tac-toe (N x N)

**Requirements**: N x N board, two players alternate, a move on an occupied cell or after the game
ends is rejected, a player wins with N in a row, column or diagonal, a full board without a winner is
a draw.

The naive win check scans the whole board after each move: O(N²). The interview answer is **O(1)
per move**: keep a counter per row, per column and for the two diagonals; player X adds +1, O adds
-1; a counter reaching `+N` or `-N` means a win.

```typescript run
type Mark = "X" | "O";
type Status = "in_progress" | "draw" | `${Mark} wins`;
class TicTacToe {
  private cells: (Mark | null)[][];
  private rows: number[]; private cols: number[]; private diag = 0; private anti = 0;
  private moves = 0;
  status: Status = "in_progress";
  turn: Mark = "X";
  constructor(private n = 3) {
    this.cells = Array.from({ length: n }, () => Array(n).fill(null));
    this.rows = Array(n).fill(0); this.cols = Array(n).fill(0);
  }
  play(r: number, c: number): string {
    if (this.status !== "in_progress") return `rejected: game over (${this.status})`;
    if (r < 0 || c < 0 || r >= this.n || c >= this.n || this.cells[r][c]) return `rejected: ${r},${c}`;
    const mark = this.turn, d = mark === "X" ? 1 : -1;
    this.cells[r][c] = mark; this.moves++;
    this.rows[r] += d; this.cols[c] += d;
    if (r === c) this.diag += d;
    if (r + c === this.n - 1) this.anti += d;
    if ([this.rows[r], this.cols[c], this.diag, this.anti].some((v) => Math.abs(v) === this.n)) this.status = `${mark} wins`;
    else if (this.moves === this.n * this.n) this.status = "draw";
    this.turn = mark === "X" ? "O" : "X";
    return `${mark}@${r},${c} -> ${this.status}`;
  }
  render() { return this.cells.map((row) => row.map((x) => x ?? ".").join("")).join("/"); }
}
const g = new TicTacToe();
for (const [r, c] of [[0, 0], [1, 1], [0, 1], [1, 1], [2, 2], [0, 2], [1, 0], [2, 0]]) console.log(g.play(r, c));
console.log(g.render(), "|", g.play(2, 1));
```

Extensions: a bot as a `PlayerStrategy` (win if possible, else block, else centre, else corner; or
minimax with alpha-beta for 3 x 3); K-in-a-row on an N x M board (the counter trick no longer works,
so check the four directions from the last move: O(K)); undo (store moves, reverse the counters);
networked play (the server owns `Game`; clients send moves; validate on the server).

## Snake and ladder

**Requirements**: a board of 100 cells; snakes (head to tail, down) and ladders (bottom to top, up)
configured per game; 2+ players start at 0 and take turns rolling one die; landing on a snake head or
ladder bottom moves you; you must land exactly on 100 (a roll that would pass 100 is wasted); the
first to reach 100 wins. Variants to ask about: rolling a 6 grants another turn, three 6s forfeit the
turn, multiple dice.

**Entities**: `Board(size, jumps: Map<from, to>)` (snakes and ladders are both just **jumps**, which
removes two near-identical classes), `Player(name, position)`, `Dice` interface, `Game` with a turn
queue and a `RuleSet` for the variants.

**Design points**: validate the board at construction (no jump starts at 100, no jump starts where
another ends, no cycles); inject the dice so tests replay a fixed sequence; the turn queue is a
simple circular index, and "extra turn on 6" is a rule that decides whether to advance it.

```typescript run
interface Dice { roll(): number }
const scripted = (rolls: number[]): Dice => { let i = 0; return { roll: () => rolls[i++ % rolls.length] }; };
class Board {
  constructor(readonly size: number, readonly jumps: Map<number, number>) {
    for (const [from, to] of jumps) {
      if (from === size || from <= 0 || to <= 0 || to > size) throw new Error(`invalid jump ${from}->${to}`);
      if (jumps.has(to)) throw new Error(`chained jump at ${to}`);
    }
  }
  landOn(pos: number) { return this.jumps.get(pos) ?? pos; }
}
interface RuleSet { extraTurn(roll: number): boolean }
const classic: RuleSet = { extraTurn: (roll) => roll === 6 };
class SnakeAndLadder {
  private pos: number[]; private turn = 0;
  winner?: string;
  log: string[] = [];
  constructor(private board: Board, private players: string[], private dice: Dice, private rules: RuleSet) { this.pos = players.map(() => 0); }
  step() {
    if (this.winner) return;
    const p = this.turn, roll = this.dice.roll();
    const target = this.pos[p] + roll;
    let note = "";
    if (target <= this.board.size) {
      const landed = this.board.landOn(target);
      if (landed !== target) note = landed > target ? ` ladder->${landed}` : ` snake->${landed}`;
      this.pos[p] = landed;
    } else note = " overshoot";
    this.log.push(`${this.players[p]} rolls ${roll}: ${note && note !== " overshoot" ? target : this.pos[p]}${note}`);
    if (this.pos[p] === this.board.size) { this.winner = this.players[p]; return; }
    if (!this.rules.extraTurn(roll)) this.turn = (this.turn + 1) % this.players.length;
  }
}
const board = new Board(20, new Map([[3, 11], [6, 17], [14, 4], [19, 7]]));
const game = new SnakeAndLadder(board, ["ada", "bo"], scripted([3, 6, 2, 3, 5, 6, 1, 4, 2]), classic);
for (let i = 0; i < 30 && !game.winner; i++) game.step();
console.log(game.log.join("\n"));
console.log("winner:", game.winner);
try { new Board(20, new Map([[20, 5]])); } catch (e) { console.log((e as Error).message); }
```

Extensions: multiple dice (a `Dice` that sums two), power-ups or special cells (a `Cell` interface
with `onLand(player)`: strategy per cell type), a UI (observer on `PlayerMoved`), many concurrent
games on a server (each `Game` is independent state; a game id routes moves to it).

## Chess (the deep one)

**Requirements**: two players, standard rules; validate legal moves; detect check, checkmate and
stalemate; special moves (castling, en passant, promotion); undo; record moves; optionally a clock.
In 45 minutes, agree to implement piece movement, captures, turn order and check detection, and
**design** (not fully code) castling, en passant, promotion and the draw rules.

**Entities**:

```text
Game(board, players, turn, status, history: MoveCommand[], clock?)
Board(8x8 squares -> Piece | null)              Position(file, rank) value object
«Piece»(color) with subclasses King, Queen, Rook, Bishop, Knight, Pawn
  candidateMoves(board, from) -> Position[]     (piece-specific geometry)
MoveValidator: candidate moves -> legal moves (drops moves that leave your king in check)
MoveCommand(from, to, captured?, promotion?) execute() / undo()
```

**Patterns, and why**:

- **Polymorphism / strategy per piece**: each piece generates its own candidate moves. Sliding pieces
  (rook, bishop, queen) share one "slide along directions" helper, so queen = rook directions +
  bishop directions. This is the place to show you avoid a giant `switch (piece.type)`.
- **Separation of geometry and legality**: pieces know how they move; the validator knows the
  global rule "you may not leave your king in check", implemented by making the move on the board,
  asking whether any enemy piece attacks the king, and undoing it.
- **Command** for moves: `execute`/`undo` give undo, take-back, replay and move notation.
- **State** for game status, **observer** for UI and clocks, **factory** for the initial position or
  FEN parsing.

```typescript run
type Color = "w" | "b";
type Pos = [number, number];                                    // [file 0-7, rank 0-7]
const inside = ([f, r]: Pos) => f >= 0 && f < 8 && r >= 0 && r < 8;
const name = ([f, r]: Pos) => "abcdefgh"[f] + (r + 1);
abstract class Piece {
  constructor(readonly color: Color) {}
  abstract readonly symbol: string;
  abstract candidates(b: Board, from: Pos): Pos[];
  protected slide(b: Board, from: Pos, dirs: Pos[]): Pos[] {
    const out: Pos[] = [];
    for (const [df, dr] of dirs) {
      for (let p: Pos = [from[0] + df, from[1] + dr]; inside(p); p = [p[0] + df, p[1] + dr]) {
        const occ = b.at(p);
        if (occ && occ.color === this.color) break;
        out.push(p);
        if (occ) break;                                          // capture, then stop
      }
    }
    return out;
  }
  protected steps(b: Board, from: Pos, deltas: Pos[]): Pos[] {
    return deltas.map(([df, dr]): Pos => [from[0] + df, from[1] + dr]).filter((p) => inside(p) && b.at(p)?.color !== this.color);
  }
}
const ORTHO: Pos[] = [[1, 0], [-1, 0], [0, 1], [0, -1]], DIAG: Pos[] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
class Rook extends Piece { symbol = "R"; candidates(b: Board, f: Pos) { return this.slide(b, f, ORTHO); } }
class Bishop extends Piece { symbol = "B"; candidates(b: Board, f: Pos) { return this.slide(b, f, DIAG); } }
class Queen extends Piece { symbol = "Q"; candidates(b: Board, f: Pos) { return this.slide(b, f, [...ORTHO, ...DIAG]); } }
class King extends Piece { symbol = "K"; candidates(b: Board, f: Pos) { return this.steps(b, f, [...ORTHO, ...DIAG]); } }
class Knight extends Piece { symbol = "N"; candidates(b: Board, f: Pos) { return this.steps(b, f, [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]); } }
class Pawn extends Piece {
  symbol = "P";
  candidates(b: Board, [f, r]: Pos): Pos[] {
    const dir = this.color === "w" ? 1 : -1, start = this.color === "w" ? 1 : 6, out: Pos[] = [];
    if (inside([f, r + dir]) && !b.at([f, r + dir])) {
      out.push([f, r + dir]);
      if (r === start && !b.at([f, r + 2 * dir])) out.push([f, r + 2 * dir]);
    }
    for (const df of [-1, 1]) { const p: Pos = [f + df, r + dir]; if (inside(p) && b.at(p) && b.at(p)!.color !== this.color) out.push(p); }
    return out;
  }
}
class Board {
  private grid = new Map<string, Piece>();
  at(p: Pos) { return this.grid.get(name(p)); }
  put(p: Pos, piece: Piece | undefined) { if (piece) this.grid.set(name(p), piece); else this.grid.delete(name(p)); }
  pieces(color: Color) { return [...this.grid].filter(([, pc]) => pc.color === color).map(([sq, pc]): [Pos, Piece] => [["abcdefgh".indexOf(sq[0]), Number(sq[1]) - 1], pc]); }
  kingOf(color: Color) { return this.pieces(color).find(([, pc]) => pc instanceof King)![0]; }
  attacked(target: Pos, by: Color) { return this.pieces(by).some(([from, pc]) => pc.candidates(this, from).some((p) => name(p) === name(target))); }
}
class MoveCommand {                                              // command: execute + undo
  private captured?: Piece;
  constructor(private b: Board, readonly from: Pos, readonly to: Pos) {}
  execute() { this.captured = this.b.at(this.to); this.b.put(this.to, this.b.at(this.from)); this.b.put(this.from, undefined); }
  undo() { this.b.put(this.from, this.b.at(this.to)); this.b.put(this.to, this.captured); }
}
class Game {
  turn: Color = "w";
  history: MoveCommand[] = [];
  constructor(readonly board: Board) {}
  legalMoves(color: Color): MoveCommand[] {
    return this.board.pieces(color).flatMap(([from, pc]) => pc.candidates(this.board, from).map((to) => new MoveCommand(this.board, from, to)))
      .filter((m) => { m.execute(); const safe = !this.board.attacked(this.board.kingOf(color), color === "w" ? "b" : "w"); m.undo(); return safe; });
  }
  move(from: string, to: string): string {
    const m = this.legalMoves(this.turn).find((x) => name(x.from) === from && name(x.to) === to);
    if (!m) return `illegal ${from}-${to}`;
    m.execute(); this.history.push(m);
    this.turn = this.turn === "w" ? "b" : "w";
    const inCheck = this.board.attacked(this.board.kingOf(this.turn), this.turn === "w" ? "b" : "w");
    const replies = this.legalMoves(this.turn).length;
    return `${from}-${to}${replies === 0 ? (inCheck ? " checkmate" : " stalemate") : inCheck ? " check" : ""}`;
  }
  undo() { this.history.pop()?.undo(); this.turn = this.turn === "w" ? "b" : "w"; }
}
const sq = (s: string): Pos => ["abcdefgh".indexOf(s[0]), Number(s[1]) - 1];
const b = new Board();
for (const [s, pc] of [["e1", new King("w")], ["d1", new Queen("w")], ["a1", new Rook("w")], ["e8", new King("b")], ["e7", new Pawn("b")], ["d8", new Rook("b")], ["f8", new Bishop("b")]] as [string, Piece][]) b.put(sq(s), pc);
const game = new Game(b);
console.log(game.move("d1", "h5"), "|", game.move("e8", "f7"), "|", game.move("e8", "d7"), "|", game.move("a1", "a7"));
console.log(game.move("d7", "c7"), "|", game.move("d7", "c6"));     // c7 is attacked by the rook: illegal
game.undo();                                                          // take back Kc6
console.log("after undo, d7 holds", b.at(sq("d7"))?.symbol ?? "nothing", "| turn", game.turn, "| black legal moves", game.legalMoves("b").length);
// A back-rank mate: the white king is boxed in by its own pawns
const b2 = new Board();
for (const [s, pc] of [["g1", new King("w")], ["f2", new Pawn("w")], ["g2", new Pawn("w")], ["h2", new Pawn("w")], ["e8", new King("b")], ["a7", new Rook("b")]] as [string, Piece][]) b2.put(sq(s), pc);
const g2 = new Game(b2); g2.turn = "b";
console.log(g2.move("a7", "a1"));
```

Design-only parts (say them): **castling** needs `hasMoved` on king and rook, empty squares between,
and the king not passing through an attacked square; **en passant** needs the previous move (the
history already has it); **promotion** is a field on `MoveCommand` and a factory for the new piece;
draws need a position-repetition count (hash positions, for example Zobrist hashing), the 50-move
rule counter and insufficient-material detection. Performance at scale (engines) uses bitboards, but
an LLD answer should not go there.

## Exercise: O(1) tic-tac-toe win detection

Implement `Winner` for an N x N board with the counter technique: `record(r, c, player)` returns
`"X"` or `"O"` if that move wins, else `null`. Do not store or scan the board.

```typescript exercise id=ttt-counters
class Winner {
  constructor(private n: number) {}
  record(r: number, c: number, p: "X" | "O"): "X" | "O" | null {
    return null; // TODO: rows, cols, diag and anti-diagonal counters
  }
}
const w3 = new Winner(3);
console.log([[0, 0, "X"], [0, 1, "O"], [1, 1, "X"], [0, 2, "O"], [2, 2, "X"]].map(([r, c, p]) => w3.record(r as number, c as number, p as "X")).join(","));
const w4 = new Winner(4);
const anti: [number, number, "X" | "O"][] = [[0, 3, "O"], [0, 0, "X"], [1, 2, "O"], [1, 1, "X"], [2, 1, "O"], [3, 3, "X"], [3, 0, "O"]];
console.log(anti.map(([r, c, p]) => w4.record(r, c, p)).join(","));
const w2 = new Winner(3);
console.log([[1, 0, "X"], [1, 1, "X"], [0, 2, "O"], [1, 2, "X"]].map(([r, c, p]) => w2.record(r as number, c as number, p as "X")).join(","));
```

```text expect id=ttt-counters
,,,,X
,,,,,,O
,,,X
```

```typescript solution id=ttt-counters
class Winner {
  private rows: number[]; private cols: number[]; private diag = 0; private anti = 0;
  constructor(private n: number) { this.rows = Array(n).fill(0); this.cols = Array(n).fill(0); }
  record(r: number, c: number, p: "X" | "O"): "X" | "O" | null {
    const d = p === "X" ? 1 : -1;
    this.rows[r] += d; this.cols[c] += d;
    if (r === c) this.diag += d;
    if (r + c === this.n - 1) this.anti += d;
    return [this.rows[r], this.cols[c], this.diag, this.anti].some((v) => Math.abs(v) === this.n) ? p : null;
  }
}
const w3 = new Winner(3);
console.log([[0, 0, "X"], [0, 1, "O"], [1, 1, "X"], [0, 2, "O"], [2, 2, "X"]].map(([r, c, p]) => w3.record(r as number, c as number, p as "X")).join(","));
const w4 = new Winner(4);
const anti: [number, number, "X" | "O"][] = [[0, 3, "O"], [0, 0, "X"], [1, 2, "O"], [1, 1, "X"], [2, 1, "O"], [3, 3, "X"], [3, 0, "O"]];
console.log(anti.map(([r, c, p]) => w4.record(r, c, p)).join(","));
const w2 = new Winner(3);
console.log([[1, 0, "X"], [1, 1, "X"], [0, 2, "O"], [1, 2, "X"]].map(([r, c, p]) => w2.record(r as number, c as number, p as "X")).join(","));
```

## Exercise: snake and ladder with the "three sixes" rule

Implement `play(jumps, players, rolls, size)` for a board of `size` cells. Rules: exact landing on
`size` wins; a roll that overshoots wastes the move; a 6 grants another turn; but a **third
consecutive 6** in the same turn sends the player back to where they started that turn and passes
the turn. Return the winner and the final positions (`name=pos`). If the scripted rolls run out,
the winner is `"none"`.

```typescript exercise id=snake-ladder
function play(jumps: Record<number, number>, players: string[], rolls: number[], size: number): string {
  return "TODO";
}
console.log(play({ 2: 9, 3: 1 }, ["ada", "bo"], [2, 3, 3], 12));
console.log(play({}, ["ada", "bo"], [6, 6, 6, 1, 5, 6, 1, 1], 20));
console.log(play({ 4: 10 }, ["ada"], [3, 1, 5, 2], 12));
```

```text expect id=snake-ladder
winner=ada ada=12 bo=1
winner=none ada=6 bo=8
winner=ada ada=12
```

```typescript solution id=snake-ladder
function play(jumps: Record<number, number>, players: string[], rolls: number[], size: number): string {
  const pos = players.map(() => 0);
  let turn = 0, sixes = 0, turnStart = 0, i = 0, winner = "none";
  while (i < rolls.length) {
    const roll = rolls[i++];
    if (sixes === 0) turnStart = pos[turn];
    if (roll === 6) sixes++;
    if (sixes === 3) { pos[turn] = turnStart; sixes = 0; turn = (turn + 1) % players.length; continue; }
    const target = pos[turn] + roll;
    if (target <= size) pos[turn] = jumps[target] ?? target;
    if (pos[turn] === size) { winner = players[turn]; break; }
    if (roll !== 6) { sixes = 0; turn = (turn + 1) % players.length; }
  }
  return `winner=${winner} ` + players.map((p, k) => `${p}=${pos[k]}`).join(" ");
}
console.log(play({ 2: 9, 3: 1 }, ["ada", "bo"], [2, 3, 3], 12));
console.log(play({}, ["ada", "bo"], [6, 6, 6, 1, 5, 6, 1, 1], 20));
console.log(play({ 4: 10 }, ["ada"], [3, 1, 5, 2], 12));
```

## Exercise: a knight's legal moves

Using a minimal board (a `Set` of occupied squares per colour), implement `knightMoves(from, own)`
returning the destination squares in algebraic notation, sorted, excluding off-board squares and
squares occupied by your own pieces (captures are allowed).

```typescript exercise id=knight-moves
function knightMoves(from: string, own: Set<string>): string[] {
  return []; // TODO
}
console.log(knightMoves("g1", new Set(["e2"])).join(" "));
console.log(knightMoves("a1", new Set()).join(" "));
console.log(knightMoves("d4", new Set(["c6", "e6", "b5"])).join(" "));
```

```text expect id=knight-moves
f3 h3
b3 c2
b3 c2 e2 f3 f5
```

```typescript solution id=knight-moves
function knightMoves(from: string, own: Set<string>): string[] {
  const f = "abcdefgh".indexOf(from[0]), r = Number(from[1]) - 1;
  const deltas = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  return deltas
    .map(([df, dr]) => [f + df, r + dr])
    .filter(([x, y]) => x >= 0 && x < 8 && y >= 0 && y < 8)
    .map(([x, y]) => "abcdefgh"[x] + (y + 1))
    .filter((sq) => !own.has(sq))
    .sort();
}
console.log(knightMoves("g1", new Set(["e2"])).join(" "));
console.log(knightMoves("a1", new Set()).join(" "));
console.log(knightMoves("d4", new Set(["c6", "e6", "b5"])).join(" "));
```

## Interview check

**Q: What are the core classes for any board game LLD, and who owns what?**
> `Game` owns the turn loop, status and history; `Board` owns only the state of squares or
> positions; a rules component validates moves and detects the end; `Player` is a strategy so humans
> and bots are interchangeable; dice and clocks are injected. That split lets variants change rules
> without touching storage, and makes games replayable in tests.

**Q: How do you check a tic-tac-toe win in O(1)?**
> Keep a counter per row, per column and for both diagonals; one player adds +1 and the other -1.
> After a move, only the counters for that row, column and possibly the diagonals change; if any
> reaches ±N the mover has won. A draw is detected by counting moves. For K-in-a-row on a larger
> board, check the four directions from the last move instead.

**Q: How do you model snakes and ladders?**
> Both as one `jumps` map from a start cell to an end cell, since they differ only in direction.
> Validate the map (no jump from the last cell, no chained jumps, targets on the board), inject a
> `Dice` so tests replay fixed rolls, and keep variant rules (extra turn on 6, exact landing) in a
> rules object.

**Q: How do you avoid a giant switch over piece types in chess?**
> Each piece class generates its own candidate moves; sliding pieces share a helper over direction
> vectors, so the queen is the rook's plus the bishop's directions. A separate validator filters out
> moves that leave the king in check by applying each move, testing whether the king is attacked, and
> undoing it. Special moves are handled by extra state (has-moved flags, last move) and flags on the
> move command.

**Q: How do you implement undo in chess, and what must the move object remember?**
> Moves are commands with `execute` and `undo`. The command must store everything needed to reverse
> it: the captured piece, a promotion, castling rook movement, the en-passant square and the previous
> castling rights and half-move clock. The game keeps a stack of commands; undo pops and reverses, and
> the same history produces the move list.
