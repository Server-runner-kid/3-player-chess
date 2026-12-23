import type { BoardTheme, BoardThemeId, Coord, PlayerColor, SquareId, SquareInfo } from './types';

export const PLAYERS: readonly PlayerColor[] = ['white', 'red', 'black'] as const;

export const SECTOR_FILES: readonly (readonly string[])[] = [
  ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], // 0: White
  ['h', 'g', 'f', 'e', 'i', 'j', 'k', 'l'], // 1: Red
  ['l', 'k', 'j', 'i', 'd', 'c', 'b', 'a'], // 2: Black
];

export const SECTOR_RANKS: readonly (readonly number[])[] = [
  [1, 2, 3, 4],     // 0: White
  [8, 7, 6, 5],     // 1: Red
  [12, 11, 10, 9],  // 2: Black
];

export const BOARD_THEMES: Record<BoardThemeId, BoardTheme> = {
  classic: {
    id: 'classic',
    name: 'Tournament Green',
    light: '#EBECD0',
    dark: '#739552',
    rim: '#4A463F',
    seam: 'rgba(28, 36, 18, 0.35)',
  },
  walnut: {
    id: 'walnut',
    name: 'Tournament Walnut',
    light: '#F0D9B5',
    dark: '#B58863',
    rim: '#493829',
    seam: 'rgba(42, 24, 12, 0.35)',
  },
  slate: {
    id: 'slate',
    name: 'Ice Slate',
    light: '#DEE3E6',
    dark: '#7696AC',
    rim: '#38434C',
    seam: 'rgba(20, 32, 42, 0.35)',
  },
};

export function sectorIndex(color: PlayerColor): 0 | 1 | 2 {
  if (color === 'white') return 0;
  if (color === 'red') return 1;
  return 2;
}

export function sectorColor(s: 0 | 1 | 2): PlayerColor {
  return PLAYERS[s];
}

export function coordToId(coord: Coord): SquareId {
  return `${SECTOR_FILES[coord.s][coord.c]}${SECTOR_RANKS[coord.s][coord.r]}`;
}

function rotatePoint(p: [number, number], deg: number): [number, number] {
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return [p[0] * cos - p[1] * sin, p[0] * sin + p[1] * cos];
}

function lerp2(a: [number, number], b: [number, number], t: number): [number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function bilinearQuad(
  p00: [number, number],
  p10: [number, number],
  p01: [number, number],
  p11: [number, number],
  u: number,
  v: number
): [number, number] {
  const top = lerp2(p00, p10, u);
  const bot = lerp2(p01, p11, u);
  return lerp2(top, bot, v);
}

const BOARD_RADIUS = 300; // outer hexagon circumradius in SVG units

function computePolygon(coord: Coord): {
  points: [number, number][];
  center: [number, number];
  cellSize: number;
} {
  const R = BOARD_RADIUS;
  const apothem = (R * Math.sqrt(3)) / 2;

  // White base sector (bottom, +Y down in SVG)
  const O: [number, number] = [0, 0];
  const V0: [number, number] = [-R * 0.5, apothem];      // 120 deg (Bottom-Left)
  const V1: [number, number] = [R * 0.5, apothem];       // 60 deg (Bottom-Right)
  const M_W: [number, number] = [0, apothem];            // 90 deg (Bottom center)
  const M_BW: [number, number] = [-R * 0.75, R * Math.sqrt(3) * 0.25]; // 150 deg
  const M_WR: [number, number] = [R * 0.75, R * Math.sqrt(3) * 0.25];  // 30 deg

  const isLeftHalf = coord.c < 4;
  const localC = isLeftHalf ? coord.c : coord.c - 4;
  const u0 = localC / 4;
  const u1 = (localC + 1) / 4;
  const v0 = coord.r / 4;
  const v1 = (coord.r + 1) / 4;

  const p00 = isLeftHalf ? V0 : M_W;
  const p10 = isLeftHalf ? M_W : V1;
  const p01 = isLeftHalf ? M_BW : O;
  const p11 = isLeftHalf ? O : M_WR;

  const rawPts: [number, number][] = [
    bilinearQuad(p00, p10, p01, p11, u0, v0),
    bilinearQuad(p00, p10, p01, p11, u1, v0),
    bilinearQuad(p00, p10, p01, p11, u1, v1),
    bilinearQuad(p00, p10, p01, p11, u0, v1),
  ];

  // Rotate counter-clockwise on screen (-120 deg per sector in +Y-down SVG)
  const rotDeg = -120 * coord.s;
  const points = rawPts.map((pt) => rotatePoint(pt, rotDeg));

  const cx = (points[0][0] + points[1][0] + points[2][0] + points[3][0]) / 4;
  const cy = (points[0][1] + points[1][1] + points[2][1] + points[3][1]) / 4;

  const w1 = Math.hypot(points[1][0] - points[0][0], points[1][1] - points[0][1]);
  const w2 = Math.hypot(points[3][0] - points[0][0], points[3][1] - points[0][1]);
  const cellSize = Math.min(w1, w2);

  return { points, center: [cx, cy], cellSize };
}

export const ALL_SQUARES: SquareInfo[] = [];
export const SQUARE_MAP: Record<SquareId, SquareInfo> = {};
export const COORD_TO_ID: SquareId[][][] = [
  Array.from({ length: 8 }, () => Array(4).fill('')),
  Array.from({ length: 8 }, () => Array(4).fill('')),
  Array.from({ length: 8 }, () => Array(4).fill('')),
];

for (let s = 0 as 0 | 1 | 2; s < 3; s = (s + 1) as 0 | 1 | 2) {
  for (let c = 0; c < 8; c++) {
    for (let r = 0; r < 4; r++) {
      const coord: Coord = { s, c, r };
      const id = coordToId(coord);
      const isLight = (c + r) % 2 === 1;
      const { points, center, cellSize } = computePolygon(coord);
      const info: SquareInfo = { id, coord, isLight, points, center, cellSize };
      ALL_SQUARES.push(info);
      SQUARE_MAP[id] = info;
      COORD_TO_ID[s][c][r] = id;
    }
  }
}

export const HEX_OUTER_VERTICES: [number, number][] = [120, 60, 0, -60, -120, 180].map((deg) =>
  rotatePoint([BOARD_RADIUS, 0], deg)
);

export const SEAM_SEGMENTS: [[number, number], [number, number]][] = [
  [[0, 0], rotatePoint([BOARD_RADIUS * Math.sqrt(3) * 0.5, 0], 150)],
  [[0, 0], rotatePoint([BOARD_RADIUS * Math.sqrt(3) * 0.5, 0], 30)],
  [[0, 0], rotatePoint([BOARD_RADIUS * Math.sqrt(3) * 0.5, 0], -90)],
];

export const BOARD_EXTENT = BOARD_RADIUS;

/**
 * Edge coordinate labels around the 3 back-rank edges + 3 wing edges
 */
export interface RimLabel {
  text: string;
  x: number;
  y: number;
  sector: 0 | 1 | 2;
}

export function getRimLabels(): RimLabel[] {
  const labels: RimLabel[] = [];
  const R = BOARD_RADIUS;
  const apothem = (R * Math.sqrt(3)) / 2;

  for (let s = 0 as 0 | 1 | 2; s < 3; s = (s + 1) as 0 | 1 | 2) {
    const rotDeg = -120 * s;
    // File letters along back rank (outside V0 -> V1)
    for (let c = 0; c < 8; c++) {
      const sq = SQUARE_MAP[COORD_TO_ID[s][c][0]];
      const p0 = sq.points[0];
      const p1 = sq.points[1];
      const mx = (p0[0] + p1[0]) / 2;
      const my = (p0[1] + p1[1]) / 2;
      // Push outward radially from center
      const len = Math.hypot(mx, my) || 1;
      const out = 16;
      labels.push({
        text: SECTOR_FILES[s][c],
        x: mx + (mx / len) * out,
        y: my + (my / len) * out,
        sector: s,
      });
    }
    // Rank numbers along left side (outside c=0 edge, V0 -> M_BW)
    for (let r = 0; r < 4; r++) {
      const sq = SQUARE_MAP[COORD_TO_ID[s][0][r]];
      const p0 = sq.points[0];
      const p3 = sq.points[3];
      const mx = (p0[0] + p3[0]) / 2;
      const my = (p0[1] + p3[1]) / 2;
      const outDir = rotatePoint([-Math.sqrt(3) / 2, -0.5], rotDeg);
      const out = 16;
      labels.push({
        text: String(SECTOR_RANKS[s][r]),
        x: mx + outDir[0] * out,
        y: my + outDir[1] * out,
        sector: s,
      });
    }
    // Also label ranks on right side (c=7 edge, V1 -> M_WR) for total clarity
    void apothem;
  }
  return labels;
}
