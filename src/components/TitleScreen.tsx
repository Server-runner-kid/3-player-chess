import React from 'react';
import { Check, Copy, Globe, Laptop, Play, Users } from 'lucide-react';
import type {
  BoardThemeId,
  BotDifficulty,
  GameModeId,
  GameState,
  PlayerColor,
  PlayerConfig,
  SeatControl,
  TimeControlId,
} from '../game/types';
import { TIME_CONTROLS, getTimeControlOption } from '../game/timeControls';
import type { LobbySnapshot } from '../game/peer';
import { PLAYERS } from '../game/geometry';
import { ChessPieceSvg } from './ChessPieces';
import { HexBoard } from './HexBoard';

export { TIME_CONTROLS };

export const GAME_MODES: { id: GameModeId; label: string; description: string }[] = [
  {
    id: 'standard',
    label: 'Standard',
    description: 'Classic 3-player elimination. Last king standing wins.',
  },
  {
    id: 'first_mate',
    label: 'First Mate',
    description: 'Sudden death — the first player to checkmate an opponent wins immediately.',
  },
  {
    id: 'king_of_hill',
    label: 'Rosette Hill',
    description: 'Win by checkmate or by guiding your King onto any of the 6 center squares.',
  },
  {
    id: 'tri960',
    label: 'TriChess 960',
    description: 'Symmetric shuffled back-rank pieces for fresh tactical openings.',
  },
];

export interface TitleScreenProps {
  previewState: GameState;
  themeId: BoardThemeId;
  playMode: 'local' | 'online';
  onChangePlayMode: (mode: 'local' | 'online') => void;
  gameMode: GameModeId;
  onChangeGameMode: (mode: GameModeId) => void;
  localSeats: Record<PlayerColor, PlayerConfig>;
  onUpdateLocalSeat: (color: PlayerColor, control: SeatControl, name?: string) => void;
  onApplyPreset: (preset: 'solo' | 'two_plus_bot' | 'pass_and_play') => void;
  timeControl: TimeControlId;
  onChangeTimeControl: (tc: TimeControlId) => void;
  onStartLocal: () => void;
  // Online PeerJS lobby props
  playerName: string;
  onChangePlayerName: (name: string) => void;
  onlineRole: 'none' | 'host' | 'guest';
  roomCodeInput: string;
  onChangeRoomCodeInput: (code: string) => void;
  peerStatus: 'idle' | 'connecting' | 'ready' | 'error';
  peerStatusDetail: string;
  lobby: LobbySnapshot | null;
  myPeerId: string | null;
  copiedInvite: boolean;
  onHostRoom: () => void;
  onJoinRoom: () => void;
  onLeaveRoom: () => void;
  onCopyInvite: () => void;
  onHostToggleSeatMode: (color: PlayerColor, mode: 'human' | 'bot', diff?: BotDifficulty) => void;
  onClaimSeat: (color: PlayerColor) => void;
  onStartOnlineMatch: () => void;
}

const SEAT_LABELS: Record<PlayerColor, { title: string }> = {
  white: { title: 'White' },
  red: { title: 'Red' },
  black: { title: 'Black' },
};

export const TitleScreen: React.FC<TitleScreenProps> = ({
  previewState,
  themeId,
  playMode,
  onChangePlayMode,
  gameMode,
  onChangeGameMode,
  localSeats,
  onUpdateLocalSeat,
  onApplyPreset,
  timeControl,
  onChangeTimeControl,
  onStartLocal,
  playerName,
  onChangePlayerName,
  onlineRole,
  roomCodeInput,
  onChangeRoomCodeInput,
  peerStatus,
  peerStatusDetail,
  lobby,
  myPeerId,
  copiedInvite,
  onHostRoom,
  onJoinRoom,
  onLeaveRoom,
  onCopyInvite,
  onHostToggleSeatMode,
  onClaimSeat,
  onStartOnlineMatch,
}) => {
  const isHost = onlineRole === 'host';
  const isGuest = onlineRole === 'guest';
  const activeModeInfo = GAME_MODES.find((m) => m.id === gameMode) ?? GAME_MODES[0];
  const activeTcOpt = getTimeControlOption(timeControl);

  const humanCount = PLAYERS.filter((c) => localSeats[c].control === 'human').length;
  const activePreset =
    humanCount === 1 ? 'solo' : humanCount === 2 ? 'two_plus_bot' : humanCount === 3 ? 'pass_and_play' : null;

  return (
    <div className="min-h-dvh w-full bg-[#302E2B] flex flex-col justify-between overflow-x-hidden">
      <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-8 py-5 lg:py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
        {/* Left: Live Hexagonal Board Showcase */}
        <div className="lg:col-span-7 flex flex-col items-center justify-center">
          <div className="w-full max-w-[520px] lg:max-w-[610px] aspect-square">
            <HexBoard
              gameState={previewState}
              themeId={themeId}
              rotationDeg={0}
              selectedSq={null}
              legalMoves={[]}
              canInteract={false}
              showCoordinates={true}
              interactivePreviewOnly={true}
              onSelectSquare={() => {}}
              onExecuteMove={() => {}}
            />
          </div>
        </div>

        {/* Right: Bespoke Title Lockup & Main Menu */}
        <div className="lg:col-span-5 flex flex-col gap-4 max-w-[470px] w-full mx-auto lg:mx-0">
          {/* Bespoke Inline SVG Title Emblem */}
          <div className="flex items-center gap-3.5">
            <svg
              width="52"
              height="52"
              viewBox="0 0 64 64"
              aria-hidden="true"
              className="shrink-0"
            >
              <polygon
                points="32,4 56,18 56,46 32,60 8,46 8,18"
                fill="#262421"
                stroke="#81B64C"
                strokeWidth="2.5"
              />
              <polygon points="32,32 8,18 32,4" fill="#33302D" opacity="0.9" />
              <polygon points="32,32 32,4 56,18" fill="#D93B3B" opacity="0.85" />
              <polygon points="32,32 56,46 32,60 8,46" fill="#EBECD0" opacity="0.92" />
              <path
                d="M24 44 L26 28 L32 34 L38 28 L40 44 Z"
                fill="#25221F"
                stroke="#FAF7F0"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <circle cx="32" cy="24" r="2.6" fill="#81B64C" />
            </svg>
            <div>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#FAF7F0] leading-none">
                TriChess
              </h1>
              <p className="text-sm text-[#B5B2AB] mt-1">
                Three-Player Hexagonal Tournament Chess
              </p>
            </div>
          </div>

          {/* Primary Play Mode Switcher: One Computer vs Online PeerJS */}
          <div
            role="tablist"
            aria-label="Play mode"
            className="grid grid-cols-2 gap-1.5 p-1 bg-[#211F1D] rounded-lg border border-white/10"
          >
            <button
              type="button"
              role="tab"
              aria-selected={playMode === 'local'}
              onClick={() => onChangePlayMode('local')}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-md text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                playMode === 'local'
                  ? 'bg-[#383531] text-white shadow-sm'
                  : 'text-[#A39F98] hover:text-white'
              }`}
            >
              <Laptop className="w-4 h-4 shrink-0" />
              <span>One Computer</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={playMode === 'online'}
              onClick={() => onChangePlayMode('online')}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-md text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                playMode === 'online'
                  ? 'bg-[#383531] text-white shadow-sm'
                  : 'text-[#A39F98] hover:text-white'
              }`}
            >
              <Globe className="w-4 h-4 shrink-0" />
              <span>Online (PeerJS)</span>
            </button>
          </div>

          {/* Configuration Panel */}
          {playMode === 'local' ? (
            <div className="bg-[#262421] border border-white/10 rounded-xl p-4 sm:p-5 flex flex-col gap-3.5">
              {/* Quick Local Mode Presets */}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#A39F98]">Play Style</span>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onApplyPreset('solo')}
                    className={`py-1.5 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      activePreset === 'solo'
                        ? 'bg-[#3B3833] text-white border border-white/20'
                        : 'bg-[#211F1D] text-[#A39F98] hover:text-white border border-transparent'
                    }`}
                  >
                    Solo vs Bots
                  </button>
                  <button
                    type="button"
                    onClick={() => onApplyPreset('two_plus_bot')}
                    className={`py-1.5 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      activePreset === 'two_plus_bot'
                        ? 'bg-[#3B3833] text-white border border-white/20'
                        : 'bg-[#211F1D] text-[#A39F98] hover:text-white border border-transparent'
                    }`}
                  >
                    2P + 1 Bot
                  </button>
                  <button
                    type="button"
                    onClick={() => onApplyPreset('pass_and_play')}
                    className={`py-1.5 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      activePreset === 'pass_and_play'
                        ? 'bg-[#3B3833] text-white border border-white/20'
                        : 'bg-[#211F1D] text-[#A39F98] hover:text-white border border-transparent'
                    }`}
                  >
                    Pass & Play
                  </button>
                </div>
              </div>

              {/* Seat Controls */}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#A39F98]">Players</span>
                {PLAYERS.map((color) => {
                  const cfg = localSeats[color];
                  const emblemBg =
                    color === 'white' ? '#F6F3EC' : color === 'red' ? '#D63838' : '#5C5750';
                  return (
                    <div
                      key={color}
                      className="flex items-center justify-between gap-3 bg-[#211F1D] border border-white/5 rounded-lg px-3 py-1.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-6 h-6 rounded flex items-center justify-center shrink-0"
                          style={{ backgroundColor: emblemBg }}
                        >
                          <ChessPieceSvg type="king" owner={color} size={18} />
                        </div>
                        <span className="text-sm font-semibold text-[#F1EFEA]">
                          {SEAT_LABELS[color].title}
                        </span>
                      </div>
                      <select
                        aria-label={`${SEAT_LABELS[color].title} player control`}
                        value={cfg.control}
                        onChange={(e) =>
                          onUpdateLocalSeat(color, e.target.value as SeatControl)
                        }
                        className="bg-[#302E2B] text-[#F1EFEA] text-xs font-medium px-2.5 py-1.5 rounded-md border border-white/10 focus:outline-none focus:border-[#81B64C] cursor-pointer"
                      >
                        <option value="human">Human</option>
                        <option value="casual">Bot · Casual</option>
                        <option value="club">Bot · Club</option>
                        <option value="master">Bot · Master</option>
                      </select>
                    </div>
                  );
                })}
              </div>

              {/* Other Modes / Rulesets */}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#A39F98]">Game Mode</span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {GAME_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onChangeGameMode(m.id)}
                      className={`py-1.5 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        gameMode === m.id
                          ? 'bg-[#81B64C] text-[#141A0F]'
                          : 'bg-[#211F1D] text-[#C5C2BC] hover:bg-[#33302C]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-[#9E9B95] leading-snug">{activeModeInfo.description}</p>
              </div>

              {/* Timed Modes */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#A39F98]">Timed Mode</span>
                  <span className="text-[11px] text-[#9E9B95]">{activeTcOpt.detail}</span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {TIME_CONTROLS.map((tc) => (
                    <button
                      key={tc.id}
                      type="button"
                      title={`${tc.label} — ${tc.detail}`}
                      onClick={() => onChangeTimeControl(tc.id)}
                      className={`py-1.5 px-1 rounded-md text-[11px] sm:text-xs font-semibold font-mono-tabular transition-colors cursor-pointer whitespace-nowrap ${
                        timeControl === tc.id
                          ? 'bg-[#81B64C] text-[#141A0F]'
                          : 'bg-[#211F1D] text-[#C5C2BC] hover:bg-[#33302C]'
                      }`}
                    >
                      {tc.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                data-start="true"
                onClick={onStartLocal}
                className="w-full mt-0.5 py-3.5 px-6 rounded-lg bg-[#81B64C] hover:bg-[#92C85D] active:translate-y-[1px] text-[#13190E] font-display font-bold text-lg flex items-center justify-center gap-2.5 transition-all cursor-pointer shadow-[0_3px_0_#4E7827]"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>Play Match</span>
              </button>
            </div>
          ) : (
            <div className="bg-[#262421] border border-white/10 rounded-xl p-4 sm:p-5 flex flex-col gap-4">
              {onlineRole === 'none' ? (
                <>
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="online-player-name"
                      className="text-xs font-semibold text-[#A39F98]"
                    >
                      Your Name
                    </label>
                    <input
                      id="online-player-name"
                      type="text"
                      maxLength={20}
                      value={playerName}
                      onChange={(e) => onChangePlayerName(e.target.value)}
                      placeholder="Player"
                      className="bg-[#211F1D] text-[#F1EFEA] text-sm px-3 py-2.5 rounded-lg border border-white/10 focus:outline-none focus:border-[#81B64C]"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={onHostRoom}
                    disabled={peerStatus === 'connecting'}
                    className="w-full py-3 px-5 rounded-lg bg-[#81B64C] hover:bg-[#92C85D] disabled:opacity-60 text-[#13190E] font-display font-bold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-[0_3px_0_#4E7827]"
                  >
                    <Users className="w-4 h-4" />
                    <span>Host New Room</span>
                  </button>

                  <div className="flex items-center gap-3 text-xs text-[#7D7972]">
                    <div className="h-px flex-1 bg-white/10" />
                    <span>or join with code</span>
                    <div className="h-px flex-1 bg-white/10" />
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      aria-label="Room code"
                      maxLength={8}
                      value={roomCodeInput}
                      onChange={(e) => onChangeRoomCodeInput(e.target.value.toUpperCase())}
                      placeholder="ROOM CODE"
                      className="flex-1 bg-[#211F1D] text-[#F1EFEA] font-mono-tabular text-sm uppercase tracking-wider px-3 py-2.5 rounded-lg border border-white/10 focus:outline-none focus:border-[#81B64C]"
                    />
                    <button
                      type="button"
                      onClick={onJoinRoom}
                      disabled={peerStatus === 'connecting' || !roomCodeInput.trim()}
                      className="py-2.5 px-4 rounded-lg bg-[#383531] hover:bg-[#46423D] disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Join Room
                    </button>
                  </div>

                  {peerStatus !== 'idle' && (
                    <p
                      className={`text-xs ${
                        peerStatus === 'error' ? 'text-[#FF6B6B]' : 'text-[#A39F98]'
                      }`}
                    >
                      {peerStatusDetail}
                    </p>
                  )}
                </>
              ) : (
                /* Active PeerJS Room Lobby */
                <div className="flex flex-col gap-3.5">
                  <div className="flex items-center justify-between gap-2 bg-[#211F1D] border border-white/10 rounded-lg px-3.5 py-2.5">
                    <div>
                      <div className="text-[11px] text-[#A39F98]">Room Code</div>
                      <div className="font-mono-tabular text-lg font-bold text-[#FAF7F0] tracking-wider">
                        {lobby?.roomCode || roomCodeInput}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={onCopyInvite}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#33302C] hover:bg-[#403C37] text-xs font-semibold text-[#F1EFEA] transition-colors cursor-pointer"
                      >
                        {copiedInvite ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#81B64C]" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Link</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={onLeaveRoom}
                        className="px-2.5 py-1.5 rounded-md text-xs font-medium text-[#A39F98] hover:text-white transition-colors cursor-pointer"
                      >
                        Leave
                      </button>
                    </div>
                  </div>

                  {/* Lobby Seats */}
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-[#A39F98]">Table Seats</span>
                    {lobby &&
                      PLAYERS.map((color) => {
                        const seat = lobby.seats[color];
                        const isMine = myPeerId && seat.peerId === myPeerId;
                        const isOpen = seat.mode === 'human' && !seat.peerId;
                        const emblemBg =
                          color === 'white' ? '#F6F3EC' : color === 'red' ? '#D63838' : '#5C5750';
                        return (
                          <div
                            key={color}
                            className="flex items-center justify-between gap-2 bg-[#211F1D] border border-white/5 rounded-lg px-3 py-1.5"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className="w-6 h-6 rounded flex items-center justify-center shrink-0"
                                style={{ backgroundColor: emblemBg }}
                              >
                                <ChessPieceSvg type="king" owner={color} size={18} />
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-[#F1EFEA] truncate">
                                  {seat.mode === 'bot'
                                    ? `Bot (${seat.botDifficulty})`
                                    : seat.peerId
                                      ? seat.name
                                      : 'Open Seat'}
                                  {isMine && (
                                    <span className="text-xs text-[#81B64C] ml-1.5">(You)</span>
                                  )}
                                </div>
                                <div className="text-[11px] text-[#9E9B95]">
                                  {SEAT_LABELS[color].title}
                                  {seat.mode === 'human' && seat.peerId
                                    ? seat.connected
                                      ? ' · Connected'
                                      : ' · Reconnecting'
                                    : ''}
                                </div>
                              </div>
                            </div>

                            {isHost && (
                              <select
                                aria-label={`Configure ${SEAT_LABELS[color].title} seat`}
                                value={
                                  seat.mode === 'bot'
                                    ? `bot:${seat.botDifficulty}`
                                    : 'human'
                                }
                                onChange={(e) => {
                                  const v = e.target.value;
                                  if (v === 'human') {
                                    onHostToggleSeatMode(color, 'human');
                                  } else {
                                    const diff = v.split(':')[1] as BotDifficulty;
                                    onHostToggleSeatMode(color, 'bot', diff);
                                  }
                                }}
                                disabled={Boolean(isMine)}
                                className="bg-[#302E2B] text-[#F1EFEA] text-xs px-2 py-1 rounded border border-white/10 disabled:opacity-60 cursor-pointer"
                              >
                                <option value="human">Human</option>
                                <option value="bot:casual">Bot · Casual</option>
                                <option value="bot:club">Bot · Club</option>
                                <option value="bot:master">Bot · Master</option>
                              </select>
                            )}

                            {isGuest && isOpen && (
                              <button
                                type="button"
                                onClick={() => onClaimSeat(color)}
                                className="px-2.5 py-1 rounded bg-[#383531] hover:bg-[#4A4640] text-xs font-semibold text-white cursor-pointer"
                              >
                                Sit Here
                              </button>
                            )}
                          </div>
                        );
                      })}
                  </div>

                  {isHost && (
                    <>
                      <div className="flex flex-col gap-1.5">
                        <span className="text-xs font-semibold text-[#A39F98]">Game Mode</span>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                          {GAME_MODES.map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => onChangeGameMode(m.id)}
                              className={`py-1.5 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                gameMode === m.id
                                  ? 'bg-[#81B64C] text-[#141A0F]'
                                  : 'bg-[#211F1D] text-[#C5C2BC] hover:bg-[#33302C]'
                              }`}
                            >
                              {m.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#A39F98]">Timed Mode</span>
                          <span className="text-[11px] text-[#9E9B95]">{activeTcOpt.detail}</span>
                        </div>
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                          {TIME_CONTROLS.map((tc) => (
                            <button
                              key={tc.id}
                              type="button"
                              title={`${tc.label} — ${tc.detail}`}
                              onClick={() => onChangeTimeControl(tc.id)}
                              className={`py-1.5 px-1 rounded-md text-[11px] sm:text-xs font-semibold font-mono-tabular transition-colors cursor-pointer whitespace-nowrap ${
                                timeControl === tc.id
                                  ? 'bg-[#81B64C] text-[#141A0F]'
                                  : 'bg-[#211F1D] text-[#C5C2BC] hover:bg-[#33302C]'
                              }`}
                            >
                              {tc.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  )}

                  {!isHost && lobby && (
                    <div className="text-xs text-[#A39F98] bg-[#211F1D] rounded-lg px-3 py-2 border border-white/5">
                      Mode: <span className="text-[#FAF7F0] font-semibold">{activeModeInfo.label}</span> ·{' '}
                      <span className="font-mono-tabular">
                        {TIME_CONTROLS.find((t) => t.id === lobby.timeControl)?.label ?? '10+5'}
                      </span>
                    </div>
                  )}

                  {isHost ? (
                    <button
                      type="button"
                      data-start="true"
                      onClick={onStartOnlineMatch}
                      className="w-full py-3.5 px-6 rounded-lg bg-[#81B64C] hover:bg-[#92C85D] text-[#13190E] font-display font-bold text-lg flex items-center justify-center gap-2 transition-all cursor-pointer shadow-[0_3px_0_#4E7827]"
                    >
                      <Play className="w-5 h-5 fill-current" />
                      <span>Start Online Match</span>
                    </button>
                  ) : (
                    <div className="py-3 px-4 rounded-lg bg-[#211F1D] border border-white/10 text-center text-sm text-[#B5B2AB]">
                      {peerStatus === 'error'
                        ? peerStatusDetail
                        : 'Waiting for host to start the match...'}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Single Flat Borderless Control Hint Line */}
      <footer className="w-full py-2.5 px-4 text-center text-xs text-[#8A867E]">
        Click or Drag to Move · Esc Pause · R Restart · M Mute
      </footer>
    </div>
  );
};
