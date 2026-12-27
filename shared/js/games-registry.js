import { hasActiveSpiderGame } from '../../games/spider-solitaire/storage.js';
import { getWordleHubStatus } from '../../games/wordle/storage.js';
import { getConnectionsHubStatus } from '../../games/connections/storage.js';
import { getMysteryHubStatus } from '../../games/village-mystery/storage.js';
import { getMissingVowelsHubStatus } from '../../games/missing-vowels/storage.js';
import { getNonogramHubStatus } from '../../games/picture-cross/storage.js';
import { getCrosswordHubStatus } from '../../games/mini-crossword/storage.js';

export const GAMES = [
  {
    id: 'spider-solitaire',
    title: 'Spider Solitaire',
    art: 'spider',
    description: 'Relaxing all-Spades classic with crisp card sounds, drag-and-drop, unlimited undo, and hints.',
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
    description: 'Guess the 5-letter UK word in 6 tries. Daily word plus unlimited practice anytime.',
    route: '#/wordle',
    load: () => import('../../games/wordle/index.js'),
    getStatus: () => getWordleHubStatus(),
  },
  {
    id: 'connections',
    title: 'Connections',
    art: 'connections',
    description: 'Group 16 words into 4 British & Only Connect-style links across 65 curated walls.',
    route: '#/connections',
    load: () => import('../../games/connections/index.js'),
    getStatus: () => getConnectionsHubStatus(),
  },
  {
    id: 'village-mystery',
    title: 'Village Mystery',
    art: 'mystery',
    description: 'Cosy British village capers using a tick-and-cross logic grid. Gentle 3×3 or Sleuth 4×4.',
    route: '#/village-mystery',
    load: () => import('../../games/village-mystery/index.js'),
    getStatus: () => getMysteryHubStatus(),
  },
  {
    id: 'missing-vowels',
    title: 'Missing Vowels',
    art: 'missing-vowels',
    description: 'Only Connect Round 4! Put the vowels back into 40 British & nature categories.',
    route: '#/missing-vowels',
    load: () => import('../../games/missing-vowels/index.js'),
    getStatus: () => getMissingVowelsHubStatus(),
  },
  {
    id: 'picture-cross',
    title: 'Picture Cross',
    art: 'picture-cross',
    description: 'Just like a knitting chart! Reveal 24 hidden British & nature pixel pictures.',
    route: '#/picture-cross',
    load: () => import('../../games/picture-cross/index.js'),
    getStatus: () => getNonogramHubStatus(),
  },
  {
    id: 'mini-crossword',
    title: 'Mini Crossword',
    art: 'crossword',
    description: '24 bite-sized 5×5 British quick-clue crosswords with big clear squares.',
    route: '#/mini-crossword',
    load: () => import('../../games/mini-crossword/index.js'),
    getStatus: () => getCrosswordHubStatus(),
  },
];
