import { Difficulty, SpeciesConfig, SpeciesId, SpeciesRuntime } from '../types/game';

export const MAX_WHALE_EATERS = 10000;

export const SPECIES_LIST: SpeciesConfig[] = [
  {
    id: 'minke',
    name: 'Minke Whale',
    initialPop: 12,
    basePrice: 180,
    scarcityStep: 65,
    spawnWeight: 1.5,
    bodyLength: 42,
    bodyHeight: 13,
    speedMin: 26,
    speedMax: 42,
    stamina: 0.72,
    primaryColor: '#415364',
    secondaryColor: '#5c7285',
    bellyColor: '#c9d7e0',
    description: 'Small, agile coastal whale. Common early on, modest starting price.',
  },
  {
    id: 'sei',
    name: 'Sei Whale',
    initialPop: 9,
    basePrice: 320,
    scarcityStep: 115,
    spawnWeight: 1.2,
    bodyLength: 54,
    bodyHeight: 15,
    speedMin: 32,
    speedMax: 48,
    stamina: 0.9,
    primaryColor: '#364b63',
    secondaryColor: '#506a87',
    bellyColor: '#b7c7d6',
    description: 'Swift open-ocean swimmer with a sharp curved dorsal fin.',
  },
  {
    id: 'fin',
    name: 'Fin Whale',
    initialPop: 7,
    basePrice: 540,
    scarcityStep: 185,
    spawnWeight: 0.95,
    bodyLength: 68,
    bodyHeight: 17,
    speedMin: 28,
    speedMax: 44,
    stamina: 1.15,
    primaryColor: '#2f4154',
    secondaryColor: '#4c637a',
    bellyColor: '#cfd9e0',
    description: 'Sleek giant producing tall columnar spouts across mid-sea lanes.',
  },
  {
    id: 'sperm',
    name: 'Sperm Whale',
    initialPop: 5,
    basePrice: 880,
    scarcityStep: 310,
    spawnWeight: 0.75,
    bodyLength: 66,
    bodyHeight: 22,
    speedMin: 18,
    speedMax: 30,
    stamina: 1.45,
    primaryColor: '#3c4047',
    secondaryColor: '#59606b',
    bellyColor: '#7f8791',
    description: 'Massive square-headed diver. Fights furiously on the steel cable.',
  },
  {
    id: 'blue',
    name: 'Blue Whale',
    initialPop: 3,
    basePrice: 1550,
    scarcityStep: 650,
    spawnWeight: 0.5,
    bodyLength: 88,
    bodyHeight: 23,
    speedMin: 16,
    speedMax: 26,
    stamina: 1.7,
    primaryColor: '#2c5475',
    secondaryColor: '#4e7ea3',
    bellyColor: '#98bdd6',
    description: 'Rare mottled leviathan. Commands astronomical scarcity prices.',
  },
];

export const SPECIES_MAP: Record<SpeciesId, SpeciesConfig> = SPECIES_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<SpeciesId, SpeciesConfig>
);

export interface DifficultyPreset {
  id: Difficulty;
  label: string;
  summary: string;
  maxWindKnots: number;
  swellAmp: number;
  ribSpawnIntervalMin: number;
  ribSpawnIntervalMax: number;
  ribSpeed: number;
  ribPenaltyEaters: number;
  maxActiveWhales: number;
  maxActiveRibs: number;
}

export const DIFFICULTY_PRESETS: Record<Difficulty, DifficultyPreset> = {
  calm: {
    id: 'calm',
    label: 'Calm Seas',
    summary: 'Light breeze, gentle swell, slower activist RIB boats (-2,000 eaters per hit).',
    maxWindKnots: 10,
    swellAmp: 0.65,
    ribSpawnIntervalMin: 11,
    ribSpawnIntervalMax: 16,
    ribSpeed: 54,
    ribPenaltyEaters: 2000,
    maxActiveWhales: 4,
    maxActiveRibs: 1,
  },
  atlantic: {
    id: 'atlantic',
    label: 'North Atlantic',
    summary: 'Moderate crosswinds, choppy seas, persistent RIB interceptors (-2,500 eaters per hit).',
    maxWindKnots: 18,
    swellAmp: 1.0,
    ribSpawnIntervalMin: 8,
    ribSpawnIntervalMax: 13,
    ribSpeed: 72,
    ribPenaltyEaters: 2500,
    maxActiveWhales: 4,
    maxActiveRibs: 2,
  },
  arctic: {
    id: 'arctic',
    label: 'Arctic Gale',
    summary: 'Heavy crosswinds, rolling steel bow, aggressive RIB blockade (-3,000 eaters per hit).',
    maxWindKnots: 26,
    swellAmp: 1.4,
    ribSpawnIntervalMin: 6,
    ribSpawnIntervalMax: 10,
    ribSpeed: 90,
    ribPenaltyEaters: 3000,
    maxActiveWhales: 5,
    maxActiveRibs: 2,
  },
};

export function createInitialSpeciesState(): SpeciesRuntime[] {
  return SPECIES_LIST.map((cfg) => ({
    id: cfg.id,
    name: cfg.name,
    initialPop: cfg.initialPop,
    remainingPop: cfg.initialPop,
    killedCount: 0,
    basePrice: cfg.basePrice,
    scarcityStep: cfg.scarcityStep,
  }));
}

/**
 * Computes demand multiplier from remaining Whale Eaters.
 * Drops sharply when Whale Eaters fall low, hurting prices.
 */
export function computeDemandMultiplier(whaleEaters: number): number {
  if (whaleEaters <= 0) return 0;
  const ratio = Math.max(0, Math.min(1, whaleEaters / MAX_WHALE_EATERS));
  // Steep curve so low whale eaters sharply depress prices (e.g., 50% eaters -> 0.42x, 20% -> 0.13x)
  return Math.max(0.06, Math.pow(ratio, 1.28));
}

/**
 * Computes current catch value for a species based on how many of that species
 * have already been killed (scarcity increases value) and current Whale Eaters demand.
 */
export function computeSpeciesPrice(
  species: SpeciesRuntime,
  whaleEaters: number
): number {
  const scarcityPrice = species.basePrice + species.killedCount * species.scarcityStep;
  const multiplier = computeDemandMultiplier(whaleEaters);
  return Math.max(10, Math.round((scarcityPrice * multiplier) / 5) * 5);
}

/**
 * Picks a whale species to spawn weighted by remaining population.
 * As you kill more of a species, its remaining ratio drops and it appears less often.
 */
export function pickWeightedSpecies(
  speciesList: SpeciesRuntime[],
  activeCounts: Partial<Record<SpeciesId, number>>
): SpeciesId | null {
  const candidates: { id: SpeciesId; weight: number }[] = [];
  let totalWeight = 0;

  for (const s of speciesList) {
    const currentlyVisible = activeCounts[s.id] ?? 0;
    const availableToSpawn = s.remainingPop - currentlyVisible;
    if (availableToSpawn <= 0) continue;

    const cfg = SPECIES_MAP[s.id];
    const popRatio = availableToSpawn / s.initialPop;
    // Super-linear falloff so depleted species feel noticeably scarcer
    const weight = cfg.spawnWeight * Math.pow(popRatio, 1.45) * (0.35 + availableToSpawn * 0.12);
    if (weight > 0) {
      candidates.push({ id: s.id, weight });
      totalWeight += weight;
    }
  }

  if (candidates.length === 0 || totalWeight <= 0) return null;

  let roll = Math.random() * totalWeight;
  for (const c of candidates) {
    roll -= c.weight;
    if (roll <= 0) return c.id;
  }
  return candidates[candidates.length - 1].id;
}
