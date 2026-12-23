import {
  PIECE_VALUES,
  applyMove,
  executeMoveOnBoard,
  getAllLegalMoves,
  isKingInCheck,
  isSquareAttackedBy,
} from './engine';
import { ALL_SQUARES, PLAYERS, SQUARE_MAP, sectorIndex } from './geometry';
import type { BotDifficulty, GameState, Move, PlayerColor } from './types';

function evaluatePosition(state: GameState, perspective: PlayerColor): number {
  if (state.winner === perspective) return 100000;
  if (state.winner === 'draw') return 0;
  if (state.winner !== null) return -100000;
  if (!state.activePlayers[perspective]) return -90000;

  const scores: Record<PlayerColor, number> = { white: 0, red: 0, black: 0 };

  for (const sq of ALL_SQUARES) {
    const piece = state.board[sq.id];
    if (!piece || !state.activePlayers[piece.owner]) continue;

    let val = PIECE_VALUES[piece.type];
    const { s, c, r } = sq.coord;
    const ownerSector = sectorIndex(piece.owner);

    // Center & rosette control bonuses
    if (r === 3 && (c === 3 || c === 4)) {
      val += piece.type === 'king' ? -25 : 42;
    } else if (r === 3) {
      val += piece.type === 'king' ? -15 : 22;
    } else if (r === 2 && c >= 2 && c <= 5) {
      val += piece.type === 'king' ? -10 : 14;
    }

    // Pawn advancement bonus
    if (piece.type === 'pawn') {
      if (s === ownerSector) {
        val += r * 10;
      } else {
        // Already crossed into enemy sector! Very dangerous
        val += 45 + (3 - r) * 28;
      }
    }

    // Development off back rank for knights & bishops
    if ((piece.type === 'knight' || piece.type === 'bishop') && s === ownerSector && r === 0) {
      val -= 14;
    }

    // King safety vs King of the Center mode
    if (piece.type === 'king') {
      if (state.gameMode === 'king_of_hill') {
        val += s === ownerSector ? r * 32 : (3 - r) * 35;
      } else if (s === ownerSector && r === 0) {
        val += 20;
      }
    }

    scores[piece.owner] += val;
  }

  // Check penalties / pressure
  for (const p of PLAYERS) {
    if (!state.activePlayers[p]) continue;
    if (state.inCheck[p]) {
      scores[p] -= 45;
    }
  }

  const myScore = scores[perspective];
  const oppScores = PLAYERS.filter((p) => p !== perspective && state.activePlayers[p]).map(
    (p) => scores[p]
  );

  if (oppScores.length === 0) return 100000;
  const maxOpp = Math.max(...oppScores);
  const avgOpp = oppScores.reduce((a, b) => a + b, 0) / oppScores.length;

  // Paranoid + balanced 3-player utility: stay ahead of strongest opponent while preserving relative lead
  return myScore - (maxOpp * 0.65 + avgOpp * 0.35);
}

function scoreMoveQuick(state: GameState, move: Move, bot: PlayerColor): number {
  let score = 0;
  if (move.captured) {
    // MVV-LVA
    score += PIECE_VALUES[move.captured.type] * 10 - PIECE_VALUES[move.piece];
  }
  if (move.promotion) {
    score += PIECE_VALUES[move.promotion] * 8;
  }
  if (move.castling) {
    score += 180;
  }

  const toCoord = SQUARE_MAP[move.to].coord;
  if (toCoord.r === 3 && (toCoord.c === 3 || toCoord.c === 4)) {
    score += 35;
  }

  const nextBoard = executeMoveOnBoard(state.board, move);
  for (const opp of PLAYERS) {
    if (opp !== bot && state.activePlayers[opp]) {
      if (isKingInCheck(nextBoard, opp, state.activePlayers)) {
        score += 75;
      }
      // Penalty if moving piece lands on an attacked square
      if (isSquareAttackedBy(nextBoard, move.to, opp)) {
        score -= PIECE_VALUES[move.piece] * 0.65;
      }
    }
  }
  return score;
}

export function chooseBotMove(
  state: GameState,
  difficulty: BotDifficulty = 'club',
  rng: () => number = Math.random
): Move | null {
  const bot = state.turn;
  const legalMoves = getAllLegalMoves(state, bot);
  if (legalMoves.length === 0) return null;

  // Prefer Queen promotion automatically over minor promotions unless tactical
  const filteredMoves = legalMoves.filter(
    (m) => !m.promotion || m.promotion === 'queen' || m.promotion === 'knight'
  );
  const candidates = filteredMoves.length > 0 ? filteredMoves : legalMoves;

  if (difficulty === 'casual') {
    // Casual: picks among top 40% moves with noticeable noise, but still takes free pieces
    const scored = candidates
      .map((m) => ({
        move: m,
        score: scoreMoveQuick(state, m, bot) + (rng() - 0.5) * 180,
      }))
      .sort((a, b) => b.score - a.score);
    const poolSize = Math.max(1, Math.min(4, Math.ceil(scored.length * 0.3)));
    return scored[Math.floor(rng() * poolSize)].move;
  }

  // Order candidates by quick heuristic
  const ordered = candidates
    .map((m) => ({ move: m, quick: scoreMoveQuick(state, m, bot) }))
    .sort((a, b) => b.quick - a.quick);

  const searchWidth = difficulty === 'master' ? Math.min(28, ordered.length) : Math.min(14, ordered.length);
  const topCandidates = ordered.slice(0, searchWidth);

  let bestScore = -Infinity;
  let bestMoves: Move[] = [];

  for (const { move } of topCandidates) {
    const afterBot = applyMove(state, move);
    if (afterBot.winner === bot) {
      return move; // Immediate win!
    }

    let evalScore: number;

    if (difficulty === 'master') {
      // 2-ply Paranoid lookahead: assume the next active opponent picks their best reply against us
      const nextOpp = afterBot.turn;
      const oppMoves = getAllLegalMoves(afterBot, nextOpp);
      if (oppMoves.length === 0) {
        evalScore = evaluatePosition(afterBot, bot);
      } else {
        // Check top 8 opponent replies
        const oppOrdered = oppMoves
          .map((om) => ({ om, q: scoreMoveQuick(afterBot, om, nextOpp) }))
          .sort((a, b) => b.q - a.q)
          .slice(0, 8);

        let worstForBot = Infinity;
        for (const { om } of oppOrdered) {
          const afterOpp = applyMove(afterBot, om);
          const s = evaluatePosition(afterOpp, bot);
          if (s < worstForBot) worstForBot = s;
        }
        evalScore = worstForBot;
      }
    } else {
      // Club: 1-ply full evaluation + hanging piece check
      evalScore = evaluatePosition(afterBot, bot);
      for (const opp of PLAYERS) {
        if (opp !== bot && afterBot.activePlayers[opp]) {
          if (isSquareAttackedBy(afterBot.board, move.to, opp)) {
            const isProtected = isSquareAttackedBy(afterBot.board, move.to, bot);
            evalScore -= isProtected ? PIECE_VALUES[move.piece] * 0.25 : PIECE_VALUES[move.piece] * 0.85;
          }
        }
      }
    }

    // Tiny jitter to prevent identical deterministic loops
    evalScore += (rng() - 0.5) * 4;

    if (evalScore > bestScore + 0.01) {
      bestScore = evalScore;
      bestMoves = [move];
    } else if (Math.abs(evalScore - bestScore) <= 0.01) {
      bestMoves.push(move);
    }
  }

  return bestMoves[Math.floor(rng() * bestMoves.length)] ?? candidates[0];
}
