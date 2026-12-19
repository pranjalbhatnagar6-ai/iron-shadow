// src/core/types.ts
export type GameState = 'menu' | 'run' | 'end' | 'over';

export interface RunStats {
  hp: number;
  score: number;
  best: number;
}

export interface GameCallbacks {
  onStateChange?: (state: GameState) => void;
  onGameEnd?: (score: number, best: number, won: boolean) => void;
}
