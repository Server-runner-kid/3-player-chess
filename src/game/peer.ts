import Peer, { type DataConnection } from 'peerjs';
import type {
  BotDifficulty,
  GameModeId,
  GameState,
  PieceType,
  PlayerColor,
  SquareId,
  TimeControlId,
} from './types';

export interface OnlineSeatInfo {
  color: PlayerColor;
  mode: 'human' | 'bot';
  botDifficulty: BotDifficulty;
  peerId: string | null;
  name: string;
  connected: boolean;
}

export type OnlineSeats = Record<PlayerColor, OnlineSeatInfo>;

export type ClockMap = Record<PlayerColor, number>;

export interface LobbySnapshot {
  roomCode: string;
  hostPeerId: string;
  seats: OnlineSeats;
  timeControl: TimeControlId;
  gameMode: GameModeId;
  matchStarted: boolean;
  seq: number;
}

export type PeerInboundMessage =
  | { type: 'hello'; name: string; preferredColor?: PlayerColor }
  | { type: 'claim_seat'; color: PlayerColor; name: string }
  | { type: 'move_intent'; from: SquareId; to: SquareId; promotion?: Exclude<PieceType, 'king' | 'pawn'> }
  | { type: 'resign_intent'; color: PlayerColor }
  | { type: 'lobby_update'; lobby: LobbySnapshot }
  | {
      type: 'match_start';
      lobby: LobbySnapshot;
      gameState: GameState;
      clocks: ClockMap;
    }
  | {
      type: 'state_sync';
      gameState: GameState;
      clocks: ClockMap;
      seq: number;
    }
  | { type: 'room_error'; message: string };

const PEER_PREFIX = 'trichess-v1-';

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 5; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

export function roomCodeToPeerId(code: string): string {
  return `${PEER_PREFIX}${normalizeRoomCode(code)}`;
}

const PEER_CONFIG = {
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ],
  },
};

export interface PeerCallbacks {
  onStatus: (status: 'idle' | 'connecting' | 'ready' | 'error', detail?: string) => void;
  onPeerOpen: (peerId: string) => void;
  onGuestConnect?: (conn: DataConnection) => void;
  onGuestDisconnect?: (peerId: string) => void;
  onMessage: (msg: PeerInboundMessage, fromPeerId: string, conn: DataConnection) => void;
}

export class PeerSession {
  private peer: Peer | null = null;
  private connections = new Map<string, DataConnection>();
  private hostConn: DataConnection | null = null;
  private callbacks: PeerCallbacks;
  public role: 'host' | 'guest' | null = null;
  public myPeerId: string | null = null;

  constructor(callbacks: PeerCallbacks) {
    this.callbacks = callbacks;
  }

  hostRoom(roomCode: string): void {
    this.destroy();
    this.role = 'host';
    this.callbacks.onStatus('connecting', 'Creating room...');
    const targetId = roomCodeToPeerId(roomCode);
    const peer = new Peer(targetId, PEER_CONFIG);
    this.peer = peer;

    peer.on('open', (id) => {
      this.myPeerId = id;
      this.callbacks.onStatus('ready', 'Room open');
      this.callbacks.onPeerOpen(id);
    });

    peer.on('connection', (conn) => {
      this.connections.set(conn.peer, conn);
      conn.on('open', () => {
        this.callbacks.onGuestConnect?.(conn);
      });
      conn.on('data', (raw) => {
        if (raw && typeof raw === 'object' && 'type' in raw) {
          this.callbacks.onMessage(raw as PeerInboundMessage, conn.peer, conn);
        }
      });
      conn.on('close', () => {
        this.connections.delete(conn.peer);
        this.callbacks.onGuestDisconnect?.(conn.peer);
      });
      conn.on('error', () => {
        this.connections.delete(conn.peer);
        this.callbacks.onGuestDisconnect?.(conn.peer);
      });
    });

    peer.on('error', (err) => {
      const msg =
        err.type === 'unavailable-id'
          ? 'That room code is already in use. Try generating a new code.'
          : err.message || 'PeerJS connection error';
      this.callbacks.onStatus('error', msg);
    });
  }

  joinRoom(roomCode: string, playerName: string): void {
    this.destroy();
    this.role = 'guest';
    const clean = normalizeRoomCode(roomCode);
    if (!clean) {
      this.callbacks.onStatus('error', 'Enter a valid room code.');
      return;
    }

    this.callbacks.onStatus('connecting', `Connecting to ${clean}...`);
    const peer = new Peer(PEER_CONFIG);
    this.peer = peer;

    peer.on('open', (id) => {
      this.myPeerId = id;
      this.callbacks.onPeerOpen(id);

      const hostId = roomCodeToPeerId(clean);
      const conn = peer.connect(hostId, { reliable: true });
      this.hostConn = conn;

      conn.on('open', () => {
        this.callbacks.onStatus('ready', `Connected to ${clean}`);
        this.sendToHost({ type: 'hello', name: playerName });
      });

      conn.on('data', (raw) => {
        if (raw && typeof raw === 'object' && 'type' in raw) {
          this.callbacks.onMessage(raw as PeerInboundMessage, conn.peer, conn);
        }
      });

      conn.on('close', () => {
        this.callbacks.onStatus('error', 'Disconnected from host.');
      });

      conn.on('error', () => {
        this.callbacks.onStatus('error', 'Failed to communicate with host.');
      });
    });

    peer.on('error', (err) => {
      const msg =
        err.type === 'peer-unavailable'
          ? `Room "${clean}" was not found. Make sure the host has the room open.`
          : err.message || 'Could not join room';
      this.callbacks.onStatus('error', msg);
    });
  }

  broadcast(msg: PeerInboundMessage): void {
    for (const conn of this.connections.values()) {
      if (conn.open) {
        conn.send(msg);
      }
    }
  }

  sendToPeer(peerId: string, msg: PeerInboundMessage): void {
    const conn = this.connections.get(peerId);
    if (conn && conn.open) {
      conn.send(msg);
    }
  }

  sendToHost(msg: PeerInboundMessage): void {
    if (this.hostConn && this.hostConn.open) {
      this.hostConn.send(msg);
    }
  }

  destroy(): void {
    for (const conn of this.connections.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.connections.clear();
    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {
        // ignore
      }
      this.hostConn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.role = null;
    this.myPeerId = null;
  }
}
