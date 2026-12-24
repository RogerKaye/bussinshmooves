const STORAGE_KEY = 'bussinshmooves_save_v1';

export interface SaveData {
  currentStage: number;
  highestUnlockedStage: number;
  highScore: number;
  currentScore: number;
  muted: boolean;
}

const DEFAULT_SAVE: SaveData = {
  currentStage: 0,
  highestUnlockedStage: 0,
  highScore: 0,
  currentScore: 0,
  muted: false,
};

export function loadSaveData(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE };
    const parsed = JSON.parse(raw) as Partial<SaveData>;

    const highestUnlockedStage =
      typeof parsed.highestUnlockedStage === 'number' && parsed.highestUnlockedStage >= 0
        ? Math.floor(parsed.highestUnlockedStage)
        : 0;

    const currentStage =
      typeof parsed.currentStage === 'number' && parsed.currentStage >= 0
        ? Math.min(Math.floor(parsed.currentStage), highestUnlockedStage)
        : 0;

    const highScore =
      typeof parsed.highScore === 'number' && parsed.highScore >= 0
        ? Math.floor(parsed.highScore)
        : 0;

    const currentScore =
      typeof parsed.currentScore === 'number' && parsed.currentScore >= 0
        ? Math.floor(parsed.currentScore)
        : 0;

    const muted = Boolean(parsed.muted);

    return {
      currentStage,
      highestUnlockedStage,
      highScore,
      currentScore,
      muted,
    };
  } catch {
    return { ...DEFAULT_SAVE };
  }
}

export function writeSaveData(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage errors (e.g., private browsing or disabled storage)
  }
}
