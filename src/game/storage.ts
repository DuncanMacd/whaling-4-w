import { HighScoreEntry, UserSettings } from '../types/game';

const SCORES_KEY = 'whaling_for_windows_scores_v1';
const SETTINGS_KEY = 'whaling_for_windows_settings_v1';

export const DEFAULT_SETTINGS: UserSettings = {
  soundEnabled: true,
  scanlinesEnabled: false,
  volume: 0.6,
  lastDifficulty: 'atlantic',
};

export function loadSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return {
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean'
          ? parsed.soundEnabled
          : DEFAULT_SETTINGS.soundEnabled,
      scanlinesEnabled:
        typeof parsed.scanlinesEnabled === 'boolean'
          ? parsed.scanlinesEnabled
          : DEFAULT_SETTINGS.scanlinesEnabled,
      volume:
        typeof parsed.volume === 'number'
          ? Math.max(0, Math.min(1, parsed.volume))
          : DEFAULT_SETTINGS.volume,
      lastDifficulty:
        parsed.lastDifficulty === 'calm' ||
        parsed.lastDifficulty === 'atlantic' ||
        parsed.lastDifficulty === 'arctic'
          ? parsed.lastDifficulty
          : DEFAULT_SETTINGS.lastDifficulty,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: UserSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadHighScores(): HighScoreEntry[] {
  try {
    const raw = localStorage.getItem(SCORES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 12);
  } catch {
    return [];
  }
}

export function saveHighScore(entry: HighScoreEntry): HighScoreEntry[] {
  const existing = loadHighScores();
  const next = [...existing, entry]
    .sort((a, b) => b.earnings - a.earnings)
    .slice(0, 10);
  try {
    localStorage.setItem(SCORES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function clearHighScores(): void {
  try {
    localStorage.removeItem(SCORES_KEY);
  } catch {
    // Ignore storage errors
  }
}
