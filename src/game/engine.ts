import { ALL_SQUARES, COORD_TO_ID, PLAYERS, SQUARE_MAP, sectorColor, sectorIndex } from './geometry';
import type {
  EnPassantState,
  GameModeId,
  GameState,
  Move,
  MoveRecord,
  Piece,
  PieceType,
  PlayerColor,
  PlayerStatus,
  SquareId,
} from './types';

export const CENTER_ROSETTE_SQUARES = new Set<SquareId>(['d4', 'e4', 'e5', 'i5', 'i9', 'd9']);

export type OrthoDir = 0 | 1 | 2 | 3; // 0: +r (forward), 1: -r (backward), 2: -c (left), 3: +c (right)
export type DiagDir = 0 | 1 | 2 | 3;  // 0: FL (-c,+r), 1: FR (+c,+r), 2: BL (-c,-r), 3: BR (+c,-r)

export const PIECE_VALUES: Record<PieceType, number> = {
  pawn: 100,
  knight: 320,
  bishop: 330,
  rook: 500,
  queen: 900,
  king: 20000,
};

export function orthoStep(sq: SquareId, dir: OrthoDir): { sq: SquareId; dir: OrthoDir } | null {
  const info = SQUARE_MAP[sq];
  if (!info) return null;
  const { s, c, r } = info.coord;

  if (dir === 0) {
    if (r < 3) {
      return { sq: COORD_TO_ID[s][c][r + 1], dir: 0 };
    }
    // Crossing seam from r === 3
    const nextS = (c <= 3 ? (s + 2) % 3 : (s + 1) % 3) as 0 | 1 | 2;
    return { sq: COORD_TO_ID[nextS][7 - c][3], dir: 1 };
  }

  if (dir === 1) {
    if (r > 0) {
      return { sq: COORD_TO_ID[s][c][r - 1], dir: 1 };
    }
    return null;
  }

  if (dir === 2) {
    if (c > 0) {
      return { sq: COORD_TO_ID[s][c - 1][r], dir: 2 };
    }
    return null;
  }

  // dir === 3
  if (c < 7) {
    return { sq: COORD_TO_ID[s][c + 1][r], dir: 3 };
  }
  return null;
}

export function diagSteps(sq: SquareId, dir: DiagDir): { sq: SquareId; dir: DiagDir }[] {
  const info = SQUARE_MAP[sq];
  if (!info) return [];
  const { s, c, r } = info.coord;

  if (dir === 2 || dir === 3) {
    const dc = dir === 2 ? -1 : 1;
    const nc = c + dc;
    const nr = r - 1;
    if (nc >= 0 && nc <= 7 && nr >= 0 && nr <= 3) {
      return [{ sq: COORD_TO_ID[s][nc][nr], dir }];
    }
    return [];
  }

  if (dir === 0) {
    // FL: dc = -1, dr = +1
    if (r < 3) {
      if (c > 0) {
        return [{ sq: COORD_TO_ID[s][c - 1][r + 1], dir: 0 }];
      }
      return [];
    }
    // r === 3
    if (c === 0) return [];
    const sL = ((s + 2) % 3) as 0 | 1 | 2;
    const sR = ((s + 1) % 3) as 0 | 1 | 2;
    if (c === 4) {
      // Center rosette O (Light squares)
      return [
        { sq: COORD_TO_ID[sL][4][3], dir: 3 },
        { sq: COORD_TO_ID[sR][4][3], dir: 3 },
      ];
    }
    const targetS = c < 4 ? sL : sR;
    const nc = 8 - c;
    return [{ sq: COORD_TO_ID[targetS][nc][3], dir: 3 }];
  }

  // dir === 1 (FR: dc = +1, dr = +1)
  if (r < 3) {
    if (c < 7) {
      return [{ sq: COORD_TO_ID[s][c + 1][r + 1], dir: 1 }];
    }
    return [];
  }
  // r === 3
  if (c === 7) return [];
  const sL = ((s + 2) % 3) as 0 | 1 | 2;
  const sR = ((s + 1) % 3) as 0 | 1 | 2;
  if (c === 3) {
    // Center rosette O (Dark squares)
    return [
      { sq: COORD_TO_ID[sL][3][3], dir: 2 },
      { sq: COORD_TO_ID[sR][3][3], dir: 2 },
    ];
  }
  const targetS = c < 3 ? sL : sR;
  const nc = 6 - c;
  return [{ sq: COORD_TO_ID[targetS][nc][3], dir: 2 }];
}

function perpDirs(dir: OrthoDir): [OrthoDir, OrthoDir] {
  if (dir === 0 || dir === 1) return [2, 3];
  return [0, 1];
}

// Precompute Knight jump table for speed and guaranteed symmetry
const KNIGHT_TABLE: Record<SquareId, SquareId[]> = {};

for (const info of ALL_SQUARES) {
  const targets = new Set<SquareId>();
  const dirs: OrthoDir[] = [0, 1, 2, 3];

  for (const d1 of dirs) {
    const s1 = orthoStep(info.id, d1);
    if (!s1) continue;

    // 1 step in d1, then 2 steps perpendicular
    for (const d2 of perpDirs(s1.dir)) {
      const p1 = orthoStep(s1.sq, d2);
      if (!p1) continue;
      const p2 = orthoStep(p1.sq, p1.dir);
      if (p2) targets.add(p2.sq);
    }

    // 2 steps in d1, then 1 step perpendicular
    const s2 = orthoStep(s1.sq, s1.dir);
    if (!s2) continue;
    for (const d2 of perpDirs(s2.dir)) {
      const p1 = orthoStep(s2.sq, d2);
      if (p1) targets.add(p1.sq);
    }
  }

  targets.delete(info.id);
  KNIGHT_TABLE[info.id] = Array.from(targets);
}

export function getKnightTargets(sq: SquareId): readonly SquareId[] {
  return KNIGHT_TABLE[sq] ?? [];
}

export function getKingStepTargets(sq: SquareId): SquareId[] {
  const targets = new Set<SquareId>();
  for (const d of [0, 1, 2, 3] as OrthoDir[]) {
    const step = orthoStep(sq, d);
    if (step) targets.add(step.sq);
  }
  for (const d of [0, 1, 2, 3] as DiagDir[]) {
    for (const step of diagSteps(sq, d)) {
      targets.add(step.sq);
    }
  }
  return Array.from(targets);
}

export function generateTri960BackRank(rng: () => number = Math.random): PieceType[] {
  const rank: (PieceType | null)[] = Array(8).fill(null);
  // 1. Place bishops on opposite colors (odd index 1,3,5,7 and even index 0,2,4,6)
  const evens = [0, 2, 4, 6];
  const odds = [1, 3, 5, 7];
  rank[evens[Math.floor(rng() * 4)]] = 'bishop';
  rank[odds[Math.floor(rng() * 4)]] = 'bishop';

  // 2. Place Queen on one of remaining 6 empty squares
  const emptyAfterBishops = rank
    .map((v, i) => (v === null ? i : -1))
    .filter((i) => i !== -1);
  rank[emptyAfterBishops[Math.floor(rng() * emptyAfterBishops.length)]] = 'queen';

  // 3. Place 2 Knights on remaining 5 empty squares
  for (let k = 0; k < 2; k++) {
    const empty = rank.map((v, i) => (v === null ? i : -1)).filter((i) => i !== -1);
    rank[empty[Math.floor(rng() * empty.length)]] = 'knight';
  }

  // 4. Remaining 3 empty squares MUST be Rook - King - Rook (guarantees King between Rooks!)
  const lastThree = rank.map((v, i) => (v === null ? i : -1)).filter((i) => i !== -1);
  rank[lastThree[0]] = 'rook';
  rank[lastThree[1]] = 'king';
  rank[lastThree[2]] = 'rook';

  return rank as PieceType[];
}

export function createInitialBoard(
  gameMode: GameModeId = 'standard',
  rng: () => number = Math.random
): Record<SquareId, Piece | null> {
  const board: Record<SquareId, Piece | null> = {};
  for (const sq of ALL_SQUARES) {
    board[sq.id] = null;
  }

  const backRank: PieceType[] =
    gameMode === 'tri960'
      ? generateTri960BackRank(rng)
      : ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];

  for (let s = 0 as 0 | 1 | 2; s < 3; s = (s + 1) as 0 | 1 | 2) {
    const owner = sectorColor(s);
    for (let c = 0; c < 8; c++) {
      const backSq = COORD_TO_ID[s][c][0];
      board[backSq] = {
        id: `${owner}-${backRank[c]}-${c}`,
        type: backRank[c],
        owner,
        hasMoved: false,
      };
      const pawnSq = COORD_TO_ID[s][c][1];
      board[pawnSq] = {
        id: `${owner}-pawn-${c}`,
        type: 'pawn',
        owner,
        hasMoved: false,
      };
    }
  }

  return board;
}

export function createInitialGameState(
  gameMode: GameModeId = 'standard',
  rng: () => number = Math.random
): GameState {
  return {
    gameMode,
    board: createInitialBoard(gameMode, rng),
    turn: 'white',
    activePlayers: { white: true, red: true, black: true },
    playerStatus: { white: 'active', red: 'active', black: 'active' },
    inCheck: { white: false, red: false, black: false },
    enPassant: null,
    history: [],
    capturedBy: { white: [], red: [], black: [] },
    halfMoveClock: 0,
    winner: null,
    endReason: null,
    lastMove: null,
  };
}

export function cloneBoard(board: Record<SquareId, Piece | null>): Record<SquareId, Piece | null> {
  const next: Record<SquareId, Piece | null> = {};
  for (const key in board) {
    const p = board[key];
    next[key] = p ? { ...p } : null;
  }
  return next;
}

export function nextActivePlayer(
  current: PlayerColor,
  activePlayers: Record<PlayerColor, boolean>
): PlayerColor {
  const idx = PLAYERS.indexOf(current);
  for (let offset = 1; offset <= 3; offset++) {
    const candidate = PLAYERS[(idx + offset) % 3];
    if (activePlayers[candidate]) return candidate;
  }
  return current;
}

export function findKingSquare(
  board: Record<SquareId, Piece | null>,
  owner: PlayerColor
): SquareId | null {
  for (const sq of ALL_SQUARES) {
    const p = board[sq.id];
    if (p && p.owner === owner && p.type === 'king') {
      return sq.id;
    }
  }
  return null;
}

/**
 * Determines whether square `targetSq` is attacked by `attacker`.
 */
export function isSquareAttackedBy(
  board: Record<SquareId, Piece | null>,
  targetSq: SquareId,
  attacker: PlayerColor
): boolean {
  // 1. Knight attacks (symmetric table!)
  for (const fromSq of getKnightTargets(targetSq)) {
    const p = board[fromSq];
    if (p && p.owner === attacker && p.type === 'knight') return true;
  }

  // 2. King attacks (symmetric 1-step)
  for (const fromSq of getKingStepTargets(targetSq)) {
    const p = board[fromSq];
    if (p && p.owner === attacker && p.type === 'king') return true;
  }

  // 3. Orthogonal rays (Rook / Queen)
  for (const dir of [0, 1, 2, 3] as OrthoDir[]) {
    let curSq = targetSq;
    let curDir = dir;
    for (let step = 0; step < 12; step++) {
      const next = orthoStep(curSq, curDir);
      if (!next) break;
      const p = board[next.sq];
      if (p) {
        if (p.owner === attacker && (p.type === 'rook' || p.type === 'queen')) {
          return true;
        }
        break;
      }
      curSq = next.sq;
      curDir = next.dir;
    }
  }

  // 4. Diagonal rays (Bishop / Queen) using BFS queue for center rosette branches
  const queue: { sq: SquareId; dir: DiagDir; steps: number }[] = [
    { sq: targetSq, dir: 0, steps: 0 },
    { sq: targetSq, dir: 1, steps: 0 },
    { sq: targetSq, dir: 2, steps: 0 },
    { sq: targetSq, dir: 3, steps: 0 },
  ];
  const visited = new Set<string>();
  while (queue.length > 0) {
    const item = queue.shift()!;
    if (item.steps >= 10) continue;
    const nexts = diagSteps(item.sq, item.dir);
    for (const next of nexts) {
      const key = `${next.sq}:${next.dir}`;
      if (visited.has(key)) continue;
      visited.add(key);
      const p = board[next.sq];
      if (p) {
        if (p.owner === attacker && (p.type === 'bishop' || p.type === 'queen')) {
          return true;
        }
        // Blocked by piece
      } else {
        queue.push({ sq: next.sq, dir: next.dir, steps: item.steps + 1 });
      }
    }
  }

  // 5. Pawn attacks: check any square `fromSq` that is 1 diagonal step away
  // where a pawn owned by `attacker` could capture onto `targetSq`.
  // Since pawn capture directions in `fromSq` depend on whether `fromSq.s === attacker`:
  const attackerSector = sectorIndex(attacker);
  for (const fromSq of getKingStepTargets(targetSq)) {
    const p = board[fromSq];
    if (!p || p.owner !== attacker || p.type !== 'pawn') continue;
    const fromCoord = SQUARE_MAP[fromSq].coord;
    const capDirs: DiagDir[] = fromCoord.s === attackerSector ? [0, 1] : [2, 3];
    for (const d of capDirs) {
      for (const step of diagSteps(fromSq, d)) {
        if (step.sq === targetSq) return true;
      }
    }
  }

  return false;
}

export function isKingInCheck(
  board: Record<SquareId, Piece | null>,
  kingOwner: PlayerColor,
  activePlayers: Record<PlayerColor, boolean>
): boolean {
  const kingSq = findKingSquare(board, kingOwner);
  if (!kingSq) return false;
  for (const opp of PLAYERS) {
    if (opp !== kingOwner && activePlayers[opp]) {
      if (isSquareAttackedBy(board, kingSq, opp)) return true;
    }
  }
  return false;
}

function generatePseudoMovesFrom(
  state: GameState,
  fromSq: SquareId
): Move[] {
  const piece = state.board[fromSq];
  if (!piece) return [];
  const owner = piece.owner;
  const moves: Move[] = [];
  const coord = SQUARE_MAP[fromSq].coord;
  const ownerSector = sectorIndex(owner);

  const addMove = (
    toSq: SquareId,
    extra?: Partial<Move>
  ) => {
    const targetPiece = state.board[toSq];
    if (targetPiece && targetPiece.owner === owner) return;
    moves.push({
      from: fromSq,
      to: toSq,
      piece: piece.type,
      owner,
      captured: targetPiece ?? undefined,
      ...extra,
    });
  };

  if (piece.type === 'pawn') {
    const forwardDir: OrthoDir = coord.s === ownerSector ? 0 : 1;
    const capDirs: [DiagDir, DiagDir] = coord.s === ownerSector ? [0, 1] : [2, 3];
    const isPromotionRank = (sqId: SquareId) => {
      const c2 = SQUARE_MAP[sqId].coord;
      return c2.s !== ownerSector && c2.r === 0;
    };

    const pushPawnStep = (toSq: SquareId, extra?: Partial<Move>) => {
      if (isPromotionRank(toSq)) {
        const promos: Exclude<PieceType, 'king' | 'pawn'>[] = ['queen', 'rook', 'bishop', 'knight'];
        for (const promo of promos) {
          moves.push({
            from: fromSq,
            to: toSq,
            piece: 'pawn',
            owner,
            captured: state.board[toSq] ?? undefined,
            promotion: promo,
            ...extra,
          });
        }
      } else {
        moves.push({
          from: fromSq,
          to: toSq,
          piece: 'pawn',
          owner,
          captured: state.board[toSq] ?? undefined,
          ...extra,
        });
      }
    };

    // 1-step forward
    const step1 = orthoStep(fromSq, forwardDir);
    if (step1 && !state.board[step1.sq]) {
      pushPawnStep(step1.sq);

      // 2-step forward from starting rank
      if (coord.s === ownerSector && coord.r === 1) {
        const step2 = orthoStep(step1.sq, step1.dir);
        if (step2 && !state.board[step2.sq]) {
          pushPawnStep(step2.sq, { isDoublePawnPush: true });
        }
      }
    }

    // Diagonal captures + En Passant
    const seenCap = new Set<SquareId>();
    for (const d of capDirs) {
      for (const cap of diagSteps(fromSq, d)) {
        if (seenCap.has(cap.sq)) continue;
        seenCap.add(cap.sq);
        const target = state.board[cap.sq];
        if (target && target.owner !== owner) {
          pushPawnStep(cap.sq);
        } else if (
          !target &&
          state.enPassant &&
          state.enPassant.targetSq === cap.sq &&
          state.enPassant.pawnOwner !== owner
        ) {
          const victim = state.board[state.enPassant.victimSq];
          if (victim && victim.owner !== owner) {
            moves.push({
              from: fromSq,
              to: cap.sq,
              piece: 'pawn',
              owner,
              captured: victim,
              enPassantCaptureSq: state.enPassant.victimSq,
            });
          }
        }
      }
    }
    return moves;
  }

  if (piece.type === 'knight') {
    for (const toSq of getKnightTargets(fromSq)) {
      addMove(toSq);
    }
    return moves;
  }

  if (piece.type === 'king') {
    for (const toSq of getKingStepTargets(fromSq)) {
      addMove(toSq);
    }

    // Castling (works for both Standard c=4 and Tri960 unmoved King + unmoved Rooks on r=0)
    if (!piece.hasMoved && coord.s === ownerSector && coord.r === 0) {
      const inCheckNow = isKingInCheck(state.board, owner, state.activePlayers);
      if (!inCheckNow) {
        const isSafe = (sqId: SquareId) => {
          for (const opp of PLAYERS) {
            if (opp !== owner && state.activePlayers[opp] && isSquareAttackedBy(state.board, sqId, opp)) {
              return false;
            }
          }
          return true;
        };

        const checkCastleSide = (
          side: 'kingside' | 'queenside',
          targetKingC: number,
          targetRookC: number
        ) => {
          let rookC = -1;
          if (side === 'kingside') {
            for (let c = coord.c + 1; c < 8; c++) {
              const p = state.board[COORD_TO_ID[ownerSector][c][0]];
              if (p && p.owner === owner && p.type === 'rook' && !p.hasMoved) {
                rookC = c;
                break;
              }
            }
          } else {
            for (let c = coord.c - 1; c >= 0; c--) {
              const p = state.board[COORD_TO_ID[ownerSector][c][0]];
              if (p && p.owner === owner && p.type === 'rook' && !p.hasMoved) {
                rookC = c;
                break;
              }
            }
          }
          if (rookC === -1) return;
          const rookSq = COORD_TO_ID[ownerSector][rookC][0];

          const minC = Math.min(coord.c, rookC, targetKingC, targetRookC);
          const maxC = Math.max(coord.c, rookC, targetKingC, targetRookC);
          for (let c = minC; c <= maxC; c++) {
            if (c === coord.c || c === rookC) continue;
            if (state.board[COORD_TO_ID[ownerSector][c][0]]) return;
          }

          const stepDir = targetKingC >= coord.c ? 1 : -1;
          for (let c = coord.c; c !== targetKingC + stepDir; c += stepDir) {
            if (!isSafe(COORD_TO_ID[ownerSector][c][0])) return;
          }

          moves.push({
            from: fromSq,
            to: COORD_TO_ID[ownerSector][targetKingC][0],
            piece: 'king',
            owner,
            castling: side,
            castlingRookFrom: rookSq,
          });
        };

        checkCastleSide('kingside', 6, 5);
        checkCastleSide('queenside', 2, 3);
      }
    }
    return moves;
  }

  if (piece.type === 'rook' || piece.type === 'queen') {
    for (const dir of [0, 1, 2, 3] as OrthoDir[]) {
      let curSq = fromSq;
      let curDir = dir;
      for (let step = 0; step < 12; step++) {
        const next = orthoStep(curSq, curDir);
        if (!next) break;
        const occupant = state.board[next.sq];
        if (occupant) {
          if (occupant.owner !== owner) {
            addMove(next.sq);
          }
          break;
        }
        addMove(next.sq);
        curSq = next.sq;
        curDir = next.dir;
      }
    }
  }

  if (piece.type === 'bishop' || piece.type === 'queen') {
    const queue: { sq: SquareId; dir: DiagDir; steps: number }[] = [
      { sq: fromSq, dir: 0, steps: 0 },
      { sq: fromSq, dir: 1, steps: 0 },
      { sq: fromSq, dir: 2, steps: 0 },
      { sq: fromSq, dir: 3, steps: 0 },
    ];
    const visited = new Set<string>();
    const addedTargets = new Set<SquareId>();

    while (queue.length > 0) {
      const item = queue.shift()!;
      if (item.steps >= 10) continue;
      for (const next of diagSteps(item.sq, item.dir)) {
        const key = `${next.sq}:${next.dir}`;
        if (visited.has(key)) continue;
        visited.add(key);

        const occupant = state.board[next.sq];
        if (occupant) {
          if (occupant.owner !== owner && !addedTargets.has(next.sq)) {
            addedTargets.add(next.sq);
            addMove(next.sq);
          }
        } else {
          if (!addedTargets.has(next.sq)) {
            addedTargets.add(next.sq);
            addMove(next.sq);
          }
          queue.push({ sq: next.sq, dir: next.dir, steps: item.steps + 1 });
        }
      }
    }
  }

  return moves;
}

export function executeMoveOnBoard(
  board: Record<SquareId, Piece | null>,
  move: Move
): Record<SquareId, Piece | null> {
  const next = cloneBoard(board);
  const movingPiece = next[move.from];
  if (!movingPiece) return next;

  next[move.from] = null;

  if (move.enPassantCaptureSq) {
    next[move.enPassantCaptureSq] = null;
  }

  if (move.castling) {
    const s = sectorIndex(move.owner);
    const rookFrom =
      move.castlingRookFrom ??
      COORD_TO_ID[s][move.castling === 'kingside' ? 7 : 0][0];
    const rookTo = COORD_TO_ID[s][move.castling === 'kingside' ? 5 : 3][0];
    const rook = next[rookFrom];
    if (rook) {
      next[rookFrom] = null;
      next[rookTo] = { ...rook, hasMoved: true };
    }
    next[move.to] = {
      ...movingPiece,
      type: move.promotion ?? movingPiece.type,
      hasMoved: true,
    };
    return next;
  }

  next[move.to] = {
    ...movingPiece,
    type: move.promotion ?? movingPiece.type,
    hasMoved: true,
  };

  return next;
}

export function getLegalMovesForSquare(state: GameState, fromSq: SquareId): Move[] {
  const piece = state.board[fromSq];
  if (!piece || piece.owner !== state.turn || state.winner !== null) return [];
  const pseudo = generatePseudoMovesFrom(state, fromSq);
  return pseudo.filter((move) => {
    const nextBoard = executeMoveOnBoard(state.board, move);
    return !isKingInCheck(nextBoard, state.turn, state.activePlayers);
  });
}

export function getAllLegalMoves(state: GameState, player: PlayerColor = state.turn): Move[] {
  if (!state.activePlayers[player] || state.winner !== null) return [];
  const all: Move[] = [];
  for (const sq of ALL_SQUARES) {
    const p = state.board[sq.id];
    if (p && p.owner === player) {
      const pseudo = generatePseudoMovesFrom(state, sq.id);
      for (const m of pseudo) {
        const nextBoard = executeMoveOnBoard(state.board, m);
        if (!isKingInCheck(nextBoard, player, state.activePlayers)) {
          all.push(m);
        }
      }
    }
  }
  return all;
}

function removePlayerPieces(
  board: Record<SquareId, Piece | null>,
  player: PlayerColor
): Record<SquareId, Piece | null> {
  const next = cloneBoard(board);
  for (const key in next) {
    if (next[key]?.owner === player) {
      next[key] = null;
    }
  }
  return next;
}

function hasInsufficientMaterial(
  board: Record<SquareId, Piece | null>,
  activePlayers: Record<PlayerColor, boolean>
): boolean {
  const counts: Record<PlayerColor, { minors: number; majorsOrPawns: number }> = {
    white: { minors: 0, majorsOrPawns: 0 },
    red: { minors: 0, majorsOrPawns: 0 },
    black: { minors: 0, majorsOrPawns: 0 },
  };
  let activeCount = 0;
  for (const p of PLAYERS) {
    if (activePlayers[p]) activeCount++;
  }
  for (const sq of ALL_SQUARES) {
    const pc = board[sq.id];
    if (!pc || !activePlayers[pc.owner]) continue;
    if (pc.type === 'king') continue;
    if (pc.type === 'bishop' || pc.type === 'knight') {
      counts[pc.owner].minors++;
    } else {
      counts[pc.owner].majorsOrPawns++;
    }
  }
  // If any active player has a pawn, rook, or queen, sufficient material exists
  let totalMinors = 0;
  for (const p of PLAYERS) {
    if (!activePlayers[p]) continue;
    if (counts[p].majorsOrPawns > 0) return false;
    totalMinors += counts[p].minors;
  }
  if (activeCount === 2 && totalMinors <= 1) return true;
  if (activeCount === 3 && totalMinors === 0) return true;
  return false;
}

function formatMoveNotation(
  move: Move,
  isCheck: boolean,
  isCheckmate: boolean
): string {
  if (move.castling === 'kingside') {
    return `O-O${isCheckmate ? '#' : isCheck ? '+' : ''}`;
  }
  if (move.castling === 'queenside') {
    return `O-O-O${isCheckmate ? '#' : isCheck ? '+' : ''}`;
  }

  const pieceLetter: Record<PieceType, string> = {
    king: 'K',
    queen: 'Q',
    rook: 'R',
    bishop: 'B',
    knight: 'N',
    pawn: '',
  };

  let str = pieceLetter[move.piece];
  if (move.piece === 'pawn' && move.captured) {
    str += move.from[0];
  } else if (move.piece !== 'pawn') {
    str += move.from;
  }

  if (move.captured) {
    str += 'x';
  }
  if (move.piece === 'pawn' && !move.captured) {
    str += move.to;
  } else if (move.piece === 'pawn' && move.captured) {
    str += move.to;
  } else {
    str += move.to;
  }

  if (move.promotion) {
    str += `=${pieceLetter[move.promotion]}`;
  }
  if (isCheckmate) str += '#';
  else if (isCheck) str += '+';
  return str;
}

export function applyMove(state: GameState, move: Move): GameState {
  if (state.winner !== null) return state;

  let nextBoard = executeMoveOnBoard(state.board, move);
  const nextActive = { ...state.activePlayers };
  const nextStatus: Record<PlayerColor, PlayerStatus> = { ...state.playerStatus };

  // Update captured pieces
  const nextCapturedBy: Record<PlayerColor, Piece[]> = {
    white: [...state.capturedBy.white],
    red: [...state.capturedBy.red],
    black: [...state.capturedBy.black],
  };
  if (move.captured) {
    nextCapturedBy[move.owner].push(move.captured);
  }

  // En passant state for next turn(s)
  let nextEp: EnPassantState | null = null;
  if (move.isDoublePawnPush) {
    const ownerSector = sectorIndex(move.owner);
    const skipped = orthoStep(move.from, 0);
    if (skipped && SQUARE_MAP[move.from].coord.s === ownerSector) {
      nextEp = {
        targetSq: skipped.sq,
        victimSq: move.to,
        pawnOwner: move.owner,
      };
    }
  } else if (state.enPassant) {
    // Keep active until next turn returns to pawnOwner or gets captured
    const candidateTurn = nextActivePlayer(state.turn, nextActive);
    if (state.enPassant.pawnOwner !== candidateTurn) {
      nextEp = state.enPassant;
    }
  }

  const nextHalfMoveClock =
    move.piece === 'pawn' || move.captured ? 0 : state.halfMoveClock + 1;

  // Determine next player and check if they are checkmated or stalemated
  let nextTurn = nextActivePlayer(state.turn, nextActive);
  let eliminatedPlayer: PlayerColor | undefined;
  let anyCheck = false;
  let anyCheckmate = false;
  let winner: PlayerColor | 'draw' | null = null;
  let endReason: string | null = null;

  // Recompute checks for all active opponents after the move
  const tempStateForLegal: GameState = {
    ...state,
    board: nextBoard,
    turn: nextTurn,
    activePlayers: nextActive,
    enPassant: nextEp,
  };

  // Check if nextTurn (or the player after if nextTurn gets eliminated) has legal moves
  const nextPlayerInCheck = isKingInCheck(nextBoard, nextTurn, nextActive);
  const nextPlayerMoves = getAllLegalMoves(tempStateForLegal, nextTurn);

  // Also see if any opponent was put in check by this move
  for (const opp of PLAYERS) {
    if (opp !== move.owner && nextActive[opp]) {
      if (isKingInCheck(nextBoard, opp, nextActive)) {
        anyCheck = true;
      }
    }
  }

  // King of the Center (Rosette Hill) win check
  if (
    state.gameMode === 'king_of_hill' &&
    move.piece === 'king' &&
    CENTER_ROSETTE_SQUARES.has(move.to)
  ) {
    winner = move.owner;
    endReason = 'King reached the Center Rosette';
  }

  if (!winner && nextPlayerMoves.length === 0) {
    const activeCount = PLAYERS.filter((p) => nextActive[p]).length;
    if (nextPlayerInCheck) {
      // Checkmate!
      anyCheckmate = true;
      eliminatedPlayer = nextTurn;
      nextActive[nextTurn] = false;
      nextStatus[nextTurn] = 'checkmated';
      nextBoard = removePlayerPieces(nextBoard, nextTurn);

      const remaining = PLAYERS.filter((p) => nextActive[p]);
      if (state.gameMode === 'first_mate') {
        winner = move.owner;
        endReason = 'First Checkmate';
      } else if (remaining.length === 1) {
        winner = remaining[0];
        endReason = 'Checkmate';
      } else {
        nextTurn = nextActivePlayer(nextTurn, nextActive);
      }
    } else {
      // Stalemate
      if (activeCount === 2) {
        winner = 'draw';
        endReason = 'Stalemate';
      } else {
        eliminatedPlayer = nextTurn;
        nextActive[nextTurn] = false;
        nextStatus[nextTurn] = 'stalemated';
        nextBoard = removePlayerPieces(nextBoard, nextTurn);
        nextTurn = nextActivePlayer(nextTurn, nextActive);
      }
    }
  }

  // Recompute check badges on the final board
  const finalInCheck: Record<PlayerColor, boolean> = {
    white: nextActive.white && isKingInCheck(nextBoard, 'white', nextActive),
    red: nextActive.red && isKingInCheck(nextBoard, 'red', nextActive),
    black: nextActive.black && isKingInCheck(nextBoard, 'black', nextActive),
  };

  if (!winner) {
    if (hasInsufficientMaterial(nextBoard, nextActive)) {
      winner = 'draw';
      endReason = 'Insufficient material';
    } else if (nextHalfMoveClock >= 150) {
      winner = 'draw';
      endReason = '50-round draw rule';
    }
  }

  const ply = state.history.length + 1;
  const turnNumber = Math.floor((ply - 1) / 3) + 1;
  const notation = formatMoveNotation(move, anyCheck, anyCheckmate);

  const record: MoveRecord = {
    ply,
    turnNumber,
    owner: move.owner,
    from: move.from,
    to: move.to,
    piece: move.piece,
    notation,
    captured: move.captured,
    promotion: move.promotion,
    castling: move.castling,
    isCheck: anyCheck,
    isCheckmate: anyCheckmate,
    eliminatedPlayer,
  };

  return {
    gameMode: state.gameMode,
    board: nextBoard,
    turn: nextTurn,
    activePlayers: nextActive,
    playerStatus: nextStatus,
    inCheck: finalInCheck,
    enPassant: nextEp,
    history: [...state.history, record],
    capturedBy: nextCapturedBy,
    halfMoveClock: nextHalfMoveClock,
    winner,
    endReason,
    lastMove: { from: move.from, to: move.to, owner: move.owner },
  };
}

export function eliminatePlayer(
  state: GameState,
  player: PlayerColor,
  reason: 'resigned' | 'flagged'
): GameState {
  if (state.winner !== null || !state.activePlayers[player]) return state;

  const nextActive = { ...state.activePlayers, [player]: false };
  const nextStatus = { ...state.playerStatus, [player]: reason };
  const nextBoard = removePlayerPieces(state.board, player);
  const remaining = PLAYERS.filter((p) => nextActive[p]);

  let winner: PlayerColor | 'draw' | null = null;
  let endReason: string | null = null;
  let nextTurn = state.turn;

  if (remaining.length === 1) {
    winner = remaining[0];
    endReason = reason === 'resigned' ? 'Opponent resigned' : 'Time expired';
  } else if (state.turn === player) {
    nextTurn = nextActivePlayer(player, nextActive);
  }

  const finalInCheck: Record<PlayerColor, boolean> = {
    white: nextActive.white && isKingInCheck(nextBoard, 'white', nextActive),
    red: nextActive.red && isKingInCheck(nextBoard, 'red', nextActive),
    black: nextActive.black && isKingInCheck(nextBoard, 'black', nextActive),
  };

  return {
    ...state,
    board: nextBoard,
    turn: nextTurn,
    activePlayers: nextActive,
    playerStatus: nextStatus,
    inCheck: finalInCheck,
    winner,
    endReason,
  };
}

export function getMaterialScore(
  board: Record<SquareId, Piece | null>,
  owner: PlayerColor
): number {
  let score = 0;
  for (const sq of ALL_SQUARES) {
    const p = board[sq.id];
    if (p && p.owner === owner && p.type !== 'king') {
      score += PIECE_VALUES[p.type];
    }
  }
  return score;
}
