import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyMove,
  createInitialGameState,
  eliminatePlayer,
  getLegalMovesForSquare,
  getMaterialScore,
} from './game/engine';
import { chooseBotMove } from './game/ai';
import { BOARD_THEMES, PLAYERS } from './game/geometry';
import {
  PeerSession,
  generateRoomCode,
  normalizeRoomCode,
  type ClockMap,
  type LobbySnapshot,
  type OnlineSeats,
  type PeerInboundMessage,
} from './game/peer';
import { chessAudio } from './game/sound';
import type {
  BoardThemeId,
  BotDifficulty,
  GameModeId,
  GameState,
  Move,
  PlayerColor,
  PlayerConfig,
  SeatControl,
  SquareId,
  TimeControlId,
} from './game/types';
import { HexBoard } from './components/HexBoard';
import { PlayerCard } from './components/PlayerCard';
import { GameDock } from './components/GameDock';
import { GameOverModal, PauseModal } from './components/GameModals';
import { TitleScreen } from './components/TitleScreen';
import { createInitialClocks, getTimeControlOption } from './game/timeControls';

type ScreenPhase = 'title' | 'playing' | 'paused' | 'gameover';

const DEFAULT_LOCAL_SEATS: Record<PlayerColor, PlayerConfig> = {
  white: { color: 'white', name: 'White', control: 'human' },
  red: { color: 'red', name: 'Red Bot', control: 'club' },
  black: { color: 'black', name: 'Black Bot', control: 'club' },
};

const THEME_ORDER: BoardThemeId[] = ['classic', 'walnut', 'slate'];

function rotationForPlayer(color: PlayerColor): number {
  if (color === 'white') return 0;
  if (color === 'red') return 120;
  return 240;
}

function seatsAtRotation(rotationDeg: number): {
  topLeft: PlayerColor;
  topRight: PlayerColor;
  bottom: PlayerColor;
} {
  const norm = ((rotationDeg % 360) + 360) % 360;
  if (norm === 120) {
    return { topLeft: 'white', topRight: 'black', bottom: 'red' };
  }
  if (norm === 240) {
    return { topLeft: 'red', topRight: 'white', bottom: 'black' };
  }
  return { topLeft: 'black', topRight: 'red', bottom: 'white' };
}

export default function App() {
  const [phase, setPhase] = useState<ScreenPhase>('title');
  const [playMode, setPlayMode] = useState<'local' | 'online'>('local');
  const [themeId, setThemeId] = useState<BoardThemeId>(() => {
    try {
      const saved = localStorage.getItem('trichess_theme') as BoardThemeId | null;
      return saved && BOARD_THEMES[saved] ? saved : 'classic';
    } catch {
      return 'classic';
    }
  });
  const [gameMode, setGameMode] = useState<GameModeId>('standard');
  const [timeControl, setTimeControl] = useState<TimeControlId>('rapid10');
  const [localSeats, setLocalSeats] = useState<Record<PlayerColor, PlayerConfig>>(DEFAULT_LOCAL_SEATS);

  const [gameState, setGameState] = useState<GameState>(() => createInitialGameState('standard'));
  const [clocks, setClocks] = useState<ClockMap>(() => createInitialClocks('rapid10'));
  const [undoStack, setUndoStack] = useState<{ state: GameState; clocks: ClockMap }[]>([]);

  const [selectedSq, setSelectedSq] = useState<SquareId | null>(null);
  const [rotationDeg, setRotationDeg] = useState<number>(0);
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [showMoveHints, setShowMoveHints] = useState<boolean>(true);
  const [muted, setMuted] = useState<boolean>(() => chessAudio.isMuted());

  // Online PeerJS State
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return localStorage.getItem('trichess_name') || 'Player';
    } catch {
      return 'Player';
    }
  });
  const [onlineRole, setOnlineRole] = useState<'none' | 'host' | 'guest'>('none');
  const [roomCodeInput, setRoomCodeInput] = useState<string>('');
  const [peerStatus, setPeerStatus] = useState<'idle' | 'connecting' | 'ready' | 'error'>('idle');
  const [peerStatusDetail, setPeerStatusDetail] = useState<string>('');
  const [lobby, setLobby] = useState<LobbySnapshot | null>(null);
  const [myPeerId, setMyPeerId] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState<boolean>(false);

  const peerRef = useRef<PeerSession | null>(null);
  const lobbyRef = useRef<LobbySnapshot | null>(null);
  const gameStateRef = useRef<GameState>(gameState);
  const clocksRef = useRef<ClockMap>(clocks);
  const phaseRef = useRef<ScreenPhase>(phase);
  const lastSeqRef = useRef<number>(0);

  lobbyRef.current = lobby;
  gameStateRef.current = gameState;
  clocksRef.current = clocks;
  phaseRef.current = phase;

  // Sync body dataset state for testing & accessibility
  useEffect(() => {
    document.body.dataset.state = phase;
  }, [phase]);

  // Play sound for moves
  const playMoveAudio = useCallback((prev: GameState, next: GameState) => {
    if (next.winner !== null && prev.winner === null) {
      chessAudio.playGameEnd();
      return;
    }
    const lastRec = next.history[next.history.length - 1];
    if (!lastRec) return;
    if (lastRec.isCheck || lastRec.isCheckmate) {
      chessAudio.playCheck();
    } else if (lastRec.castling) {
      chessAudio.playCastle();
    } else if (lastRec.captured) {
      chessAudio.playCapture();
    } else {
      chessAudio.playMove();
    }
  }, []);

  // Start a local single-computer match
  const startLocalMatch = useCallback(
    (
      seatsOverride?: Record<PlayerColor, PlayerConfig>,
      tcOverride?: TimeControlId,
      modeOverride?: GameModeId
    ) => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      const seats = seatsOverride ?? localSeats;
      const tc = tcOverride ?? timeControl;
      const mode = modeOverride ?? gameMode;
      const fresh = createInitialGameState(mode);
      const freshClocks = createInitialClocks(tc);
      const humanCount = PLAYERS.filter((p) => seats[p].control === 'human').length;

      setGameState(fresh);
      setClocks(freshClocks);
      setUndoStack([]);
      setSelectedSq(null);
      setAutoRotate(humanCount >= 2);
      setRotationDeg(0);
      setPhase('playing');
    },
    [gameMode, localSeats, timeControl]
  );

  // URL params: ?autostart=1 or ?room=XXXX
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const room = params.get('room');
    if (room) {
      setPlayMode('online');
      setRoomCodeInput(normalizeRoomCode(room));
    } else if (params.get('autostart') === '1') {
      startLocalMatch(DEFAULT_LOCAL_SEATS, 'rapid10');
    }
  }, [startLocalMatch]);

  // Persist theme & player name
  const handleCycleTheme = useCallback(() => {
    setThemeId((prev) => {
      const idx = THEME_ORDER.indexOf(prev);
      const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
      try {
        localStorage.setItem('trichess_theme', next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    const next = chessAudio.toggleMute();
    setMuted(next);
  }, []);

  const handleChangePlayerName = useCallback((name: string) => {
    setPlayerName(name);
    try {
      localStorage.setItem('trichess_name', name);
    } catch {
      // ignore
    }
  }, []);

  const handleUpdateLocalSeat = useCallback(
    (color: PlayerColor, control: SeatControl, customName?: string) => {
      setLocalSeats((prev) => {
        const defaultName =
          control === 'human'
            ? color.charAt(0).toUpperCase() + color.slice(1)
            : `${color.charAt(0).toUpperCase() + color.slice(1)} Bot`;
        return {
          ...prev,
          [color]: {
            color,
            control,
            name: customName ?? defaultName,
          },
        };
      });
    },
    []
  );

  const handleApplyPreset = useCallback((preset: 'solo' | 'two_plus_bot' | 'pass_and_play') => {
    if (preset === 'solo') {
      setLocalSeats({
        white: { color: 'white', name: 'White', control: 'human' },
        red: { color: 'red', name: 'Red Bot', control: 'club' },
        black: { color: 'black', name: 'Black Bot', control: 'club' },
      });
    } else if (preset === 'two_plus_bot') {
      setLocalSeats({
        white: { color: 'white', name: 'White', control: 'human' },
        red: { color: 'red', name: 'Red', control: 'human' },
        black: { color: 'black', name: 'Black Bot', control: 'club' },
      });
    } else {
      setLocalSeats({
        white: { color: 'white', name: 'White', control: 'human' },
        red: { color: 'red', name: 'Red', control: 'human' },
        black: { color: 'black', name: 'Black', control: 'human' },
      });
    }
  }, []);

  // Determine which player color the local user owns in Online mode
  const myOnlineColor: PlayerColor | null = useMemo(() => {
    if (playMode !== 'online' || !lobby || !myPeerId) return null;
    for (const c of PLAYERS) {
      if (lobby.seats[c].mode === 'human' && lobby.seats[c].peerId === myPeerId) {
        return c;
      }
    }
    return null;
  }, [playMode, lobby, myPeerId]);

  // Broadcast lobby helper (Host only)
  const broadcastLobby = useCallback((nextLobby: LobbySnapshot) => {
    lobbyRef.current = nextLobby;
    setLobby(nextLobby);
    peerRef.current?.broadcast({ type: 'lobby_update', lobby: nextLobby });
  }, []);

  // Cleanup PeerJS on unmount or leave
  const handleLeaveRoom = useCallback(() => {
    peerRef.current?.destroy();
    peerRef.current = null;
    setOnlineRole('none');
    setLobby(null);
    lobbyRef.current = null;
    setMyPeerId(null);
    setPeerStatus('idle');
    setPeerStatusDetail('');
    lastSeqRef.current = 0;
  }, []);

  useEffect(() => {
    return () => {
      peerRef.current?.destroy();
    };
  }, []);

  const handlePeerMessage = useCallback(
    (msg: PeerInboundMessage, fromPeerId: string) => {
      if (peerRef.current?.role === 'host') {
        const curLobby = lobbyRef.current;
        if (!curLobby) return;

        if (msg.type === 'hello') {
          const cleanName = (msg.name || 'Guest').trim().slice(0, 20) || 'Guest';
          const nextSeats: OnlineSeats = {
            white: { ...curLobby.seats.white },
            red: { ...curLobby.seats.red },
            black: { ...curLobby.seats.black },
          };

          // Reconnect check or assign first open human seat
          let assigned: PlayerColor | null = null;
          for (const c of PLAYERS) {
            if (nextSeats[c].peerId === fromPeerId) {
              assigned = c;
              break;
            }
          }
          if (!assigned) {
            for (const c of PLAYERS) {
              if (nextSeats[c].mode === 'human' && !nextSeats[c].peerId) {
                assigned = c;
                break;
              }
            }
          }
          if (assigned) {
            nextSeats[assigned] = {
              ...nextSeats[assigned],
              peerId: fromPeerId,
              name: cleanName,
              connected: true,
            };
          }

          const nextLobby: LobbySnapshot = { ...curLobby, seats: nextSeats };
          broadcastLobby(nextLobby);

          if (curLobby.matchStarted) {
            peerRef.current.sendToPeer(fromPeerId, {
              type: 'match_start',
              lobby: nextLobby,
              gameState: gameStateRef.current,
              clocks: clocksRef.current,
            });
          }
          return;
        }

        if (msg.type === 'claim_seat' && !curLobby.matchStarted) {
          const targetSeat = curLobby.seats[msg.color];
          if (targetSeat.mode === 'human' && !targetSeat.peerId) {
            const nextSeats: OnlineSeats = {
              white: { ...curLobby.seats.white },
              red: { ...curLobby.seats.red },
              black: { ...curLobby.seats.black },
            };
            for (const c of PLAYERS) {
              if (nextSeats[c].peerId === fromPeerId) {
                nextSeats[c].peerId = null;
                nextSeats[c].name = 'Open Seat';
                nextSeats[c].connected = false;
              }
            }
            nextSeats[msg.color] = {
              ...nextSeats[msg.color],
              peerId: fromPeerId,
              name: (msg.name || 'Guest').trim().slice(0, 20) || 'Guest',
              connected: true,
            };
            broadcastLobby({ ...curLobby, seats: nextSeats });
          }
          return;
        }

        if (msg.type === 'move_intent' && curLobby.matchStarted) {
          const curState = gameStateRef.current;
          if (curState.winner !== null) return;
          const activeSeat = curLobby.seats[curState.turn];
          if (activeSeat.mode !== 'human' || activeSeat.peerId !== fromPeerId) return;

          const legal = getLegalMovesForSquare(curState, msg.from);
          const matched = legal.find(
            (m) =>
              m.to === msg.to &&
              (msg.promotion ? m.promotion === msg.promotion : !m.promotion || m.promotion === 'queen')
          );
          if (!matched) return;

          const tcOpt = getTimeControlOption(curLobby.timeControl);
          const nextClocks = { ...clocksRef.current };
          if (tcOpt.initialMs > 0) {
            nextClocks[curState.turn] += tcOpt.incrementMs;
          }
          const nextState = applyMove(curState, matched);
          const nextSeq = curLobby.seq + 1;
          const nextLobby = { ...curLobby, seq: nextSeq };
          lobbyRef.current = nextLobby;
          setLobby(nextLobby);
          setGameState(nextState);
          setClocks(nextClocks);
          setSelectedSq(null);
          playMoveAudio(curState, nextState);
          if (nextState.winner !== null) setPhase('gameover');

          peerRef.current.broadcast({
            type: 'state_sync',
            gameState: nextState,
            clocks: nextClocks,
            seq: nextSeq,
          });
          return;
        }

        if (msg.type === 'resign_intent' && curLobby.matchStarted) {
          const curState = gameStateRef.current;
          const seat = curLobby.seats[msg.color];
          if (seat.mode !== 'human' || seat.peerId !== fromPeerId) return;
          const nextState = eliminatePlayer(curState, msg.color, 'resigned');
          const nextSeq = curLobby.seq + 1;
          const nextLobby = { ...curLobby, seq: nextSeq };
          lobbyRef.current = nextLobby;
          setLobby(nextLobby);
          setGameState(nextState);
          setSelectedSq(null);
          chessAudio.playGameEnd();
          if (nextState.winner !== null) setPhase('gameover');

          peerRef.current.broadcast({
            type: 'state_sync',
            gameState: nextState,
            clocks: clocksRef.current,
            seq: nextSeq,
          });
        }
        return;
      }

      // Guest message handling
      if (msg.type === 'lobby_update') {
        setLobby(msg.lobby);
        lobbyRef.current = msg.lobby;
        setTimeControl(msg.lobby.timeControl);
        setGameMode(msg.lobby.gameMode);
        return;
      }

      if (msg.type === 'match_start') {
        lastSeqRef.current = msg.lobby.seq;
        setLobby(msg.lobby);
        lobbyRef.current = msg.lobby;
        setTimeControl(msg.lobby.timeControl);
        setGameMode(msg.lobby.gameMode);
        setGameState(msg.gameState);
        setClocks(msg.clocks);
        setSelectedSq(null);

        const peerId = peerRef.current?.myPeerId;
        if (peerId) {
          for (const c of PLAYERS) {
            if (msg.lobby.seats[c].peerId === peerId) {
              setRotationDeg(rotationForPlayer(c));
              break;
            }
          }
        }
        setPhase('playing');
        return;
      }

      if (msg.type === 'state_sync') {
        if (msg.seq <= lastSeqRef.current) return;
        lastSeqRef.current = msg.seq;
        const prev = gameStateRef.current;
        setGameState(msg.gameState);
        setClocks(msg.clocks);
        setSelectedSq(null);
        playMoveAudio(prev, msg.gameState);
        if (msg.gameState.winner !== null) {
          setPhase('gameover');
        }
      }
    },
    [broadcastLobby, playMoveAudio]
  );

  const handleHostRoom = useCallback(() => {
    const code = generateRoomCode();
    setRoomCodeInput(code);
    setOnlineRole('host');

    const session = new PeerSession({
      onStatus: (st, detail) => {
        setPeerStatus(st);
        setPeerStatusDetail(detail || '');
      },
      onPeerOpen: (id) => {
        setMyPeerId(id);
        const cleanName = playerName.trim() || 'Host';
        const initialSeats: OnlineSeats = {
          white: {
            color: 'white',
            mode: 'human',
            botDifficulty: 'club',
            peerId: id,
            name: cleanName,
            connected: true,
          },
          red: {
            color: 'red',
            mode: 'human',
            botDifficulty: 'club',
            peerId: null,
            name: 'Open Seat',
            connected: false,
          },
          black: {
            color: 'black',
            mode: 'bot',
            botDifficulty: 'club',
            peerId: null,
            name: 'Black Bot',
            connected: false,
          },
        };
        const snap: LobbySnapshot = {
          roomCode: code,
          hostPeerId: id,
          seats: initialSeats,
          timeControl,
          gameMode,
          matchStarted: false,
          seq: 0,
        };
        lobbyRef.current = snap;
        setLobby(snap);
      },
      onGuestDisconnect: (peerId) => {
        const cur = lobbyRef.current;
        if (!cur) return;
        const nextSeats: OnlineSeats = {
          white: { ...cur.seats.white },
          red: { ...cur.seats.red },
          black: { ...cur.seats.black },
        };
        for (const c of PLAYERS) {
          if (nextSeats[c].peerId === peerId) {
            if (cur.matchStarted) {
              nextSeats[c].connected = false;
            } else {
              nextSeats[c].peerId = null;
              nextSeats[c].name = 'Open Seat';
              nextSeats[c].connected = false;
            }
          }
        }
        broadcastLobby({ ...cur, seats: nextSeats });
      },
      onMessage: (msg, fromPeerId) => handlePeerMessage(msg, fromPeerId),
    });

    peerRef.current = session;
    session.hostRoom(code);
  }, [broadcastLobby, gameMode, handlePeerMessage, playerName, timeControl]);

  const handleJoinRoom = useCallback(() => {
    const clean = normalizeRoomCode(roomCodeInput);
    if (!clean) return;
    setRoomCodeInput(clean);
    setOnlineRole('guest');

    const session = new PeerSession({
      onStatus: (st, detail) => {
        setPeerStatus(st);
        setPeerStatusDetail(detail || '');
      },
      onPeerOpen: (id) => {
        setMyPeerId(id);
      },
      onMessage: (msg, fromPeerId) => handlePeerMessage(msg, fromPeerId),
    });

    peerRef.current = session;
    session.joinRoom(clean, playerName.trim() || 'Guest');
  }, [handlePeerMessage, playerName, roomCodeInput]);

  const handleCopyInvite = useCallback(() => {
    const code = lobby?.roomCode || normalizeRoomCode(roomCodeInput);
    if (!code) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${code}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 1800);
  }, [lobby?.roomCode, roomCodeInput]);

  const handleHostToggleSeatMode = useCallback(
    (color: PlayerColor, mode: 'human' | 'bot', diff: BotDifficulty = 'club') => {
      const cur = lobbyRef.current;
      if (!cur || onlineRole !== 'host') return;
      const nextSeats: OnlineSeats = {
        white: { ...cur.seats.white },
        red: { ...cur.seats.red },
        black: { ...cur.seats.black },
      };
      if (mode === 'bot') {
        nextSeats[color] = {
          color,
          mode: 'bot',
          botDifficulty: diff,
          peerId: null,
          name: `${color.charAt(0).toUpperCase() + color.slice(1)} Bot`,
          connected: true,
        };
      } else {
        nextSeats[color] = {
          color,
          mode: 'human',
          botDifficulty: 'club',
          peerId: null,
          name: 'Open Seat',
          connected: false,
        };
      }
      broadcastLobby({ ...cur, seats: nextSeats });
    },
    [broadcastLobby, onlineRole]
  );

  const handleChangeTimeControl = useCallback(
    (tc: TimeControlId) => {
      setTimeControl(tc);
      if (onlineRole === 'host' && lobbyRef.current && !lobbyRef.current.matchStarted) {
        broadcastLobby({ ...lobbyRef.current, timeControl: tc });
      }
    },
    [broadcastLobby, onlineRole]
  );

  const handleChangeGameMode = useCallback(
    (mode: GameModeId) => {
      setGameMode(mode);
      if (phaseRef.current === 'title') {
        setGameState(createInitialGameState(mode));
      }
      if (onlineRole === 'host' && lobbyRef.current && !lobbyRef.current.matchStarted) {
        broadcastLobby({ ...lobbyRef.current, gameMode: mode });
      }
    },
    [broadcastLobby, onlineRole]
  );

  const handleStartOnlineMatch = useCallback(() => {
    const cur = lobbyRef.current;
    if (!cur || onlineRole !== 'host') return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    const fresh = createInitialGameState(cur.gameMode);
    const freshClocks = createInitialClocks(cur.timeControl);
    const nextLobby: LobbySnapshot = {
      ...cur,
      matchStarted: true,
      seq: cur.seq + 1,
    };
    lobbyRef.current = nextLobby;
    setLobby(nextLobby);
    lastSeqRef.current = nextLobby.seq;
    setGameState(fresh);
    setClocks(freshClocks);
    setSelectedSq(null);
    setAutoRotate(false);

    const peerId = peerRef.current?.myPeerId;
    if (peerId) {
      for (const c of PLAYERS) {
        if (nextLobby.seats[c].peerId === peerId) {
          setRotationDeg(rotationForPlayer(c));
          break;
        }
      }
    }
    setPhase('playing');

    peerRef.current?.broadcast({
      type: 'match_start',
      lobby: nextLobby,
      gameState: fresh,
      clocks: freshClocks,
    });
  }, [onlineRole]);

  // Execute a legal move (local OR host/guest online)
  const handleExecuteMove = useCallback(
    (move: Move) => {
      if (phaseRef.current !== 'playing' || gameStateRef.current.winner !== null) return;

      if (playMode === 'online') {
        const curLobby = lobbyRef.current;
        if (!curLobby) return;

        if (onlineRole === 'guest') {
          peerRef.current?.sendToHost({
            type: 'move_intent',
            from: move.from,
            to: move.to,
            promotion: move.promotion,
          });
          setSelectedSq(null);
          return;
        }

        // Host executes move locally & broadcasts
        const prev = gameStateRef.current;
        const tcOpt = getTimeControlOption(curLobby.timeControl);
        const nextClocks = { ...clocksRef.current };
        if (tcOpt.initialMs > 0) {
          nextClocks[prev.turn] += tcOpt.incrementMs;
        }
        const next = applyMove(prev, move);
        const nextSeq = curLobby.seq + 1;
        const nextLobby = { ...curLobby, seq: nextSeq };

        lobbyRef.current = nextLobby;
        setLobby(nextLobby);
        setGameState(next);
        setClocks(nextClocks);
        setSelectedSq(null);
        playMoveAudio(prev, next);
        if (next.winner !== null) setPhase('gameover');

        peerRef.current?.broadcast({
          type: 'state_sync',
          gameState: next,
          clocks: nextClocks,
          seq: nextSeq,
        });
        return;
      }

      // Single Computer mode
      const prev = gameStateRef.current;
      const prevClocks = clocksRef.current;
      const tcOpt = getTimeControlOption(timeControl);
      const nextClocks = { ...prevClocks };
      if (tcOpt.initialMs > 0) {
        nextClocks[prev.turn] += tcOpt.incrementMs;
      }

      const next = applyMove(prev, move);
      setUndoStack((s) => [...s, { state: prev, clocks: prevClocks }]);
      setGameState(next);
      setClocks(nextClocks);
      setSelectedSq(null);
      playMoveAudio(prev, next);

      if (next.winner !== null) {
        setPhase('gameover');
      } else if (autoRotate && localSeats[next.turn].control === 'human') {
        setRotationDeg(rotationForPlayer(next.turn));
      }
    },
    [autoRotate, localSeats, onlineRole, playMode, playMoveAudio, timeControl]
  );

  // Bot turn runner (runs in Local mode OR as Host in Online mode)
  useEffect(() => {
    if (phase !== 'playing' || gameState.winner !== null) return;

    let botDiff: BotDifficulty | null = null;
    if (playMode === 'local') {
      const cfg = localSeats[gameState.turn];
      if (cfg.control !== 'human') botDiff = cfg.control;
    } else if (playMode === 'online' && onlineRole === 'host' && lobby) {
      const seat = lobby.seats[gameState.turn];
      if (seat.mode === 'bot') botDiff = seat.botDifficulty;
    }

    if (!botDiff) return;

    const timer = window.setTimeout(() => {
      if (phaseRef.current !== 'playing') return;
      const current = gameStateRef.current;
      if (current.winner !== null) return;
      const move = chooseBotMove(current, botDiff!);
      if (move) {
        handleExecuteMove(move);
      }
    }, 520);

    return () => window.clearTimeout(timer);
  }, [gameState, handleExecuteMove, lobby, localSeats, onlineRole, phase, playMode]);

  // 100ms-accurate chess clock ticker (Local mode + Online Host)
  useEffect(() => {
    if (phase !== 'playing' || gameState.winner !== null) return;
    const activeTc = playMode === 'online' && lobby ? lobby.timeControl : timeControl;
    if (activeTc === 'unlimited') return;
    if (playMode === 'online' && onlineRole === 'guest') return;

    let lastTick = performance.now();
    const interval = window.setInterval(() => {
      const now = performance.now();
      const dt = now - lastTick;
      lastTick = now;

      const curState = gameStateRef.current;
      if (curState.winner !== null || phaseRef.current !== 'playing') return;

      const turn = curState.turn;
      const nextMs = Math.max(0, clocksRef.current[turn] - dt);
      const nextClocks = { ...clocksRef.current, [turn]: nextMs };
      clocksRef.current = nextClocks;
      setClocks(nextClocks);

      if (nextMs <= 0) {
        const nextState = eliminatePlayer(curState, turn, 'flagged');
        setGameState(nextState);
        setSelectedSq(null);
        chessAudio.playGameEnd();
        if (nextState.winner !== null) setPhase('gameover');

        if (playMode === 'online' && onlineRole === 'host' && lobbyRef.current) {
          const nextSeq = lobbyRef.current.seq + 1;
          lobbyRef.current = { ...lobbyRef.current, seq: nextSeq };
          setLobby(lobbyRef.current);
          peerRef.current?.broadcast({
            type: 'state_sync',
            gameState: nextState,
            clocks: nextClocks,
            seq: nextSeq,
          });
        }
      }
    }, 100);

    return () => window.clearInterval(interval);
  }, [gameState.winner, lobby, onlineRole, phase, playMode, timeControl]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (phaseRef.current === 'title') {
        if (e.key === 'Enter' || e.key === ' ') {
          if (playMode === 'local') {
            e.preventDefault();
            startLocalMatch();
          } else if (onlineRole === 'host') {
            e.preventDefault();
            handleStartOnlineMatch();
          }
        }
        return;
      }

      if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
        if (phaseRef.current === 'playing' && playMode === 'local') {
          e.preventDefault();
          setPhase('paused');
        } else if (phaseRef.current === 'paused') {
          e.preventDefault();
          setPhase('playing');
        }
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        handleToggleMute();
      } else if (e.key.toLowerCase() === 'r' && phaseRef.current === 'playing') {
        if (playMode === 'local') {
          e.preventDefault();
          startLocalMatch();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleStartOnlineMatch, handleToggleMute, onlineRole, playMode, startLocalMatch]);

  // Allowed interactive colors & interaction check
  const allowedColors: PlayerColor[] = useMemo(() => {
    if (playMode === 'online') {
      return myOnlineColor ? [myOnlineColor] : [];
    }
    return PLAYERS.filter((c) => localSeats[c].control === 'human');
  }, [localSeats, myOnlineColor, playMode]);

  const canInteract = useMemo(() => {
    if (phase !== 'playing' || gameState.winner !== null) return false;
    return allowedColors.includes(gameState.turn);
  }, [allowedColors, gameState.turn, gameState.winner, phase]);

  const legalMovesForSelected = useMemo(() => {
    if (!selectedSq || !canInteract) return [];
    return getLegalMovesForSquare(gameState, selectedSq);
  }, [canInteract, gameState, selectedSq]);

  const handleSelectSquare = useCallback(
    (sqId: SquareId) => {
      if (!canInteract) return;
      const p = gameState.board[sqId];
      if (p && p.owner === gameState.turn && allowedColors.includes(p.owner)) {
        setSelectedSq((prev) => (prev === sqId ? null : sqId));
      } else {
        setSelectedSq(null);
      }
    },
    [allowedColors, canInteract, gameState.board, gameState.turn]
  );

  const handleUndo = useCallback(() => {
    if (playMode !== 'local' || undoStack.length === 0) return;
    // Pop back until the turn belongs to a human player (or stack empty)
    let idx = undoStack.length - 1;
    while (idx > 0 && localSeats[undoStack[idx].state.turn].control !== 'human') {
      idx--;
    }
    const target = undoStack[idx];
    setGameState(target.state);
    setClocks(target.clocks);
    setUndoStack(undoStack.slice(0, idx));
    setSelectedSq(null);
    if (autoRotate && localSeats[target.state.turn].control === 'human') {
      setRotationDeg(rotationForPlayer(target.state.turn));
    }
  }, [autoRotate, localSeats, playMode, undoStack]);

  const handleResign = useCallback(() => {
    if (phase !== 'playing' || gameState.winner !== null) return;

    if (playMode === 'online') {
      if (!myOnlineColor || !gameState.activePlayers[myOnlineColor]) return;
      if (onlineRole === 'guest') {
        peerRef.current?.sendToHost({ type: 'resign_intent', color: myOnlineColor });
        return;
      }
      if (onlineRole === 'host' && lobbyRef.current) {
        const nextState = eliminatePlayer(gameState, myOnlineColor, 'resigned');
        const nextSeq = lobbyRef.current.seq + 1;
        lobbyRef.current = { ...lobbyRef.current, seq: nextSeq };
        setLobby(lobbyRef.current);
        setGameState(nextState);
        setSelectedSq(null);
        chessAudio.playGameEnd();
        if (nextState.winner !== null) setPhase('gameover');
        peerRef.current?.broadcast({
          type: 'state_sync',
          gameState: nextState,
          clocks,
          seq: nextSeq,
        });
      }
      return;
    }

    // Local mode: resign the currently active human (or current turn if human)
    const target = allowedColors.includes(gameState.turn)
      ? gameState.turn
      : allowedColors.find((c) => gameState.activePlayers[c]);
    if (!target) return;
    const nextState = eliminatePlayer(gameState, target, 'resigned');
    setGameState(nextState);
    setSelectedSq(null);
    chessAudio.playGameEnd();
    if (nextState.winner !== null) setPhase('gameover');
  }, [allowedColors, clocks, gameState, myOnlineColor, onlineRole, phase, playMode]);

  const handleExitToTitle = useCallback(() => {
    setPhase('title');
    setSelectedSq(null);
  }, []);

  // Compute material leads relative to lowest active player
  const materialScores = useMemo(() => {
    const raw: Record<PlayerColor, number> = {
      white: gameState.activePlayers.white ? getMaterialScore(gameState.board, 'white') : 0,
      red: gameState.activePlayers.red ? getMaterialScore(gameState.board, 'red') : 0,
      black: gameState.activePlayers.black ? getMaterialScore(gameState.board, 'black') : 0,
    };
    const activeVals = PLAYERS.filter((p) => gameState.activePlayers[p]).map((p) => raw[p]);
    const minVal = activeVals.length > 0 ? Math.min(...activeVals) : 0;
    return {
      white: Math.max(0, raw.white - minVal),
      red: Math.max(0, raw.red - minVal),
      black: Math.max(0, raw.black - minVal),
    };
  }, [gameState.activePlayers, gameState.board]);

  const playerNames: Record<PlayerColor, string> = useMemo(() => {
    if (playMode === 'online' && lobby) {
      return {
        white: lobby.seats.white.name,
        red: lobby.seats.red.name,
        black: lobby.seats.black.name,
      };
    }
    return {
      white: localSeats.white.name,
      red: localSeats.red.name,
      black: localSeats.black.name,
    };
  }, [lobby, localSeats, playMode]);

  const seatSubtitle = (color: PlayerColor): string => {
    const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
    if (playMode === 'online' && lobby) {
      const s = lobby.seats[color];
      return s.mode === 'bot' ? `Bot · ${cap(s.botDifficulty)}` : 'Player';
    }
    const c = localSeats[color].control;
    return c === 'human' ? 'Human' : `Bot · ${cap(c)}`;
  };

  if (phase === 'title') {
    return (
      <TitleScreen
        previewState={gameState}
        themeId={themeId}
        playMode={playMode}
        onChangePlayMode={setPlayMode}
        gameMode={gameMode}
        onChangeGameMode={handleChangeGameMode}
        localSeats={localSeats}
        onUpdateLocalSeat={handleUpdateLocalSeat}
        onApplyPreset={handleApplyPreset}
        timeControl={timeControl}
        onChangeTimeControl={handleChangeTimeControl}
        onStartLocal={() => startLocalMatch()}
        playerName={playerName}
        onChangePlayerName={handleChangePlayerName}
        onlineRole={onlineRole}
        roomCodeInput={roomCodeInput}
        onChangeRoomCodeInput={setRoomCodeInput}
        peerStatus={peerStatus}
        peerStatusDetail={peerStatusDetail}
        lobby={lobby}
        myPeerId={myPeerId}
        copiedInvite={copiedInvite}
        onHostRoom={handleHostRoom}
        onJoinRoom={handleJoinRoom}
        onLeaveRoom={handleLeaveRoom}
        onCopyInvite={handleCopyInvite}
        onHostToggleSeatMode={handleHostToggleSeatMode}
        onClaimSeat={(color) => {
          peerRef.current?.sendToHost({
            type: 'claim_seat',
            color,
            name: playerName.trim() || 'Guest',
          });
        }}
        onStartOnlineMatch={handleStartOnlineMatch}
      />
    );
  }

  const activeTc = playMode === 'online' && lobby ? lobby.timeControl : timeControl;
  const activeTcOpt = getTimeControlOption(activeTc);
  const unlimitedTime = activeTc === 'unlimited';
  const oriented = seatsAtRotation(rotationDeg);
  const humanCountLocal = PLAYERS.filter((c) => localSeats[c].control === 'human').length;
  const isBotTurn =
    gameState.winner === null &&
    (playMode === 'local'
      ? localSeats[gameState.turn].control !== 'human'
      : Boolean(lobby && lobby.seats[gameState.turn].mode === 'bot'));

  const renderSeatCard = (color: PlayerColor, compact = false) => (
    <PlayerCard
      key={color}
      color={color}
      name={playerNames[color]}
      subtitle={seatSubtitle(color)}
      isTurn={gameState.turn === color && gameState.winner === null}
      isActive={gameState.activePlayers[color]}
      status={gameState.playerStatus[color]}
      inCheck={gameState.inCheck[color]}
      clockMs={clocks[color]}
      unlimitedTime={unlimitedTime}
      capturedPieces={gameState.capturedBy[color]}
      materialAdvantage={materialScores[color]}
      isLocalYou={playMode === 'online' && myOnlineColor === color}
      connectionState={
        playMode === 'online' && lobby && lobby.seats[color].mode === 'human'
          ? lobby.seats[color].connected
            ? 'connected'
            : 'offline'
          : undefined
      }
      compact={compact}
    />
  );

  return (
    <div className="min-h-dvh lg:h-dvh w-full bg-[#302E2B] flex flex-col lg:overflow-hidden">
      <div className="flex-1 w-full max-w-[1440px] mx-auto p-3 sm:p-4 lg:p-5 flex flex-col lg:flex-row gap-4 lg:gap-5 min-h-0">
        {/* Main Playfield Column: Perimeter Player Cards + Centered Hexagonal Board */}
        <div className="flex-1 flex flex-col justify-between gap-2.5 min-h-0">
          {/* Top Perimeter Seat Pair */}
          <div className="grid grid-cols-2 gap-2 sm:gap-2.5 shrink-0">
            {renderSeatCard(oriented.topLeft, true)}
            {renderSeatCard(oriented.topRight, true)}
          </div>

          {/* Center Hexagonal Chess Board */}
          <div className="flex-1 min-h-[340px] flex items-center justify-center">
            <div className="w-full h-full max-w-[min(100%,660px)] max-h-[min(100%,660px)] aspect-square">
              <HexBoard
                gameState={gameState}
                themeId={themeId}
                rotationDeg={rotationDeg}
                selectedSq={selectedSq}
                legalMoves={legalMovesForSelected}
                canInteract={canInteract}
                allowedColors={allowedColors}
                showMoveHints={showMoveHints}
                onSelectSquare={handleSelectSquare}
                onExecuteMove={handleExecuteMove}
              />
            </div>
          </div>

          {/* Bottom Perimeter Seat (Player's perspective) */}
          <div className="w-full max-w-[460px] mx-auto shrink-0">
            {renderSeatCard(oriented.bottom, true)}
          </div>
        </div>

        {/* Right Chess.com Game Dock */}
        <div className="w-full lg:w-[340px] xl:w-[365px] shrink-0 lg:h-full">
          <GameDock
            gameState={gameState}
            playerNames={playerNames}
            isBotTurn={isBotTurn}
            timeControlLabel={activeTcOpt.label}
            themeId={themeId}
            onCycleTheme={handleCycleTheme}
            onRotateBoard={() => setRotationDeg((d) => (d + 120) % 360)}
            autoRotate={autoRotate}
            onToggleAutoRotate={() => setAutoRotate((v) => !v)}
            showAutoRotate={playMode === 'local' && humanCountLocal >= 2}
            showMoveHints={showMoveHints}
            onToggleMoveHints={() => setShowMoveHints((v) => !v)}
            muted={muted}
            onToggleMute={handleToggleMute}
            onPause={() => setPhase('paused')}
            onUndo={handleUndo}
            canUndo={playMode === 'local' && undoStack.length > 0 && gameState.winner === null}
            onResign={handleResign}
            canResign={
              gameState.winner === null &&
              (playMode === 'local'
                ? allowedColors.some((c) => gameState.activePlayers[c])
                : Boolean(myOnlineColor && gameState.activePlayers[myOnlineColor]))
            }
            onlineRoomCode={playMode === 'online' ? lobby?.roomCode ?? null : null}
            copiedInvite={copiedInvite}
            onCopyInvite={handleCopyInvite}
          />
        </div>
      </div>

      {/* Pause Modal */}
      {phase === 'paused' && (
        <PauseModal
          onResume={() => setPhase('playing')}
          onRestart={() => {
            if (playMode === 'online') {
              handleStartOnlineMatch();
            } else {
              startLocalMatch();
            }
          }}
          onExitToTitle={handleExitToTitle}
        />
      )}

      {/* Victory / Draw Modal */}
      {phase === 'gameover' && (
        <GameOverModal
          gameState={gameState}
          playerNames={playerNames}
          canRestart={playMode === 'local' || onlineRole === 'host'}
          onPlayAgain={() => {
            if (playMode === 'online') {
              handleStartOnlineMatch();
            } else {
              startLocalMatch();
            }
          }}
          onExitToTitle={handleExitToTitle}
        />
      )}
    </div>
  );
}
