export type PlayerColor = 'white' | 'red' | 'black';

export type PieceType = 'king' | 'queen' | 'rook' | 'bishop' | 'knight' | 'pawn';

export type SquareId = string; // e.g. 'a1', 'e5', 'i12'

export type BotDifficulty = 'casual' | 'club' | 'master';

export type SeatControl = 'human' | BotDifficulty;

export interface PlayerConfig {
  color: PlayerColor;
  name: string;
  control: SeatControl;
}

export type GameModeId = 'standard' | 'first_mate' | 'king_of_hill' | 'tri960';

export type TimeControlId =
  | 'bullet1_0'
  | 'blitz3_0'
  | 'blitz5_0'
  | 'rapid10_0'
  | 'classical15_0'
  | 'classical30_0'
  | 'bullet1'
  | 'bullet3'
  | 'blitz5'
  | 'rapid10'
  | 'classical15'
  | 'unlimited';

export interface TimeControlOption {
  id: TimeControlId;
  label: string;
  detail: string;
  initialMs: number;
  incrementMs: number;
}

export type BoardThemeId = 'classic' | 'walnut' | 'slate';

export interface BoardTheme {
  id: BoardThemeId;
  name: string;
  light: string;
  dark: string;
  rim: string;
  seam: string;
}

export interface Piece {
  id: string;
  type: PieceType;
  owner: PlayerColor;
  hasMoved: boolean;
}

export interface Coord {
  s: 0 | 1 | 2; // 0 = white, 1 = red, 2 = black
  c: number;    // 0..7 left-to-right from sector's perspective
  r: number;    // 0..3 back-rank (0) to center (3)
}

export interface SquareInfo {
  id: SquareId;
  coord: Coord;
  isLight: boolean;
  /** 4 polygon corners in SVG space (centered at 0,0) */
  points: [number, number][];
  /** Centroid in SVG space */
  center: [number, number];
  /** Approximate visual radius for sizing piece SVGs */
  cellSize: number;
}

export interface Move {
  from: SquareId;
  to: SquareId;
  piece: PieceType;
  owner: PlayerColor;
  captured?: Piece;
  enPassantCaptureSq?: SquareId;
  promotion?: Exclude<PieceType, 'king' | 'pawn'>;
  castling?: 'kingside' | 'queenside';
  castlingRookFrom?: SquareId;
  isDoublePawnPush?: boolean;
}

export interface EnPassantState {
  targetSq: SquareId;     // square the pawn skipped over
  victimSq: SquareId;     // square where the double-pushed pawn sits
  pawnOwner: PlayerColor; // expires when turn returns to pawnOwner
}

export interface MoveRecord {
  ply: number;
  turnNumber: number;
  owner: PlayerColor;
  from: SquareId;
  to: SquareId;
  piece: PieceType;
  notation: string;
  captured?: Piece;
  promotion?: Exclude<PieceType, 'king' | 'pawn'>;
  castling?: 'kingside' | 'queenside';
  isCheck: boolean;
  isCheckmate: boolean;
  eliminatedPlayer?: PlayerColor;
}

export type PlayerStatus = 'active' | 'checkmated' | 'stalemated' | 'resigned' | 'flagged';

export interface GameState {
  gameMode: GameModeId;
  board: Record<SquareId, Piece | null>;
  turn: PlayerColor;
  activePlayers: Record<PlayerColor, boolean>;
  playerStatus: Record<PlayerColor, PlayerStatus>;
  inCheck: Record<PlayerColor, boolean>;
  enPassant: EnPassantState | null;
  history: MoveRecord[];
  capturedBy: Record<PlayerColor, Piece[]>;
  halfMoveClock: number;
  winner: PlayerColor | 'draw' | null;
  endReason: string | null;
  lastMove: { from: SquareId; to: SquareId; owner: PlayerColor } | null;
}
