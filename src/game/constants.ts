export const GAME_WIDTH = 480;
export const GAME_HEIGHT = 760;

export const BUBBLE_RADIUS = 26;
export const BUBBLE_DIAMETER = BUBBLE_RADIUS * 2;
export const ROW_HEIGHT = BUBBLE_RADIUS * Math.sqrt(3);

export const EVEN_ROW_COLS = 8;
export const ODD_ROW_COLS = 7;

export const BOARD_WIDTH = EVEN_ROW_COLS * BUBBLE_DIAMETER; // 416
export const BOARD_LEFT = (GAME_WIDTH - BOARD_WIDTH) / 2; // 32
export const BOARD_RIGHT = BOARD_LEFT + BOARD_WIDTH; // 448
export const BOARD_TOP = 76;

export const DANGER_LINE_Y = 588;
export const LAUNCHER_X = GAME_WIDTH / 2;
export const LAUNCHER_Y = 668;

export const SHOT_SPEED = 1480; // px per second
export const MIN_AIM_ANGLE = (-168 * Math.PI) / 180;
export const MAX_AIM_ANGLE = (-12 * Math.PI) / 180;

export const SHOTS_PER_CEILING_DROP = 6;
export const MAX_GRID_ROWS = 14;

export type BubbleColorId = 'red' | 'blue' | 'green' | 'yellow' | 'purple' | 'orange';

export interface BubbleColorDef {
  id: BubbleColorId;
  code: string;
  main: number;
  light: number;
  dark: number;
  rim: number;
  symbol: 'circle' | 'diamond' | 'triangle' | 'star' | 'cross' | 'ring';
}

export const BUBBLE_COLORS: Record<BubbleColorId, BubbleColorDef> = {
  red: {
    id: 'red',
    code: 'R',
    main: 0xef4444,
    light: 0xfca5a5,
    dark: 0x991b1b,
    rim: 0xfecaca,
    symbol: 'circle',
  },
  blue: {
    id: 'blue',
    code: 'B',
    main: 0x3b82f6,
    light: 0x93c5fd,
    dark: 0x1e40af,
    rim: 0xbfdbfe,
    symbol: 'diamond',
  },
  green: {
    id: 'green',
    code: 'G',
    main: 0x22c55e,
    light: 0x86efac,
    dark: 0x166534,
    rim: 0xbbf7d0,
    symbol: 'triangle',
  },
  yellow: {
    id: 'yellow',
    code: 'Y',
    main: 0xeab308,
    light: 0xfef08a,
    dark: 0x854d0e,
    rim: 0xfef9c3,
    symbol: 'star',
  },
  purple: {
    id: 'purple',
    code: 'P',
    main: 0xa855f7,
    light: 0xd8b4fe,
    dark: 0x6b21a8,
    rim: 0xe9d5ff,
    symbol: 'cross',
  },
  orange: {
    id: 'orange',
    code: 'O',
    main: 0xf97316,
    light: 0xfdba74,
    dark: 0x9a3412,
    rim: 0xffedd5,
    symbol: 'ring',
  },
};

export const COLOR_BY_CODE: Record<string, BubbleColorId> = {
  R: 'red',
  B: 'blue',
  G: 'green',
  Y: 'yellow',
  P: 'purple',
  O: 'orange',
};

export const ALL_COLOR_IDS: BubbleColorId[] = [
  'red',
  'blue',
  'green',
  'yellow',
  'purple',
  'orange',
];
