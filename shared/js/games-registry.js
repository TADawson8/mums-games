import { hasActiveSpiderGame } from '../../games/spider-solitaire/storage.js';
import { getWordleHubStatus } from '../../games/wordle/storage.js';
import { getConnectionsHubStatus } from '../../games/connections/storage.js';

export const GAMES = [
  {
    id: 'spider-solitaire',
    title: 'Spider Solitaire',
    art: 'spider',
    description: 'Relaxing all-Spades Spider Solitaire with unlimited undo, gentle hints, and automatic saving.',
    route: '#/spider-solitaire',
    load: () => import('../../games/spider-solitaire/index.js'),
    getStatus: () => {
      const saved = hasActiveSpiderGame();
      return {
        badgeText: saved ? 'Game in Progress' : '',
        badgeTone: 'gold',
        ctaText: saved ? 'Continue Game' : 'Play',
      };
    },
  },
  {
    id: 'wordle',
    title: 'Wordle',
    art: 'wordle',
    description: 'Guess the 5-letter UK word in 6 tries. Daily word plus unlimited practice whenever you like.',
    route: '#/wordle',
    load: () => import('../../games/wordle/index.js'),
    getStatus: () => getWordleHubStatus(),
  },
  {
    id: 'connections',
    title: 'Connections',
    art: 'connections',
    description: 'Group 16 words into 4 hidden British & Only Connect-style links across 64 curated walls.',
    route: '#/connections',
    load: () => import('../../games/connections/index.js'),
    getStatus: () => getConnectionsHubStatus(),
  },
];
