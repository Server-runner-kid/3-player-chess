import React, { useMemo, useRef, useState } from 'react';
import {
  ALL_SQUARES,
  BOARD_THEMES,
  HEX_OUTER_VERTICES,
  SEAM_SEGMENTS,
  SQUARE_MAP,
  getRimLabels,
} from '../game/geometry';
import type {
  BoardThemeId,
  GameState,
  Move,
  Piece,
  PieceType,
  PlayerColor,
  SquareId,
} from '../game/types';
import { CENTER_ROSETTE_SQUARES } from '../game/engine';
import { ChessPieceSvg } from './ChessPieces';

export interface HexBoardProps {
  gameState: GameState;
  themeId: BoardThemeId;
  rotationDeg: number; // 0, 120, 240
  selectedSq: SquareId | null;
  legalMoves: Move[];
  canInteract: boolean;
  allowedColors?: PlayerColor[];
  showCoordinates?: boolean;
  showMoveHints?: boolean;
  onSelectSquare: (sq: SquareId) => void;
  onExecuteMove: (move: Move) => void;
  interactivePreviewOnly?: boolean;
}

function pointInPolygon(x: number, y: number, pts: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export const HexBoard: React.FC<HexBoardProps> = ({
  gameState,
  themeId,
  rotationDeg,
  selectedSq,
  legalMoves,
  canInteract,
  allowedColors,
  showCoordinates = true,
  showMoveHints = true,
  onSelectSquare,
  onExecuteMove,
  interactivePreviewOnly = false,
}) => {
  const theme = BOARD_THEMES[themeId];
  const svgRef = useRef<SVGSVGElement | null>(null);
  const boardGroupRef = useRef<SVGGElement | null>(null);

  const [dragState, setDragState] = useState<{
    pieceId: string;
    fromSq: SquareId;
    x: number;
    y: number;
    startClientX: number;
    startClientY: number;
    moved: boolean;
  } | null>(null);

  const [hoverSq, setHoverSq] = useState<SquareId | null>(null);
  const [pendingPromo, setPendingPromo] = useState<{
    from: SquareId;
    to: SquareId;
    owner: PlayerColor;
    candidates: Move[];
  } | null>(null);

  const rimLabels = useMemo(() => getRimLabels(), []);

  const legalTargetMap = useMemo(() => {
    const map = new Map<SquareId, Move[]>();
    for (const m of legalMoves) {
      const arr = map.get(m.to) ?? [];
      arr.push(m);
      map.set(m.to, arr);
    }
    return map;
  }, [legalMoves]);

  // Deterministic sorted list of pieces on board so CSS transforms animate moves cleanly
  const piecesOnBoard = useMemo(() => {
    const list: { piece: Piece; sqId: SquareId; cx: number; cy: number; cellSize: number }[] = [];
    for (const sq of ALL_SQUARES) {
      const p = gameState.board[sq.id];
      if (p) {
        list.push({
          piece: p,
          sqId: sq.id,
          cx: sq.center[0],
          cy: sq.center[1],
          cellSize: sq.cellSize,
        });
      }
    }
    list.sort((a, b) => a.piece.id.localeCompare(b.piece.id));
    return list;
  }, [gameState.board]);

  const checkedKingSquares = useMemo(() => {
    const set = new Set<SquareId>();
    for (const sq of ALL_SQUARES) {
      const p = gameState.board[sq.id];
      if (p && p.type === 'king' && gameState.inCheck[p.owner]) {
        set.add(sq.id);
      }
    }
    return set;
  }, [gameState.board, gameState.inCheck]);

  const clientToBoardCoords = (clientX: number, clientY: number): [number, number] | null => {
    const g = boardGroupRef.current;
    const svg = svgRef.current;
    if (!g || !svg) return null;
    const ctm = g.getScreenCTM();
    if (!ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const transformed = pt.matrixTransform(ctm.inverse());
    return [transformed.x, transformed.y];
  };

  const findSquareAtPoint = (bx: number, by: number): SquareId | null => {
    for (const sq of ALL_SQUARES) {
      if (pointInPolygon(bx, by, sq.points)) {
        return sq.id;
      }
    }
    return null;
  };

  const tryCommitMove = (movesToTarget: Move[]) => {
    if (movesToTarget.length === 0) return;
    if (movesToTarget.length === 1) {
      onExecuteMove(movesToTarget[0]);
      return;
    }
    // Multiple moves to same target = pawn promotion choices
    if (movesToTarget.some((m) => m.promotion)) {
      setPendingPromo({
        from: movesToTarget[0].from,
        to: movesToTarget[0].to,
        owner: movesToTarget[0].owner,
        candidates: movesToTarget,
      });
    } else {
      onExecuteMove(movesToTarget[0]);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!canInteract || interactivePreviewOnly || pendingPromo) return;
    if (e.button !== 0) return;

    const coords = clientToBoardCoords(e.clientX, e.clientY);
    if (!coords) return;
    const sqId = findSquareAtPoint(coords[0], coords[1]);
    if (!sqId) return;

    // If clicking a legal target of the currently selected square, execute immediately on click/up
    const movesToTarget = legalTargetMap.get(sqId);
    if (selectedSq && movesToTarget && movesToTarget.length > 0) {
      tryCommitMove(movesToTarget);
      return;
    }

    const piece = gameState.board[sqId];
    const isMyTurnPiece =
      piece &&
      piece.owner === gameState.turn &&
      (!allowedColors || allowedColors.includes(piece.owner));

    if (isMyTurnPiece) {
      onSelectSquare(sqId);
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragState({
        pieceId: piece.id,
        fromSq: sqId,
        x: coords[0],
        y: coords[1],
        startClientX: e.clientX,
        startClientY: e.clientY,
        moved: false,
      });
    } else if (selectedSq) {
      onSelectSquare(sqId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragState) return;
    const coords = clientToBoardCoords(e.clientX, e.clientY);
    if (!coords) return;
    const dist = Math.hypot(
      e.clientX - dragState.startClientX,
      e.clientY - dragState.startClientY
    );
    const moved = dragState.moved || dist > 5;
    setDragState((prev) => (prev ? { ...prev, x: coords[0], y: coords[1], moved } : null));
    const hovered = findSquareAtPoint(coords[0], coords[1]);
    setHoverSq(hovered);
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragState) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if not captured
    }

    if (dragState.moved) {
      const coords = clientToBoardCoords(e.clientX, e.clientY);
      if (coords) {
        const dropSq = findSquareAtPoint(coords[0], coords[1]);
        if (dropSq && dropSq !== dragState.fromSq) {
          const movesToTarget = legalTargetMap.get(dropSq);
          if (movesToTarget && movesToTarget.length > 0) {
            tryCommitMove(movesToTarget);
          }
        }
      }
    }
    setDragState(null);
    setHoverSq(null);
  };

  const outerHexPoints = useMemo(() => {
    const scale = 1.075;
    return HEX_OUTER_VERTICES.map(([x, y]) => `${x * scale},${y * scale}`).join(' ');
  }, []);

  const innerBorderPoints = useMemo(
    () => HEX_OUTER_VERTICES.map(([x, y]) => `${x},${y}`).join(' '),
    []
  );

  return (
    <div className="relative w-full h-full flex items-center justify-center select-none">
      <svg
        ref={svgRef}
        data-testid="hex-chess-board"
        viewBox="-345 -345 690 690"
        className="w-full h-full max-h-full max-w-full touch-none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          setDragState(null);
          setHoverSq(null);
        }}
      >
        <defs>
          <radialGradient id="check-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FF2E2E" stopOpacity="0.92" />
            <stop offset="55%" stopColor="#DC2626" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#DC2626" stopOpacity="0" />
          </radialGradient>
        </defs>

        <g
          ref={boardGroupRef}
          style={{
            transform: `rotate(${rotationDeg}deg)`,
            transformOrigin: '0px 0px',
            transition: 'transform 320ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          {/* Subtle Crisp Drop Shadow Polygon (zero rasterization blur) */}
          <polygon
            points={outerHexPoints}
            transform="translate(0, 7)"
            fill="rgba(0, 0, 0, 0.38)"
            pointerEvents="none"
          />

          {/* Outer Tournament Bevel Frame */}
          <polygon
            points={outerHexPoints}
            fill={theme.rim}
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="1.5"
          />

          {/* 96 Board Quads */}
          {ALL_SQUARES.map((sq) => {
            const ptsStr = sq.points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
            const isSelected = selectedSq === sq.id;
            const isLastMove =
              gameState.lastMove &&
              (gameState.lastMove.from === sq.id || gameState.lastMove.to === sq.id);
            const isCheckSq = checkedKingSquares.has(sq.id);
            const isLegalTarget = legalTargetMap.has(sq.id);
            const isHoverTarget = isLegalTarget && hoverSq === sq.id;

            let fill = sq.isLight ? theme.light : theme.dark;
            const piece = gameState.board[sq.id];
            const isInteractiveSq =
              canInteract &&
              !interactivePreviewOnly &&
              ((piece &&
                piece.owner === gameState.turn &&
                (!allowedColors || allowedColors.includes(piece.owner))) ||
                isLegalTarget);

            return (
              <g
                key={sq.id}
                data-square={sq.id}
                role={isInteractiveSq ? 'button' : undefined}
                aria-label={
                  isInteractiveSq
                    ? `Square ${sq.id}${piece ? `, ${piece.owner} ${piece.type}` : ''}${
                        isLegalTarget ? ', legal move' : ''
                      }`
                    : undefined
                }
                tabIndex={isInteractiveSq ? 0 : -1}
                onKeyDown={(ev) => {
                  if (!isInteractiveSq) return;
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault();
                    const movesToTarget = legalTargetMap.get(sq.id);
                    if (selectedSq && movesToTarget && movesToTarget.length > 0) {
                      tryCommitMove(movesToTarget);
                    } else {
                      onSelectSquare(sq.id);
                    }
                  }
                }}
                style={{ cursor: isInteractiveSq ? 'pointer' : 'default', outline: 'none' }}
              >
                <polygon
                  points={ptsStr}
                  fill={fill}
                  stroke="rgba(0,0,0,0.14)"
                  strokeWidth="0.7"
                />

                {/* Last move highlight */}
                {isLastMove && !isSelected && (
                  <polygon
                    points={ptsStr}
                    fill="rgba(245, 246, 104, 0.42)"
                    pointerEvents="none"
                  />
                )}

                {/* Selected highlight */}
                {isSelected && (
                  <polygon
                    points={ptsStr}
                    fill="rgba(246, 246, 105, 0.62)"
                    pointerEvents="none"
                  />
                )}

                {/* Drag hover highlight */}
                {isHoverTarget && (
                  <polygon
                    points={ptsStr}
                    fill="rgba(255, 255, 255, 0.25)"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                    pointerEvents="none"
                  />
                )}

                {/* King of the Center Rosette Hill Goal Marker */}
                {gameState.gameMode === 'king_of_hill' && CENTER_ROSETTE_SQUARES.has(sq.id) && (
                  <polygon
                    points={ptsStr}
                    fill="rgba(229, 169, 59, 0.22)"
                    stroke="rgba(229, 169, 59, 0.55)"
                    strokeWidth="1.3"
                    pointerEvents="none"
                  />
                )}

                {/* King in check glow */}
                {isCheckSq && (
                  <circle
                    cx={sq.center[0]}
                    cy={sq.center[1]}
                    r={sq.cellSize * 0.68}
                    fill="url(#check-glow)"
                    pointerEvents="none"
                  />
                )}
              </g>
            );
          })}

          {/* Subtle sector seam lines & inner hex border */}
          <polygon
            points={innerBorderPoints}
            fill="none"
            stroke="rgba(0,0,0,0.35)"
            strokeWidth="1.5"
            pointerEvents="none"
          />
          {SEAM_SEGMENTS.map(([a, b], idx) => (
            <line
              key={idx}
              x1={a[0]}
              y1={a[1]}
              x2={b[0]}
              y2={b[1]}
              stroke={theme.seam}
              strokeWidth="1.8"
              pointerEvents="none"
            />
          ))}
          {/* Center rosette jewel point */}
          <circle
            cx={0}
            cy={0}
            r={3.5}
            fill={theme.rim}
            stroke="rgba(255,255,255,0.28)"
            strokeWidth="1"
            pointerEvents="none"
          />

          {/* Rim Coordinates */}
          {showCoordinates &&
            rimLabels.map((lbl, idx) => (
              <text
                key={`${lbl.sector}-${lbl.text}-${idx}`}
                x={lbl.x}
                y={lbl.y}
                textAnchor="middle"
                dominantBaseline="central"
                fill="rgba(235, 232, 224, 0.72)"
                fontSize="11"
                fontWeight="600"
                className="font-mono-tabular pointer-events-none select-none"
                style={{
                  transform: `rotate(${-rotationDeg}deg)`,
                  transformOrigin: `${lbl.x}px ${lbl.y}px`,
                }}
              >
                {lbl.text}
              </text>
            ))}

          {/* Active Pieces Layer (compositor-only smooth glides) */}
          {piecesOnBoard.map(({ piece, cx, cy, cellSize }) => {
            const isDragged = dragState?.pieceId === piece.id && dragState.moved;
            const px = isDragged ? dragState.x : cx;
            const py = isDragged ? dragState.y : cy;
            const pieceSize = Math.max(28, Math.min(44, cellSize * 0.88));
            const scale = isDragged ? 1.15 : 1;

            return (
              <g
                key={piece.id}
                data-piece-id={piece.id}
                className={isDragged ? 'pointer-events-none' : 'chess-piece-glide pointer-events-none'}
                style={{
                  transform: `translate(${px.toFixed(2)}px, ${py.toFixed(2)}px) rotate(${-rotationDeg}deg) scale(${scale})`,
                  opacity: isDragged ? 0.96 : 1,
                }}
              >
                <g transform={`translate(${-pieceSize / 2}, ${-pieceSize / 2})`}>
                  <ChessPieceSvg type={piece.type} owner={piece.owner} size={pieceSize} />
                </g>
              </g>
            );
          })}

          {/* Legal Move Indicators Layer (dots, capture rings & special move markers) */}
          {showMoveHints &&
            legalMoves.map((m) => {
              const targetInfo = SQUARE_MAP[m.to];
              if (!targetInfo) return null;
              const [tx, ty] = targetInfo.center;
              const isCapture = Boolean(m.captured);
              const isSpecial = Boolean(m.castling || m.enPassantCaptureSq || m.promotion);
              const isHovered = hoverSq === m.to;
              if (m.promotion && m.promotion !== 'queen') return null;

              if (isCapture) {
                return (
                  <g key={`hint-${m.from}-${m.to}`} data-legal-target={m.to} pointerEvents="none">
                    <circle
                      cx={tx}
                      cy={ty}
                      r={targetInfo.cellSize * 0.43}
                      fill="none"
                      stroke={isHovered ? 'rgba(220, 50, 50, 0.78)' : 'rgba(0, 0, 0, 0.30)'}
                      strokeWidth="4.4"
                    />
                  </g>
                );
              }

              return (
                <g key={`hint-${m.from}-${m.to}`} data-legal-target={m.to} pointerEvents="none">
                  <circle
                    cx={tx}
                    cy={ty}
                    r={targetInfo.cellSize * (isHovered ? 0.23 : 0.175)}
                    fill={
                      isSpecial
                        ? 'rgba(129, 182, 76, 0.72)'
                        : isHovered
                          ? 'rgba(0, 0, 0, 0.36)'
                          : 'rgba(0, 0, 0, 0.25)'
                    }
                    stroke={isSpecial ? 'rgba(20, 28, 12, 0.45)' : 'none'}
                    strokeWidth={isSpecial ? '1.5' : '0'}
                  />
                </g>
              );
            })}
        </g>
      </svg>

      {/* Pawn Promotion Picker Popover */}
      {pendingPromo && (
        <div
          className="absolute inset-0 flex items-center justify-center bg-black/50 z-20 rounded-xl"
          role="dialog"
          aria-label="Choose pawn promotion piece"
        >
          <div className="bg-[#262421] border border-white/15 rounded-xl p-4 shadow-2xl flex flex-col items-center gap-3">
            <p className="text-sm font-semibold text-[#F5F3EE]">Promote Pawn</p>
            <div className="flex items-center gap-2">
              {(['queen', 'rook', 'bishop', 'knight'] as Exclude<PieceType, 'king' | 'pawn'>[]).map(
                (promoType) => {
                  const move = pendingPromo.candidates.find((c) => c.promotion === promoType);
                  if (!move) return null;
                  return (
                    <button
                      key={promoType}
                      type="button"
                      aria-label={`Promote to ${promoType}`}
                      onClick={() => {
                        setPendingPromo(null);
                        onExecuteMove(move);
                      }}
                      className="w-14 h-14 rounded-lg bg-[#302E2B] hover:bg-[#3E3B36] border border-white/10 hover:border-[#81B64C] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChessPieceSvg type={promoType} owner={pendingPromo.owner} size={38} />
                    </button>
                  );
                }
              )}
            </div>
            <button
              type="button"
              onClick={() => setPendingPromo(null)}
              className="text-xs text-[#A39F98] hover:text-white transition-colors cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
