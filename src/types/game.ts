export type Difficulty = 'calm' | 'atlantic' | 'arctic';

export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type EndingReason = 'ALL_WHALES_KILLED' | 'NO_WHALE_EATERS' | null;

export type SpeciesId = 'minke' | 'sei' | 'fin' | 'sperm' | 'blue';

export type LinePhase = 'READY' | 'FLYING' | 'HOOKED' | 'REELING_EMPTY' | 'RELOADING';

export type DialogType =
  | null
  | 'NEW_VOYAGE'
  | 'MARKET'
  | 'HIGH_SCORES'
  | 'CONTROLS'
  | 'ABOUT';

export interface SpeciesConfig {
  id: SpeciesId;
  name: string;
  initialPop: number;
  basePrice: number;
  scarcityStep: number;
  spawnWeight: number;
  bodyLength: number;
  bodyHeight: number;
  speedMin: number;
  speedMax: number;
  stamina: number;
  primaryColor: string;
  secondaryColor: string;
  bellyColor: string;
  description: string;
}

export interface SpeciesRuntime {
  id: SpeciesId;
  name: string;
  initialPop: number;
  remainingPop: number;
  killedCount: number;
  basePrice: number;
  scarcityStep: number;
}

export interface WhaleEntity {
  id: number;
  speciesId: SpeciesId;
  x: number;
  depth: number; // 0 = horizon, 1 = close near bow
  vx: number;
  facing: 1 | -1;
  state: 'SURFACING' | 'SWIMMING' | 'DIVING' | 'HOOKED';
  surfaceProgress: number; // 0 = submerged, 1 = fully surfaced
  stateTimer: number;
  spoutTimer: number;
  spoutActive: number;
  tailPhase: number;
  surging: boolean;
  surgeTimer: number;
  bleedTimer: number;
  distanceMeters: number;
}

export interface RibEntity {
  id: number;
  x: number;
  depth: number;
  vx: number;
  vDepth: number;
  facing: 1 | -1;
  targetWhaleId: number | null;
  state: 'ENTERING' | 'BLOCKING' | 'FLEEING' | 'HIT';
  stateTimer: number;
  bobPhase: number;
  bannerPhase: number;
}

export interface HarpoonState {
  phase: LinePhase;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  targetDepth: number;
  x: number;
  y: number;
  depth: number;
  flightProgress: number;
  flightDuration: number;
  hookedWhaleId: number | null;
  distanceMeters: number;
  maxDistanceMeters: number;
  tension: number; // 0 to 100
  reloadTimer: number;
  recoil: number; // 0 to 1
}

export interface BloodSlick {
  id: number;
  x: number;
  depth: number;
  radius: number;
  maxRadius: number;
  age: number;
  maxAge: number;
  seed: number;
}

export interface SplashParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  color: string;
  size: number;
}

export interface SmokeParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  age: number;
  maxAge: number;
}

export interface FloatingNotice {
  id: number;
  text: string;
  x: number;
  y: number;
  color: string;
  age: number;
  maxAge: number;
}

export interface AlertBanner {
  text: string;
  tone: 'info' | 'warning' | 'danger' | 'profit';
  timer: number;
}

export interface HudSnapshot {
  gameState: GameState;
  difficulty: Difficulty;
  earnings: number;
  totalRemainingWhales: number;
  totalInitialWhales: number;
  totalCaught: number;
  whaleEaters: number;
  maxWhaleEaters: number;
  demandMultiplier: number;
  ribHits: number;
  shotsFired: number;
  shotsHit: number;
  headingDeg: number;
  windKnots: number; // negative = West, positive = East
  linePhase: LinePhase;
  tension: number;
  distanceMeters: number;
  isReeling: boolean;
  seaRedness: number;
  voyageSeconds: number;
  activeTargetLabel: string;
  species: SpeciesRuntime[];
  endingReason: EndingReason;
  alertBanner: AlertBanner | null;
}

export interface HighScoreEntry {
  id: string;
  captainName: string;
  earnings: number;
  whalesCaught: number;
  whaleEatersLeft: number;
  accuracy: number;
  endingReason: Exclude<EndingReason, null>;
  difficulty: Difficulty;
  date: string;
}

export interface UserSettings {
  soundEnabled: boolean;
  scanlinesEnabled: boolean;
  volume: number;
  lastDifficulty: Difficulty;
}
