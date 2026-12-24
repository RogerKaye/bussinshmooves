import { ALL_COLOR_IDS, BubbleColorId, COLOR_BY_CODE } from './constants';
import { getColsForRow } from './hexGrid';

export interface LevelDef {
  name: string;
  shotsPerDrop: number;
  rows: string[];
}

/**
 * Handcrafted Puzzle Bobble style starter stages.
 * '.' = empty cell
 * R = red, B = blue, G = green, Y = yellow, P = purple, O = orange
 * Even rows have up to 8 chars; odd rows have up to 7 chars.
 */
export const LEVELS: LevelDef[] = [
  {
    name: 'Warm-Up',
    shotsPerDrop: 7,
    rows: [
      'RRBBGGYY',
      'RRBBGGY',
      '..BBGG..',
      '...BG...',
    ],
  },
  {
    name: 'Twin Pillars',
    shotsPerDrop: 6,
    rows: [
      'RR....BB',
      'RR...BB',
      'GG....YY',
      'GG...YY',
      'RR....BB',
    ],
  },
  {
    name: 'The Chandelier',
    shotsPerDrop: 6,
    rows: [
      '..RRRR..',
      '..BBBB.',
      '.GGYYGG.',
      '..PPPP.',
      '...OO...',
    ],
  },
  {
    name: 'Rainbow Zigzag',
    shotsPerDrop: 6,
    rows: [
      'RBGPYRBG',
      'RBGPYRB',
      'BGPYRBGP',
      'GPYRBG.',
      '..PYRB..',
    ],
  },
  {
    name: 'Vault Breaker',
    shotsPerDrop: 5,
    rows: [
      'PPYYYYPP',
      'PGGGGGP',
      'R.BBBB.R',
      'R..OO..R',
      '..RRRR..',
      '...OO...',
    ],
  },
];

export interface ParsedCell {
  row: number;
  col: number;
  color: BubbleColorId;
}

export function getLevelData(levelIndex: number): {
  name: string;
  shotsPerDrop: number;
  cells: ParsedCell[];
} {
  if (levelIndex < LEVELS.length) {
    const def = LEVELS[levelIndex];
    const cells: ParsedCell[] = [];
    def.rows.forEach((rowStr, r) => {
      const maxCols = getColsForRow(r);
      for (let c = 0; c < Math.min(rowStr.length, maxCols); c++) {
        const ch = rowStr[c].toUpperCase();
        const color = COLOR_BY_CODE[ch];
        if (color) {
          cells.push({ row: r, col: c, color });
        }
      }
    });
    return { name: def.name, shotsPerDrop: def.shotsPerDrop, cells };
  }

  // Endless procedural puzzles after the handcrafted stages
  const numColors = Math.min(ALL_COLOR_IDS.length, 4 + Math.floor((levelIndex - LEVELS.length) / 2));
  const palette = ALL_COLOR_IDS.slice(0, numColors);
  const numRows = Math.min(7, 4 + ((levelIndex - LEVELS.length) % 4));
  const cells: ParsedCell[] = [];

  for (let r = 0; r < numRows; r++) {
    const maxCols = getColsForRow(r);
    for (let c = 0; c < maxCols; c++) {
      // Leave occasional symmetric gaps on lower rows
      if (r >= 3 && Math.random() < 0.25) continue;
      const color = palette[Math.floor(Math.random() * palette.length)];
      cells.push({ row: r, col: c, color });
    }
  }

  return {
    name: `Endless ${levelIndex - LEVELS.length + 1}`,
    shotsPerDrop: Math.max(4, 6 - Math.floor((levelIndex - LEVELS.length) / 3)),
    cells,
  };
}
