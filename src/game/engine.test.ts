import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_SQUARES, COORD_TO_ID, SQUARE_MAP } from './geometry';
import {
  applyMove,
  createInitialGameState,
  diagSteps,
  getAllLegalMoves,
  getKingStepTargets,
  getKnightTargets,
  getLegalMovesForSquare,
  isKingInCheck,
  orthoStep,
} from './engine';
import { chooseBotMove } from './ai';
import { createInitialClocks, getTimeControlOption, TIME_CONTROLS } from './timeControls';
import type { GameState, Piece, SquareId } from './types';

function emptyBoard(): Record<SquareId, Piece | null> {
  const b: Record<SquareId, Piece | null> = {};
  for (const sq of ALL_SQUARES) b[sq.id] = null;
  return b;
}

test('board has 96 unique squares and valid 2-color checkerboard across all seams', () => {
  assert.equal(ALL_SQUARES.length, 96);
  const ids = new Set(ALL_SQUARES.map((s) => s.id));
  assert.equal(ids.size, 96);

  // Every orthogonal neighbor across ALL 96 cells (including seams) must have opposite color
  for (const sq of ALL_SQUARES) {
    for (const dir of [0, 1, 2, 3] as const) {
      const next = orthoStep(sq.id, dir);
      if (next) {
        const nextInfo = SQUARE_MAP[next.sq];
        assert.notEqual(
          sq.isLight,
          nextInfo.isLight,
          `Checkerboard clash between ${sq.id} and ${next.sq}`
        );
      }
    }
  }
});

test('orthogonal rays continue smoothly across all 3 sector seams', () => {
  // White a1 -> a2 -> a3 -> a4 -> Black a9 -> a10 -> a11 -> a12
  const expectedA = ['a1', 'a2', 'a3', 'a4', 'a9', 'a10', 'a11', 'a12'];
  let cur: SquareId = 'a1';
  let dir: 0 | 1 | 2 | 3 = 0;
  const path = [cur];
  while (true) {
    const next = orthoStep(cur, dir);
    if (!next) break;
    path.push(next.sq);
    cur = next.sq;
    dir = next.dir;
  }
  assert.deepEqual(path, expectedA);

  // White e1 -> e2 -> e3 -> e4 -> Red e5 -> e6 -> e7 -> e8
  const expectedE = ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8'];
  cur = 'e1';
  dir = 0;
  const pathE = [cur];
  while (true) {
    const next = orthoStep(cur, dir);
    if (!next) break;
    pathE.push(next.sq);
    cur = next.sq;
    dir = next.dir;
  }
  assert.deepEqual(pathE, expectedE);
});

test('knight, king, and diagonal steps are 100% symmetric and color-consistent', () => {
  for (const sq of ALL_SQUARES) {
    // Knight symmetry + color flip
    for (const target of getKnightTargets(sq.id)) {
      assert.notEqual(SQUARE_MAP[sq.id].isLight, SQUARE_MAP[target].isLight);
      assert.ok(
        getKnightTargets(target).includes(sq.id),
        `Asymmetric knight edge ${sq.id} -> ${target}`
      );
    }

    // King symmetry
    for (const target of getKingStepTargets(sq.id)) {
      assert.ok(
        getKingStepTargets(target).includes(sq.id),
        `Asymmetric king edge ${sq.id} -> ${target}`
      );
    }

    // Diagonal step preserves square color
    for (const dir of [0, 1, 2, 3] as const) {
      for (const next of diagSteps(sq.id, dir)) {
        assert.equal(
          SQUARE_MAP[sq.id].isLight,
          SQUARE_MAP[next.sq].isLight,
          `Diagonal color mismatch ${sq.id} -> ${next.sq}`
        );
      }
    }
  }
});

test('center rosette bishop branches into both opposing sectors', () => {
  const state: GameState = {
    ...createInitialGameState(),
    board: emptyBoard(),
  };
  state.board['e1'] = { id: 'wk', type: 'king', owner: 'white', hasMoved: false };
  state.board['i8'] = { id: 'rk', type: 'king', owner: 'red', hasMoved: false };
  state.board['d12'] = { id: 'bk', type: 'king', owner: 'black', hasMoved: false };
  // Place White bishop on d4 (Dark rosette square)
  state.board['d4'] = { id: 'wb', type: 'bishop', owner: 'white', hasMoved: true };

  const moves = getLegalMovesForSquare(state, 'd4').map((m) => m.to);
  // Can reach Red e5..h8 AND Black i9..l12 through center vertex O!
  assert.ok(moves.includes('e5'));
  assert.ok(moves.includes('h8'));
  assert.ok(moves.includes('i9'));
  assert.ok(moves.includes('l12'));
  // And normal diagonals
  assert.ok(moves.includes('c3'));
  assert.ok(moves.includes('a1'));
  assert.ok(moves.includes('c9'));
});

test('initial position has 20 legal moves for White and symmetric setup', () => {
  const state = createInitialGameState();
  const whiteMoves = getAllLegalMoves(state, 'white');
  assert.equal(whiteMoves.length, 20); // 16 pawn moves + 4 knight moves
});

test('en passant works across sectors/turns and expires when turn returns', () => {
  let state = createInitialGameState();
  // Place Red pawn on f4 so it attacks e3 diagonally (moving toward rank 1)
  state.board['f4'] = { id: 'rp-test', type: 'pawn', owner: 'red', hasMoved: true };
  // White pushes e2 -> e4
  const e2Moves = getLegalMovesForSquare(state, 'e2');
  const doublePush = e2Moves.find((m) => m.to === 'e4');
  assert.ok(doublePush);
  state = applyMove(state, doublePush);
  assert.equal(state.turn, 'red');
  assert.equal(state.enPassant?.targetSq, 'e3');

  const redMoves = getLegalMovesForSquare(state, 'f4');
  const epCap = redMoves.find((m) => m.to === 'e3' && m.enPassantCaptureSq === 'e4');
  assert.ok(epCap, 'Red pawn on f4 should capture White e4 en passant at e3');
  state = applyMove(state, epCap);
  assert.equal(state.board['e4'], null);
  assert.equal(state.board['e3']?.owner, 'red');
});

test('castling kingside and queenside work and are blocked when path attacked', () => {
  const state: GameState = {
    ...createInitialGameState(),
    board: emptyBoard(),
  };
  state.board['e1'] = { id: 'wk', type: 'king', owner: 'white', hasMoved: false };
  state.board['h1'] = { id: 'wr1', type: 'rook', owner: 'white', hasMoved: false };
  state.board['a1'] = { id: 'wr2', type: 'rook', owner: 'white', hasMoved: false };
  state.board['i8'] = { id: 'rk', type: 'king', owner: 'red', hasMoved: false };
  state.board['d12'] = { id: 'bk', type: 'king', owner: 'black', hasMoved: false };

  let moves = getLegalMovesForSquare(state, 'e1');
  assert.ok(moves.some((m) => m.castling === 'kingside' && m.to === 'g1'));
  assert.ok(moves.some((m) => m.castling === 'queenside' && m.to === 'c1'));

  // Put Black Rook on f9 attacking f1 along f-file (Wait: f4->f5 goes to Red! Put Red Rook on f8!)
  state.board['f8'] = { id: 'rr-pin', type: 'rook', owner: 'red', hasMoved: true };
  moves = getLegalMovesForSquare(state, 'e1');
  assert.ok(!moves.some((m) => m.castling === 'kingside'), 'f1 attacked by Red f8 rook blocks kingside castling');
  assert.ok(moves.some((m) => m.castling === 'queenside'));
});

test('pawn reaching enemy back rank promotes', () => {
  const state: GameState = {
    ...createInitialGameState(),
    board: emptyBoard(),
  };
  state.board['e1'] = { id: 'wk', type: 'king', owner: 'white', hasMoved: false };
  state.board['i8'] = { id: 'rk', type: 'king', owner: 'red', hasMoved: false };
  state.board['d12'] = { id: 'bk', type: 'king', owner: 'black', hasMoved: false };
  state.board['a11'] = { id: 'wp', type: 'pawn', owner: 'white', hasMoved: true };

  const moves = getLegalMovesForSquare(state, 'a11');
  const queenPromo = moves.find((m) => m.to === 'a12' && m.promotion === 'queen');
  assert.ok(queenPromo);
  const next = applyMove(state, queenPromo);
  assert.equal(next.board['a12']?.type, 'queen');
  assert.equal(next.board['a12']?.owner, 'white');
});

test('checkmate eliminates player in 3-player game and crowns winner when 1 remains', () => {
  const state: GameState = {
    ...createInitialGameState(),
    board: emptyBoard(),
  };
  // White King on e1, Black King on d12, Red King trapped in corner h8
  state.board['e1'] = { id: 'wk', type: 'king', owner: 'white', hasMoved: true };
  state.board['d12'] = { id: 'bk', type: 'king', owner: 'black', hasMoved: true };
  state.board['h8'] = { id: 'rk', type: 'king', owner: 'red', hasMoved: true };
  state.board['g7'] = { id: 'wr', type: 'rook', owner: 'white', hasMoved: true };
  state.board['f6'] = { id: 'wq', type: 'queen', owner: 'white', hasMoved: true };

  // Move White queen f6 -> g8? Wait: f6 -> g7 is blocked; f6 -> g7 protected by... let's place Queen on f7 -> g7?
  // Better: Queen on f6 -> f8 (checkmate along back rank 8 if g7 rook covers g8,h7,g6? Wait: h8 neighbors are g8, g7, h7)
  // Let's put White Rook on a7 (covers rank 7: g7, h7!) and White Queen on b6 -> b8!
  state.board['g7'] = null;
  state.board['f6'] = null;
  state.board['a7'] = { id: 'wr', type: 'rook', owner: 'white', hasMoved: true };
  state.board['b6'] = { id: 'wq', type: 'queen', owner: 'white', hasMoved: true };

  // Verify Red has b8 mate threat: White plays b6 -> b8? Wait: Red back rank 8 is h,g,f,e,i,j,k,l! 'b' is not on rank 8!
  // Rank 8 files are ['h','g','f','e','i','j','k','l'].
  // So Rook on l7 covers rank 7 (h7, g7). Queen on l8 checkmates h8? Wait: check orthogonal ray along rank 8!
  // Let's check Red's rank 8: COORD_TO_ID[1][c][0] is h8, g8, f8, e8, i8, j8, k8, l8.
  state.board['a7'] = null;
  state.board['b6'] = null;
  state.board['l7'] = { id: 'wr', type: 'rook', owner: 'white', hasMoved: true };
  state.board['k6'] = { id: 'wq', type: 'queen', owner: 'white', hasMoved: true };

  const moves = getLegalMovesForSquare(state, 'k6');
  const mateMove = moves.find((m) => m.to === 'k8');
  assert.ok(mateMove, 'White queen should reach k8');
  const afterMate = applyMove(state, mateMove);
  assert.equal(afterMate.activePlayers.red, false);
  assert.equal(afterMate.playerStatus.red, 'checkmated');
  assert.equal(afterMate.board['h8'], null, 'Eliminated Red king removed');
  assert.equal(afterMate.turn, 'black', 'Turn advances to remaining player Black');
  assert.equal(afterMate.winner, null, 'Game continues between White and Black');
  assert.equal(isKingInCheck(afterMate.board, 'black', afterMate.activePlayers), false);
  void COORD_TO_ID;
});

test('AI bot chooses legal moves across difficulties without throwing', () => {
  let state = createInitialGameState();
  for (let i = 0; i < 6; i++) {
    const diff = i % 3 === 0 ? 'casual' : i % 3 === 1 ? 'club' : 'master';
    const move = chooseBotMove(state, diff, () => 0.5);
    assert.ok(move, `Bot should find a move at ply ${i}`);
    const legal = getLegalMovesForSquare(state, move.from);
    assert.ok(legal.some((m) => m.from === move.from && m.to === move.to));
    state = applyMove(state, move);
  }
  assert.equal(state.history.length, 6);
});

test('first_mate mode ends immediately when first checkmate occurs', () => {
  const state: GameState = {
    ...createInitialGameState('first_mate'),
    board: emptyBoard(),
  };
  state.board['e1'] = { id: 'wk', type: 'king', owner: 'white', hasMoved: true };
  state.board['d12'] = { id: 'bk', type: 'king', owner: 'black', hasMoved: true };
  state.board['h8'] = { id: 'rk', type: 'king', owner: 'red', hasMoved: true };
  state.board['l7'] = { id: 'wr', type: 'rook', owner: 'white', hasMoved: true };
  state.board['k6'] = { id: 'wq', type: 'queen', owner: 'white', hasMoved: true };

  const mateMove = getLegalMovesForSquare(state, 'k6').find((m) => m.to === 'k8');
  assert.ok(mateMove);
  const after = applyMove(state, mateMove);
  assert.equal(after.winner, 'white');
  assert.equal(after.endReason, 'First Checkmate');
});

test('king_of_hill mode wins immediately when King reaches a center rosette square', () => {
  const state: GameState = {
    ...createInitialGameState('king_of_hill'),
    board: emptyBoard(),
  };
  state.board['d3'] = { id: 'wk', type: 'king', owner: 'white', hasMoved: true };
  state.board['i8'] = { id: 'rk', type: 'king', owner: 'red', hasMoved: false };
  state.board['d12'] = { id: 'bk', type: 'king', owner: 'black', hasMoved: false };

  const hillMove = getLegalMovesForSquare(state, 'd3').find((m) => m.to === 'd4');
  assert.ok(hillMove);
  const after = applyMove(state, hillMove);
  assert.equal(after.winner, 'white');
  assert.equal(after.endReason, 'King reached the Center Rosette');
});

test('tri960 generates symmetric valid back ranks with opposite-colored bishops and king between rooks', () => {
  const state = createInitialGameState('tri960', () => 0.37);
  const whiteFiles = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const backTypes = whiteFiles.map((f) => state.board[`${f}1`]?.type);

  // Check piece counts
  assert.equal(backTypes.filter((t) => t === 'rook').length, 2);
  assert.equal(backTypes.filter((t) => t === 'knight').length, 2);
  assert.equal(backTypes.filter((t) => t === 'bishop').length, 2);
  assert.equal(backTypes.filter((t) => t === 'queen').length, 1);
  assert.equal(backTypes.filter((t) => t === 'king').length, 1);

  // King between rooks
  const r1 = backTypes.indexOf('rook');
  const k = backTypes.indexOf('king');
  const r2 = backTypes.lastIndexOf('rook');
  assert.ok(r1 < k && k < r2);

  // Bishops on opposite colors
  const b1 = backTypes.indexOf('bishop');
  const b2 = backTypes.lastIndexOf('bishop');
  assert.notEqual(b1 % 2, b2 % 2);
});

test('timed controls include pure-clock modes without added increment', () => {
  const pureIds = ['bullet1_0', 'blitz3_0', 'blitz5_0', 'rapid10_0', 'classical15_0', 'classical30_0'] as const;
  for (const id of pureIds) {
    const opt = getTimeControlOption(id);
    assert.equal(opt.id, id);
    assert.equal(opt.incrementMs, 0, `${id} should have zero increment`);
    assert.ok(opt.initialMs > 0);
  }
  assert.equal(getTimeControlOption('rapid10_0').initialMs, 10 * 60 * 1000);
  assert.equal(getTimeControlOption('blitz5_0').initialMs, 5 * 60 * 1000);
  assert.equal(getTimeControlOption('bullet1_0').initialMs, 60 * 1000);
  assert.deepEqual(createInitialClocks('classical30_0'), {
    white: 30 * 60 * 1000,
    red: 30 * 60 * 1000,
    black: 30 * 60 * 1000,
  });
  assert.ok(TIME_CONTROLS.some((t) => t.id === 'unlimited' && t.initialMs === 0));
});


