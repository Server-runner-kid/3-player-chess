import React from 'react';
import type { PieceType, PlayerColor } from '../game/types';

interface Palette {
  fill: string;
  fillShadow: string;
  stroke: string;
  detail: string;
}

const PIECE_PALETTES: Record<PlayerColor, Palette> = {
  white: {
    fill: '#FAF7F0',
    fillShadow: '#DFD9CC',
    stroke: '#25221F',
    detail: '#3B3632',
  },
  red: {
    fill: '#D93B3B',
    fillShadow: '#9B1D1D',
    stroke: '#290C0C',
    detail: '#FCD5D5',
  },
  black: {
    fill: '#33302D',
    fillShadow: '#1B1917',
    stroke: '#121110',
    detail: '#B8B2A8',
  },
};

export interface PieceSvgProps {
  type: PieceType;
  owner: PlayerColor;
  size?: number;
  className?: string;
}

export const ChessPieceSvg: React.FC<PieceSvgProps> = ({
  type,
  owner,
  size = 45,
  className = '',
}) => {
  const pal = PIECE_PALETTES[owner];
  const sw = 1.65;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 45 45"
      className={`select-none pointer-events-none ${className}`}
      style={{
        filter: 'drop-shadow(0 2px 2.5px rgba(0, 0, 0, 0.42))',
      }}
      aria-hidden="true"
    >
      {type === 'pawn' && (
        <g stroke={pal.stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="22.5" cy="14" r="5.3" fill={pal.fill} />
          <path
            d="M17.8 20.5 C17.8 20.5 19.3 25.5 15.2 29.8 C13.6 31.5 13 33.5 13 35.5 L32 35.5 C32 33.5 31.4 31.5 29.8 29.8 C25.7 25.5 27.2 20.5 27.2 20.5 Z"
            fill={pal.fill}
          />
          <rect x="11.5" y="35.5" width="22" height="3.5" rx="1.2" fill={pal.fillShadow} />
          <line x1="16.5" y1="20.2" x2="28.5" y2="20.2" stroke={pal.detail} strokeWidth="1.2" />
        </g>
      )}

      {type === 'rook' && (
        <g stroke={pal.stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M11 10 L15 10 L15 13.5 L19.5 13.5 L19.5 10 L25.5 10 L25.5 13.5 L30 13.5 L30 10 L34 10 L34 16.5 L30.5 19.5 L30.5 31 L34 34 L34 37.5 L11 37.5 L11 34 L14.5 31 L14.5 19.5 L11 16.5 Z"
            fill={pal.fill}
          />
          <rect x="10" y="35.5" width="25" height="3.5" rx="1" fill={pal.fillShadow} />
          <line x1="14.5" y1="19.5" x2="30.5" y2="19.5" stroke={pal.detail} strokeWidth="1.2" />
          <line x1="14.5" y1="31" x2="30.5" y2="31" stroke={pal.detail} strokeWidth="1.2" />
        </g>
      )}

      {type === 'knight' && (
        <g stroke={pal.stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M13 35.5 C13 31 15.5 27 18.5 24.5 C16.5 23.5 14 23 12 21 C10.5 19.5 11.5 16.5 14 14.5 L17 11.5 L18 8 L22 10.5 C26.5 9.8 31.5 12.5 33 18 C34.2 22.5 33 30 32.5 35.5 Z"
            fill={pal.fill}
          />
          <path
            d="M23 11.5 C27 13 30 17.5 29.5 25"
            fill="none"
            stroke={pal.detail}
            strokeWidth="1.35"
          />
          <circle cx="17.2" cy="15.2" r="1.1" fill={pal.detail} stroke="none" />
          <rect x="11" y="35.5" width="23" height="3.5" rx="1" fill={pal.fillShadow} />
        </g>
      )}

      {type === 'bishop' && (
        <g stroke={pal.stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="22.5" cy="8.5" r="2.3" fill={pal.fill} />
          <path
            d="M22.5 11 C17 14 15 19.5 16.2 24.5 C17 27.5 15 30 13.5 32 L31.5 32 C30 30 28 27.5 28.8 24.5 C30 19.5 28 14 22.5 11 Z"
            fill={pal.fill}
          />
          <path d="M19.5 18 L25.5 24 M22.5 16.5 L22.5 24" stroke={pal.detail} strokeWidth="1.3" />
          <path d="M14 32 L31 32 L33 35.5 L12 35.5 Z" fill={pal.fillShadow} />
          <rect x="11" y="35.5" width="23" height="3.5" rx="1" fill={pal.fillShadow} />
        </g>
      )}

      {type === 'queen' && (
        <g stroke={pal.stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="9.5" cy="13.5" r="2" fill={pal.fill} />
          <circle cx="15.8" cy="10.5" r="2" fill={pal.fill} />
          <circle cx="22.5" cy="9" r="2.2" fill={pal.fill} />
          <circle cx="29.2" cy="10.5" r="2" fill={pal.fill} />
          <circle cx="35.5" cy="13.5" r="2" fill={pal.fill} />
          <path
            d="M10.5 15.5 L15 26.5 L16.2 12.5 L20.5 25 L22.5 11.2 L24.5 25 L28.8 12.5 L30 26.5 L34.5 15.5 L31.5 33.5 L13.5 33.5 Z"
            fill={pal.fill}
          />
          <path d="M13.5 30 L31.5 30" stroke={pal.detail} strokeWidth="1.2" />
          <rect x="11.5" y="33.5" width="22" height="5.2" rx="1.2" fill={pal.fillShadow} />
        </g>
      )}

      {type === 'king' && (
        <g stroke={pal.stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M22.5 6.5 L22.5 13 M19.2 9.2 L25.8 9.2" stroke={pal.stroke} strokeWidth="2.1" />
          <path
            d="M22.5 13 C18.5 13 15 16 15 20.5 C15 25 18 28 18 28 L27 28 C27 28 30 25 30 20.5 C30 16 26.5 13 22.5 13 Z"
            fill={pal.fill}
          />
          <path
            d="M11 20 C9 16.5 13 13.5 16.5 16.5 C18 18 18 23 15.5 28 L13.5 33.5 L31.5 33.5 L29.5 28 C27 23 27 18 28.5 16.5 C32 13.5 36 16.5 34 20 C32.8 22 30.5 25.5 29.5 28 L15.5 28 C14.5 25.5 12.2 22 11 20 Z"
            fill={pal.fill}
          />
          <line x1="22.5" y1="15.5" x2="22.5" y2="27.5" stroke={pal.detail} strokeWidth="1.2" />
          <rect x="11.5" y="33.5" width="22" height="5.2" rx="1.2" fill={pal.fillShadow} />
        </g>
      )}
    </svg>
  );
};
