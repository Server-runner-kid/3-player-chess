import React from 'react';
import { ChessPieceSvg } from './ChessPieces';
import type { Piece, PlayerColor, PlayerStatus } from '../game/types';

export interface PlayerCardProps {
  color: PlayerColor;
  name: string;
  subtitle: string;
  isTurn: boolean;
  isActive: boolean;
  status: PlayerStatus;
  inCheck: boolean;
  clockMs: number;
  unlimitedTime: boolean;
  capturedPieces: Piece[];
  materialAdvantage: number;
  isLocalYou?: boolean;
  connectionState?: 'connected' | 'offline' | 'open';
  compact?: boolean;
}

const COLOR_BADGE: Record<PlayerColor, { bg: string; border: string; label: string }> = {
  white: { bg: '#F6F3EC', border: '#CFC8BA', label: 'White' },
  red: { bg: '#D63838', border: '#9D2121', label: 'Red' },
  black: { bg: '#5C5750', border: '#7D766D', label: 'Black' },
};

export function formatClock(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSec = Math.ceil(clamped / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (clamped < 10000 && clamped > 0) {
    const tenths = Math.floor((clamped % 1000) / 100);
    return `${mins}:${secs.toString().padStart(2, '0')}.${tenths}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const PlayerCard: React.FC<PlayerCardProps> = ({
  color,
  name,
  subtitle,
  isTurn,
  isActive,
  status,
  inCheck,
  clockMs,
  unlimitedTime,
  capturedPieces,
  materialAdvantage,
  isLocalYou,
  connectionState,
  compact = false,
}) => {
  const badge = COLOR_BADGE[color];
  const lowTime = !unlimitedTime && clockMs > 0 && clockMs < 30000;

  let stateText = '';
  let stateTone = 'text-[#9E9B95]';
  if (!isActive) {
    if (status === 'checkmated') stateText = 'Checkmated';
    else if (status === 'stalemated') stateText = 'Stalemated';
    else if (status === 'resigned') stateText = 'Resigned';
    else if (status === 'flagged') stateText = 'Time Out';
    stateTone = 'text-[#E06C65]';
  } else if (inCheck) {
    stateText = 'In Check';
    stateTone = 'text-[#FF6B6B] font-semibold';
  } else if (isTurn) {
    stateText = 'Active Turn';
    stateTone = 'text-[#81B64C] font-semibold';
  } else if (connectionState === 'offline') {
    stateText = 'Offline';
    stateTone = 'text-[#E5A93B]';
  }

  return (
    <div
      data-player-card={color}
      className={`flex items-center justify-between gap-2 sm:gap-3 rounded-lg transition-colors duration-150 min-w-0 ${
        compact ? 'px-2.5 sm:px-3 py-1.5 sm:py-2' : 'px-3.5 py-2.5'
      } ${
        !isActive
          ? 'bg-[#22201D]/80 opacity-60 border border-white/5'
          : inCheck
            ? 'bg-[#362222] border border-[#E05252]/70 shadow-sm'
            : isTurn
              ? 'bg-[#2B2926] border border-[#81B64C]/70 shadow-sm'
              : 'bg-[#262421] border border-white/10'
      }`}
    >
      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
        <div
          className="w-7 h-7 sm:w-8 sm:h-8 rounded-md flex items-center justify-center shrink-0 border"
          style={{ backgroundColor: badge.bg, borderColor: badge.border }}
        >
          <ChessPieceSvg type="king" owner={color} size={22} />
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-1 min-w-0">
            <span className="text-xs sm:text-sm font-semibold text-[#F5F3EE] truncate">
              {name}
            </span>
            {isLocalYou && (
              <span className="text-[11px] font-medium text-[#81B64C] shrink-0">
                (You)
              </span>
            )}
          </div>
          <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#A39F98] truncate">
            <span>{badge.label}</span>
            <span aria-hidden="true">·</span>
            <span>{subtitle}</span>
            {stateText && (
              <>
                <span aria-hidden="true">·</span>
                <span className={stateTone}>{stateText}</span>
              </>
            )}
          </div>
          {stateText && (
            <div className={`sm:hidden text-[11px] truncate ${stateTone}`}>{stateText}</div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {/* Captured pieces + material lead */}
        {(capturedPieces.length > 0 || materialAdvantage > 0) && (
          <div className="hidden md:flex items-center gap-1">
            <div className="flex items-center -space-x-1.5">
              {capturedPieces.slice(-6).map((pc, i) => (
                <ChessPieceSvg key={`${pc.id}-${i}`} type={pc.type} owner={pc.owner} size={17} />
              ))}
            </div>
            {materialAdvantage > 0 && (
              <span className="text-xs font-mono-tabular font-semibold text-[#C5C2BC] pl-1">
                +{Math.round(materialAdvantage / 100)}
              </span>
            )}
          </div>
        )}

        {/* Chess Clock */}
        <div
          className={`px-2 sm:px-2.5 py-1 rounded font-mono-tabular text-xs sm:text-sm font-bold tracking-tight whitespace-nowrap ${
            !isActive
              ? 'bg-[#1D1B19] text-[#6E6B65]'
              : isTurn
                ? lowTime
                  ? 'bg-[#B33333] text-white'
                  : 'bg-[#F5F3EE] text-[#1D1B19]'
                : 'bg-[#1D1B19] text-[#B5B2AB]'
          }`}
        >
          {unlimitedTime ? '∞' : formatClock(clockMs)}
        </div>
      </div>
    </div>
  );
};
