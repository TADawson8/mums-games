import { hasActiveSpiderGame } from '../../games/spider-solitaire/storage.js';

export const GAMES = [
  {
    id: 'spider-solitaire',
    title: 'Spider Solitaire',
    subtitle: '1-Suit Classic • Click & Drag',
    description: 'Relaxing all-Spades Spider Solitaire with unlimited undo, gentle hints, and automatic saving.',
    route: '#/spider-solitaire',
    load: () => import('../../games/spider-solitaire/index.js'),
    hasSavedGame: () => hasActiveSpiderGame(),
  },
];
