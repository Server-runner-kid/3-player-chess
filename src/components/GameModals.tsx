import React from 'react';
import { Home, Play, RotateCcw, Trophy } from 'lucide-react';
import type { GameState, PlayerColor } from '../game/types';
import { PLAYERS } from '../game/geometry';
import { ChessPieceSvg } from './ChessPieces';

export interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onExitToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  onResume,
  onRestart,
  onExitToTitle,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Game Paused"
    >
      <div className="w-full max-w-[360px] bg-[#262421] border border-white/15 rounded-xl p-6 shadow-2xl flex flex-col gap-4">
        <div className="text-center">
          <h2 className="font-display text-2xl font-bold text-[#FAF7F0]">Match Paused</h2>
          <p className="text-xs text-[#A39F98] mt-1">Clocks are paused while this menu is open.</p>
        </div>

        <div className="flex flex-col gap-2.5 mt-1">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 px-4 rounded-lg bg-[#81B64C] hover:bg-[#92C85D] text-[#13190E] font-display font-bold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-[0_3px_0_#4E7827]"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Resume Match</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 px-4 rounded-lg bg-[#33302C] hover:bg-[#403C37] text-[#F1EFEA] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restart Match</span>
          </button>

          <button
            type="button"
            onClick={onExitToTitle}
            className="w-full py-2.5 px-4 rounded-lg bg-[#211F1D] hover:bg-[#2E2B28] text-[#B5B2AB] hover:text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Title Screen</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export interface GameOverModalProps {
  gameState: GameState;
  playerNames: Record<PlayerColor, string>;
  onPlayAgain: () => void;
  onExitToTitle: () => void;
  canRestart: boolean;
}

const COLOR_TITLE: Record<PlayerColor, string> = {
  white: 'White',
  red: 'Red',
  black: 'Black',
};

export const GameOverModal: React.FC<GameOverModalProps> = ({
  gameState,
  playerNames,
  onPlayAgain,
  onExitToTitle,
  canRestart,
}) => {
  const isDraw = gameState.winner === 'draw';
  const winnerColor = gameState.winner && gameState.winner !== 'draw' ? gameState.winner : null;
  const totalCaptures = PLAYERS.reduce((sum, p) => sum + gameState.capturedBy[p].length, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Match Over"
    >
      <div className="w-full max-w-[400px] bg-[#262421] border border-white/15 rounded-xl p-6 shadow-2xl flex flex-col gap-5">
        <div className="flex flex-col items-center text-center gap-2">
          <div className="w-14 h-14 rounded-xl bg-[#302E2B] border border-white/10 flex items-center justify-center">
            {winnerColor ? (
              <ChessPieceSvg type="king" owner={winnerColor} size={40} />
            ) : (
              <Trophy className="w-7 h-7 text-[#E5A93B]" />
            )}
          </div>
          <h2 className="font-display text-2xl font-extrabold text-[#FAF7F0]">
            {isDraw
              ? 'Match Drawn'
              : winnerColor
                ? `${playerNames[winnerColor]} (${COLOR_TITLE[winnerColor]}) Wins`
                : 'Match Complete'}
          </h2>
          <p className="text-sm text-[#B5B2AB]">{gameState.endReason || 'Game concluded'}</p>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-[#211F1D] border border-white/5 rounded-lg p-3 text-center">
            <div className="text-xs text-[#9E9B95]">Moves</div>
            <div className="font-mono-tabular text-lg font-bold text-[#FAF7F0] mt-0.5">
              {gameState.history.length}
            </div>
          </div>
          <div className="bg-[#211F1D] border border-white/5 rounded-lg p-3 text-center">
            <div className="text-xs text-[#9E9B95]">Captures</div>
            <div className="font-mono-tabular text-lg font-bold text-[#FAF7F0] mt-0.5">
              {totalCaptures}
            </div>
          </div>
          <div className="bg-[#211F1D] border border-white/5 rounded-lg p-3 text-center">
            <div className="text-xs text-[#9E9B95]">Outcome</div>
            <div className="text-sm font-bold text-[#81B64C] mt-1 truncate">
              {isDraw ? 'Draw' : winnerColor ? COLOR_TITLE[winnerColor] : 'Done'}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          {canRestart && (
            <button
              type="button"
              data-start="true"
              onClick={onPlayAgain}
              className="w-full py-3 px-4 rounded-lg bg-[#81B64C] hover:bg-[#92C85D] text-[#13190E] font-display font-bold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-[0_3px_0_#4E7827]"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Play Again</span>
            </button>
          )}
          <button
            type="button"
            onClick={onExitToTitle}
            className="w-full py-2.5 px-4 rounded-lg bg-[#33302C] hover:bg-[#403C37] text-[#F1EFEA] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Back to Title</span>
          </button>
        </div>
      </div>
    </div>
  );
};
