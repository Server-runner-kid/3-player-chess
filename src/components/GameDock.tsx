import React, { useEffect, useRef } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Flag,
  Palette,
  Pause,
  RotateCw,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { BoardThemeId, GameModeId, GameState, MoveRecord, PlayerColor } from '../game/types';
import { BOARD_THEMES } from '../game/geometry';
import { ChessPieceSvg } from './ChessPieces';

export interface GameDockProps {
  gameState: GameState;
  playerNames: Record<PlayerColor, string>;
  isBotTurn: boolean;
  timeControlLabel: string;
  themeId: BoardThemeId;
  onCycleTheme: () => void;
  onRotateBoard: () => void;
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
  showAutoRotate: boolean;
  showMoveHints: boolean;
  onToggleMoveHints: () => void;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onUndo: () => void;
  canUndo: boolean;
  onResign: () => void;
  canResign: boolean;
  // Online info
  onlineRoomCode: string | null;
  copiedInvite: boolean;
  onCopyInvite: () => void;
}

const OWNER_DOT: Record<PlayerColor, string> = {
  white: 'text-[#FAF7F0]',
  red: 'text-[#EF6B6B]',
  black: 'text-[#9E9B95]',
};

const COLOR_TITLE: Record<PlayerColor, string> = {
  white: 'White',
  red: 'Red',
  black: 'Black',
};

const MODE_NAMES: Record<GameModeId, string> = {
  standard: 'Standard',
  first_mate: 'First Checkmate',
  king_of_hill: 'Rosette Hill',
  tri960: 'TriChess 960',
};

export const GameDock: React.FC<GameDockProps> = ({
  gameState,
  playerNames,
  isBotTurn,
  timeControlLabel,
  themeId,
  onCycleTheme,
  onRotateBoard,
  autoRotate,
  onToggleAutoRotate,
  showAutoRotate,
  showMoveHints,
  onToggleMoveHints,
  muted,
  onToggleMute,
  onPause,
  onUndo,
  canUndo,
  onResign,
  canResign,
  onlineRoomCode,
  copiedInvite,
  onCopyInvite,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [gameState.history.length]);

  // Group history by turnNumber (White, Red, Black)
  const rows: {
    turnNumber: number;
    white?: MoveRecord;
    red?: MoveRecord;
    black?: MoveRecord;
  }[] = [];

  for (const rec of gameState.history) {
    let row = rows[rows.length - 1];
    if (!row || row.turnNumber !== rec.turnNumber || row[rec.owner]) {
      row = { turnNumber: rec.turnNumber };
      rows.push(row);
    }
    row[rec.owner] = rec;
  }

  const turnColor = gameState.turn;
  const turnInCheck = gameState.inCheck[turnColor];
  const turnEmblemBg =
    turnColor === 'white' ? '#F6F3EC' : turnColor === 'red' ? '#D63838' : '#5C5750';

  return (
    <aside className="bg-[#262421] border border-white/10 rounded-xl flex flex-col overflow-hidden h-full min-h-[300px]">
      {/* Top Utility Bar */}
      <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between gap-2 bg-[#211F1D]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Rotate board"
            title="Rotate board 120°"
            onClick={(e) => {
              e.currentTarget.blur();
              onRotateBoard();
            }}
            className="w-8 h-8 rounded-md bg-[#2E2B28] hover:bg-[#3B3733] text-[#D8D5CE] flex items-center justify-center transition-colors cursor-pointer"
          >
            <RotateCw className="w-4 h-4" />
          </button>

          {showAutoRotate && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleAutoRotate();
              }}
              className={`px-2.5 h-8 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                autoRotate
                  ? 'bg-[#81B64C]/20 text-[#9CD364] border border-[#81B64C]/50'
                  : 'bg-[#2E2B28] text-[#A39F98] hover:text-white'
              }`}
            >
              Auto-Flip
            </button>
          )}

          <button
            type="button"
            aria-label={`Board theme: ${BOARD_THEMES[themeId].name}`}
            title={`Theme: ${BOARD_THEMES[themeId].name}`}
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleTheme();
            }}
            className="w-8 h-8 rounded-md bg-[#2E2B28] hover:bg-[#3B3733] text-[#D8D5CE] flex items-center justify-center transition-colors cursor-pointer"
          >
            <Palette className="w-4 h-4" />
          </button>

          <button
            type="button"
            aria-label={showMoveHints ? 'Hide legal move indicators' : 'Show legal move indicators'}
            title={showMoveHints ? 'Move indicators: On' : 'Move indicators: Off'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMoveHints();
            }}
            className={`w-8 h-8 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
              showMoveHints
                ? 'bg-[#2E2B28] hover:bg-[#3B3733] text-[#9CD364]'
                : 'bg-[#2E2B28] hover:bg-[#3B3733] text-[#7D7972]'
            }`}
          >
            {showMoveHints ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            title="Mute [M]"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-8 h-8 rounded-md bg-[#2E2B28] hover:bg-[#3B3733] text-[#D8D5CE] flex items-center justify-center transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-[#E06C65]" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            aria-label="Pause menu"
            title="Pause [Esc]"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="w-8 h-8 rounded-md bg-[#2E2B28] hover:bg-[#3B3733] text-[#D8D5CE] flex items-center justify-center transition-colors cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Turn System & Mode Status Banner */}
      <div
        data-testid="turn-banner"
        className={`px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between gap-2 ${
          turnInCheck && gameState.winner === null ? 'bg-[#362222]' : 'bg-[#262421]'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-7 h-7 rounded flex items-center justify-center shrink-0"
            style={{ backgroundColor: turnEmblemBg }}
          >
            <ChessPieceSvg type="king" owner={turnColor} size={20} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#FAF7F0] truncate">
              {gameState.winner !== null
                ? gameState.endReason || 'Match Complete'
                : isBotTurn
                  ? `${playerNames[turnColor]} thinking...`
                  : playerNames[turnColor] === COLOR_TITLE[turnColor]
                    ? `${COLOR_TITLE[turnColor]} to Move`
                    : `${playerNames[turnColor]} (${COLOR_TITLE[turnColor]}) to Move`}
            </div>
            <div className="text-[11px] text-[#9E9B95] truncate">
              {MODE_NAMES[gameState.gameMode]} · {timeControlLabel}
              {turnInCheck && gameState.winner === null ? ' · Check!' : ''}
            </div>
          </div>
        </div>
      </div>

      {/* Online Room Bar (when playing over PeerJS) */}
      {onlineRoomCode && (
        <div className="px-3.5 py-2 border-b border-white/10 bg-[#232820] flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#D5E3C8]">
            <span>Room</span>
            <span className="font-mono-tabular font-bold tracking-wider">{onlineRoomCode}</span>
          </div>
          <button
            type="button"
            onClick={onCopyInvite}
            className="flex items-center gap-1 px-2 py-1 rounded bg-[#333B2E] hover:bg-[#3E4838] text-[#E6F2DC] font-medium cursor-pointer"
          >
            {copiedInvite ? (
              <>
                <Check className="w-3 h-3 text-[#81B64C]" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span>Invite</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Move History Table Header */}
      <div className="grid grid-cols-[36px_1fr_1fr_1fr] px-3.5 py-2 text-xs font-semibold text-[#9E9B95] border-b border-white/5 bg-[#24221F]">
        <span>#</span>
        <span>White</span>
        <span>Red</span>
        <span>Black</span>
      </div>

      {/* Move History Scroll Body */}
      <div
        ref={scrollRef}
        data-testid="move-history"
        className="flex-1 overflow-y-auto chess-scroll px-2 py-1.5 min-h-[140px]"
      >
        {rows.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8 text-xs text-[#8C8881]">
            <p className="font-medium text-[#B5B2AB] mb-1">Select a piece to view legal moves</p>
            <p>White moves first, followed counter-clockwise by Red and Black.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-0.5">
            {rows.map((row) => (
              <div
                key={row.turnNumber}
                className="grid grid-cols-[36px_1fr_1fr_1fr] items-center px-1.5 py-1 rounded text-xs font-mono-tabular odd:bg-[#211F1D]/60"
              >
                <span className="text-[#7D7972]">{row.turnNumber}.</span>
                <span className={row.white ? OWNER_DOT.white : 'text-[#55524D]'}>
                  {row.white ? row.white.notation : '—'}
                </span>
                <span className={row.red ? OWNER_DOT.red : 'text-[#55524D]'}>
                  {row.red ? row.red.notation : '—'}
                </span>
                <span className={row.black ? OWNER_DOT.black : 'text-[#55524D]'}>
                  {row.black ? row.black.notation : '—'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Action Strip */}
      <div className="p-3 border-t border-white/10 bg-[#211F1D] grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-[#2E2B28] hover:bg-[#3A3733] disabled:opacity-40 disabled:pointer-events-none text-xs font-semibold text-[#F1EFEA] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Undo2 className="w-3.5 h-3.5" />
          <span>Undo</span>
        </button>

        <button
          type="button"
          onClick={onResign}
          disabled={!canResign}
          className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-[#2E2B28] hover:bg-[#442828] disabled:opacity-40 disabled:pointer-events-none text-xs font-semibold text-[#F1EFEA] hover:text-[#FFB3B3] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Flag className="w-3.5 h-3.5" />
          <span>Resign</span>
        </button>
      </div>
    </aside>
  );
};
