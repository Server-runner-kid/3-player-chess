import type { PlayerColor, TimeControlId, TimeControlOption } from './types';

export const TIME_CONTROLS: TimeControlOption[] = [
  // Pure clock modes (no added increment)
  {
    id: 'bullet1_0',
    label: '1 min',
    detail: 'Bullet · No increment',
    initialMs: 60 * 1000,
    incrementMs: 0,
  },
  {
    id: 'blitz3_0',
    label: '3 min',
    detail: 'Blitz · No increment',
    initialMs: 3 * 60 * 1000,
    incrementMs: 0,
  },
  {
    id: 'blitz5_0',
    label: '5 min',
    detail: 'Blitz · No increment',
    initialMs: 5 * 60 * 1000,
    incrementMs: 0,
  },
  {
    id: 'rapid10_0',
    label: '10 min',
    detail: 'Rapid · No increment',
    initialMs: 10 * 60 * 1000,
    incrementMs: 0,
  },
  {
    id: 'classical15_0',
    label: '15 min',
    detail: 'Classical · No increment',
    initialMs: 15 * 60 * 1000,
    incrementMs: 0,
  },
  {
    id: 'classical30_0',
    label: '30 min',
    detail: 'Classical · No increment',
    initialMs: 30 * 60 * 1000,
    incrementMs: 0,
  },
  // Increment modes + Untimed
  {
    id: 'bullet1',
    label: '1+1',
    detail: 'Bullet · +1s/move',
    initialMs: 60 * 1000,
    incrementMs: 1000,
  },
  {
    id: 'bullet3',
    label: '3+2',
    detail: 'Blitz · +2s/move',
    initialMs: 3 * 60 * 1000,
    incrementMs: 2000,
  },
  {
    id: 'blitz5',
    label: '5+3',
    detail: 'Blitz · +3s/move',
    initialMs: 5 * 60 * 1000,
    incrementMs: 3000,
  },
  {
    id: 'rapid10',
    label: '10+5',
    detail: 'Rapid · +5s/move',
    initialMs: 10 * 60 * 1000,
    incrementMs: 5000,
  },
  {
    id: 'classical15',
    label: '15+10',
    detail: 'Classical · +10s/move',
    initialMs: 15 * 60 * 1000,
    incrementMs: 10000,
  },
  {
    id: 'unlimited',
    label: 'Untimed',
    detail: 'Casual · No clock',
    initialMs: 0,
    incrementMs: 0,
  },
];

export function getTimeControlOption(id: TimeControlId): TimeControlOption {
  return (
    TIME_CONTROLS.find((t) => t.id === id) ??
    TIME_CONTROLS.find((t) => t.id === 'rapid10') ??
    TIME_CONTROLS[0]
  );
}

export function createInitialClocks(tcId: TimeControlId): Record<PlayerColor, number> {
  const opt = getTimeControlOption(tcId);
  return {
    white: opt.initialMs,
    red: opt.initialMs,
    black: opt.initialMs,
  };
}
