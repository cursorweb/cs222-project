// Shared Rules module entry point. Both the browser and the server import
// from here. Only createGame exists so far; legalMoves, applyMove and
// status come in later tasks (W3 onward).

import { createWesternGame, type WesternGame } from './western.js';

export type Game = WesternGame;

export function createGame(type: string): Game {
  if (type === 'western') return createWesternGame();
  if (type === 'chinese') {
    throw new Error('Chinese checkers is not implemented yet (C1)');
  }
  throw new Error(`Unknown game type: ${type}`);
}
