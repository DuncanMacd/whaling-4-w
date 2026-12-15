import {
  AlertBanner,
  BloodSlick,
  Difficulty,
  EndingReason,
  FloatingNotice,
  GameState,
  HarpoonState,
  HudSnapshot,
  RibEntity,
  SmokeParticle,
  SpeciesId,
  SpeciesRuntime,
  SplashParticle,
  WhaleEntity,
} from '../types/game';
import {
  computeDemandMultiplier,
  computeSpeciesPrice,
  createInitialSpeciesState,
  DIFFICULTY_PRESETS,
  MAX_WHALE_EATERS,
  pickWeightedSpecies,
  SPECIES_MAP,
} from './species';
import { retroAudio } from './sound';

export const CANVAS_WIDTH = 640;
export const CANVAS_HEIGHT = 400;
export const HORIZON_Y = 148;
export const CANNON_PIVOT_X = 320;
export const CANNON_PIVOT_Y = 304;

export function yFromDepth(depth: number): number {
  const d = Math.max(0, Math.min(1.15, depth));
  return HORIZON_Y + 9 + d * d * 108;
}

export function depthFromY(y: number): number {
  const clamped = Math.max(HORIZON_Y + 8, Math.min(278, y));
  const norm = (clamped - (HORIZON_Y + 9)) / 108;
  return Math.max(0.02, Math.min(1.05, Math.sqrt(Math.max(0, norm))));
}

export function scaleFromDepth(depth: number): number {
  return 0.4 + Math.max(0, depth) * 0.92;
}

export function distanceFromDepth(depth: number): number {
  return Math.max(12, Math.round(255 - Math.max(0, Math.min(1.05, depth)) * 225));
}

export class WhalingEngine {
  public gameState: GameState = 'TITLE_MENU';
  public difficulty: Difficulty = 'atlantic';
  public endingReason: EndingReason = null;

  public species: SpeciesRuntime[] = createInitialSpeciesState();
  public whales: WhaleEntity[] = [];
  public ribs: RibEntity[] = [];
  public bloodSlicks: BloodSlick[] = [];
  public splashes: SplashParticle[] = [];
  public smoke: SmokeParticle[] = [];
  public notices: FloatingNotice[] = [];
  public alertBanner: AlertBanner | null = null;

  public earnings = 0;
  public totalCaught = 0;
  public whaleEaters = MAX_WHALE_EATERS;
  public ribHits = 0;
  public shotsFired = 0;
  public shotsHit = 0;
  public voyageSeconds = 0;

  // Environmental & ocean state
  public waveTime = 0;
  public cloudOffset = 0;
  public headingDeg = 352;
  public windKnots = 7;
  public targetWindKnots = 9;
  public windShiftTimer = 9;
  public bowHeave = 0;
  public bowRoll = 0;
  public seaRedness = 0; // 0 = blue sea, 1 = deep crimson sea

  // Controls & cannon state
  public rawAimX = 320;
  public rawAimY = 196;
  public bowSwayX = 0;
  public bowSwayY = 0;
  public aimX = 320;
  public aimY = 196;
  public pointerInside = false;
  public cannonYaw = 0; // -1 to 1
  public cannonPitch = 0; // -1 to 1
  public isReeling = false;
  public winchAngle = 0;
  public hoverRibWarning = false;

  public harpoon: HarpoonState = this.createReadyHarpoon();

  private nextEntityId = 1;
  private whaleSpawnTimer = 0.6;
  private ribSpawnTimer = 9.0;

  constructor(initialDifficulty: Difficulty = 'atlantic') {
    this.difficulty = initialDifficulty;
    this.seedAmbientWhales();
  }

  private createReadyHarpoon(): HarpoonState {
    return {
      phase: 'READY',
      startX: CANNON_PIVOT_X,
      startY: CANNON_PIVOT_Y - 26,
      targetX: 320,
      targetY: 196,
      targetDepth: 0.45,
      x: CANNON_PIVOT_X,
      y: CANNON_PIVOT_Y - 26,
      depth: 1.0,
      flightProgress: 0,
      flightDuration: 0.45,
      hookedWhaleId: null,
      distanceMeters: 0,
      maxDistanceMeters: 0,
      tension: 0,
      reloadTimer: 0,
      recoil: 0,
    };
  }

  private seedAmbientWhales() {
    this.whales = [];
    this.spawnWhale(0.28, 180);
    this.spawnWhale(0.52, 430);
    this.spawnWhale(0.18, 520);
  }

  public startNewVoyage(difficulty: Difficulty = this.difficulty) {
    this.difficulty = difficulty;
    const preset = DIFFICULTY_PRESETS[difficulty];

    this.gameState = 'PLAYING';
    this.endingReason = null;
    this.species = createInitialSpeciesState();
    this.whales = [];
    this.ribs = [];
    this.bloodSlicks = [];
    this.splashes = [];
    this.smoke = [];
    this.notices = [];
    this.alertBanner = {
      text: 'Voyage underway! Aim with mouse, Left-Click to fire, hold Right-Click to reel.',
      tone: 'info',
      timer: 5.5,
    };

    this.earnings = 0;
    this.totalCaught = 0;
    this.whaleEaters = MAX_WHALE_EATERS;
    this.ribHits = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.voyageSeconds = 0;
    this.seaRedness = 0;
    this.isReeling = false;
    this.harpoon = this.createReadyHarpoon();

    this.windKnots = (Math.random() * 2 - 1) * preset.maxWindKnots * 0.6;
    this.targetWindKnots = this.windKnots;
    this.windShiftTimer = 8;
    this.whaleSpawnTimer = 0.5;
    this.ribSpawnTimer = preset.ribSpawnIntervalMin * 0.85;

    // Immediately populate the horizon so play starts lively
    this.spawnWhale(0.24, 150 + Math.random() * 110);
    this.spawnWhale(0.46, 360 + Math.random() * 140);
    this.spawnWhale(0.65, 220 + Math.random() * 200);
  }

  public setPaused(paused: boolean) {
    if (this.gameState === 'PLAYING' && paused) {
      this.gameState = 'PAUSED';
      this.isReeling = false;
    } else if (this.gameState === 'PAUSED' && !paused) {
      this.gameState = 'PLAYING';
    }
  }

  public setAim(canvasX: number, canvasY: number, inside: boolean) {
    this.pointerInside = inside;
    this.rawAimX = Math.max(18, Math.min(CANVAS_WIDTH - 18, canvasX));
    this.rawAimY = Math.max(HORIZON_Y - 12, Math.min(278, canvasY));
    this.aimX = Math.max(14, Math.min(CANVAS_WIDTH - 14, this.rawAimX + this.bowSwayX));
    this.aimY = Math.max(HORIZON_Y - 14, Math.min(280, this.rawAimY + this.bowSwayY));
  }

  public setReeling(reeling: boolean) {
    if (this.gameState !== 'PLAYING') {
      this.isReeling = false;
      return;
    }
    this.isReeling = reeling;
  }

  public fireHarpoon() {
    if (this.gameState !== 'PLAYING') return;
    if (this.harpoon.phase !== 'READY') return;

    const muzzle = this.getCannonMuzzlePosition();
    const targetDepth = depthFromY(this.aimY);
    const flightDuration = 0.24 + (1 - targetDepth) * 0.36;

    // Crosswind slightly pushes longer shots
    const windDriftPx = this.windKnots * (1.15 - targetDepth * 0.7) * 0.9;
    const landX = Math.max(14, Math.min(CANVAS_WIDTH - 14, this.aimX + windDriftPx));
    const landY = Math.max(HORIZON_Y + 8, Math.min(274, this.aimY));

    this.shotsFired += 1;
    this.harpoon = {
      ...this.harpoon,
      phase: 'FLYING',
      startX: muzzle.x,
      startY: muzzle.y,
      targetX: landX,
      targetY: landY,
      targetDepth,
      x: muzzle.x,
      y: muzzle.y,
      depth: 1.08,
      flightProgress: 0,
      flightDuration,
      hookedWhaleId: null,
      distanceMeters: distanceFromDepth(targetDepth),
      maxDistanceMeters: distanceFromDepth(targetDepth),
      tension: 12,
      recoil: 1.0,
    };

    // Spawn cannon muzzle smoke puffs
    for (let i = 0; i < 12; i++) {
      const angle = -Math.PI / 2 + this.cannonYaw * 0.65 + (Math.random() - 0.5) * 0.9;
      const spd = 25 + Math.random() * 55;
      this.smoke.push({
        x: muzzle.x + (Math.random() - 0.5) * 6,
        y: muzzle.y + (Math.random() - 0.5) * 4,
        vx: Math.cos(angle) * spd + this.windKnots * 1.4,
        vy: Math.sin(angle) * spd - 12,
        radius: 4 + Math.random() * 6,
        age: 0,
        maxAge: 0.45 + Math.random() * 0.35,
      });
    }

    retroAudio.playCannon();
  }

  public getCannonMuzzlePosition(): { x: number; y: number } {
    const heaveY = this.bowHeave * 6.5;
    const baseX = CANNON_PIVOT_X + this.bowRoll * 7.5;
    const baseY = CANNON_PIVOT_Y + heaveY;
    const barrelLen = 46 - this.harpoon.recoil * 11;
    const dx = this.cannonYaw * barrelLen * 0.88;
    const dy = -(24 + (1 - (this.cannonPitch + 1) * 0.5) * 24) * (barrelLen / 46);
    return {
      x: baseX + dx,
      y: baseY + dy,
    };
  }

  public getTotalRemainingWhales(): number {
    return this.species.reduce((sum, s) => sum + s.remainingPop, 0);
  }

  public getTotalInitialWhales(): number {
    return this.species.reduce((sum, s) => sum + s.initialPop, 0);
  }

  public step(dtRaw: number) {
    const dt = Math.min(0.05, Math.max(0.001, dtRaw));
    const preset = DIFFICULTY_PRESETS[this.difficulty];

    // Keep the sea visibly alive on Title Menu & Playing (freeze only when paused)
    if (this.gameState !== 'PAUSED') {
      this.waveTime += dt * (1.2 + preset.swellAmp * 0.35);
      this.cloudOffset = (this.cloudOffset + dt * (5 + this.windKnots * 0.45) + CANVAS_WIDTH) % CANVAS_WIDTH;
      this.bowHeave =
        (Math.sin(this.waveTime * 1.45) * 0.78 +
          Math.sin(this.waveTime * 2.35 + 0.7) * 0.22) *
        preset.swellAmp;
      this.bowRoll =
        (Math.sin(this.waveTime * 0.92 + 1.1) * 0.76 +
          Math.cos(this.waveTime * 1.85 - 0.4) * 0.24) *
        preset.swellAmp;
      this.headingDeg = (352 + Math.sin(this.waveTime * 0.28) * 14 + 360) % 360;

      // Project the ship's bow pitch and roll directly onto the harpoon crosshair sight
      this.bowSwayX = this.bowRoll * 30;
      this.bowSwayY = this.bowHeave * 24;
      this.aimX = Math.max(14, Math.min(CANVAS_WIDTH - 14, this.rawAimX + this.bowSwayX));
      this.aimY = Math.max(HORIZON_Y - 14, Math.min(280, this.rawAimY + this.bowSwayY));
    }

    // Smooth cannon tracking toward swaying sight aim
    const targetYaw = Math.max(-1, Math.min(1, (this.aimX - CANNON_PIVOT_X) / 245));
    const targetPitch = Math.max(-1, Math.min(1, (this.aimY - 195) / 85));
    this.cannonYaw += (targetYaw - this.cannonYaw) * Math.min(1, dt * 15);
    this.cannonPitch += (targetPitch - this.cannonPitch) * Math.min(1, dt * 15);

    if (this.harpoon.recoil > 0) {
      this.harpoon.recoil = Math.max(0, this.harpoon.recoil - dt * 4.5);
    }

    // Check if crosshair is hovering over an activist RIB boat for sight warning
    this.hoverRibWarning = this.ribs.some((rib) => {
      if (rib.state === 'HIT') return false;
      const ry = yFromDepth(rib.depth);
      const scale = scaleFromDepth(rib.depth);
      const halfW = 28 * scale;
      const halfH = 16 * scale;
      return (
        Math.abs(this.aimX - rib.x) <= halfW &&
        Math.abs(this.aimY - (ry - 4 * scale)) <= halfH
      );
    });

    if (this.gameState === 'TITLE_MENU') {
      this.updateAmbientWhales(dt);
      return;
    }

    if (this.gameState !== 'PLAYING') {
      return;
    }

    this.voyageSeconds += dt;

    // Wind drift shifts
    this.windShiftTimer -= dt;
    if (this.windShiftTimer <= 0) {
      this.windShiftTimer = 7 + Math.random() * 8;
      this.targetWindKnots = (Math.random() * 2 - 1) * preset.maxWindKnots;
    }
    this.windKnots += (this.targetWindKnots - this.windKnots) * dt * 0.45;

    // Decay global sea redness gradually so rapid streaks turn the sea red, while pausing clears it
    const activeBleeders = this.whales.some((w) => w.state === 'HOOKED') ? 0.008 : 0.022;
    this.seaRedness = Math.max(0, this.seaRedness - dt * activeBleeders);

    // Update alert banner timer
    if (this.alertBanner) {
      this.alertBanner.timer -= dt;
      if (this.alertBanner.timer <= 0) {
        this.alertBanner = null;
      }
    }

    this.updateSpawners(dt);
    this.updateWhales(dt);
    this.updateRibs(dt);
    this.updateHarpoon(dt);
    this.updateEffects(dt);
    this.checkEndConditions();
  }

  private updateAmbientWhales(dt: number) {
    for (const w of this.whales) {
      w.x += w.vx * dt * 0.45;
      w.tailPhase += dt * 2.4;
      if (w.x < -90) w.x = CANVAS_WIDTH + 80;
      if (w.x > CANVAS_WIDTH + 90) w.x = -80;
      w.spoutTimer -= dt;
      if (w.spoutTimer <= 0) {
        w.spoutActive = 1.1;
        w.spoutTimer = 4 + Math.random() * 5;
      }
      if (w.spoutActive > 0) w.spoutActive = Math.max(0, w.spoutActive - dt);
    }
  }

  private updateSpawners(dt: number) {
    const preset = DIFFICULTY_PRESETS[this.difficulty];
    const totalLeft = this.getTotalRemainingWhales();

    // Whale spawning: naturally slows slightly when only 1-3 whales remain so scarcity is felt,
    // yet always guarantees remaining whales keep appearing so the player can finish the hunt.
    this.whaleSpawnTimer -= dt;
    const desiredWhales = Math.min(preset.maxActiveWhales, totalLeft);
    if (this.whaleSpawnTimer <= 0 && this.whales.length < desiredWhales) {
      this.spawnWhale();
      const scarcityDelay = totalLeft <= 4 ? 2.4 : 1.3;
      this.whaleSpawnTimer = scarcityDelay + Math.random() * 1.9;
    }

    // Activist RIB boat spawning
    this.ribSpawnTimer -= dt;
    const surfacedWhales = this.whales.filter(
      (w) => w.state !== 'HOOKED' && w.surfaceProgress > 0.35
    );
    if (
      this.ribSpawnTimer <= 0 &&
      this.ribs.length < preset.maxActiveRibs &&
      surfacedWhales.length > 0
    ) {
      this.spawnRib(surfacedWhales);
      this.ribSpawnTimer =
        preset.ribSpawnIntervalMin +
        Math.random() * (preset.ribSpawnIntervalMax - preset.ribSpawnIntervalMin);
    }
  }

  private spawnWhale(forcedDepth?: number, forcedX?: number) {
    const activeCounts: Partial<Record<SpeciesId, number>> = {};
    for (const w of this.whales) {
      activeCounts[w.speciesId] = (activeCounts[w.speciesId] ?? 0) + 1;
    }

    const speciesId = pickWeightedSpecies(this.species, activeCounts);
    if (!speciesId) return;

    const cfg = SPECIES_MAP[speciesId];
    const depth = forcedDepth ?? 0.14 + Math.random() * 0.62;
    const facing: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
    const x =
      forcedX ?? (facing === 1 ? -45 - Math.random() * 40 : CANVAS_WIDTH + 45 + Math.random() * 40);
    const speed = cfg.speedMin + Math.random() * (cfg.speedMax - cfg.speedMin);

    this.whales.push({
      id: this.nextEntityId++,
      speciesId,
      x,
      depth,
      vx: speed * facing * (0.65 + depth * 0.55),
      facing,
      state: forcedX !== undefined ? 'SWIMMING' : 'SURFACING',
      surfaceProgress: forcedX !== undefined ? 1 : 0.15,
      stateTimer: 11 + Math.random() * 10,
      spoutTimer: 0.6 + Math.random() * 2.2,
      spoutActive: 0.9,
      tailPhase: Math.random() * Math.PI * 2,
      surging: false,
      surgeTimer: 1.8,
      bleedTimer: 0,
      distanceMeters: distanceFromDepth(depth),
    });
  }

  private spawnRib(surfacedWhales: WhaleEntity[]) {
    // Prefer blocking the whale closest to the player's current aim or highest value
    let bestTarget = surfacedWhales[0];
    let bestScore = -Infinity;
    for (const w of surfacedWhales) {
      const distToAim = Math.abs(w.x - this.aimX);
      const val = SPECIES_MAP[w.speciesId].basePrice;
      const score = val * 0.35 - distToAim;
      if (score > bestScore) {
        bestScore = score;
        bestTarget = w;
      }
    }

    const fromLeft = bestTarget.x < CANVAS_WIDTH * 0.5 ? Math.random() < 0.65 : Math.random() < 0.35;
    const startX = fromLeft ? -48 : CANVAS_WIDTH + 48;
    const interceptDepth = Math.min(0.86, bestTarget.depth + 0.13);

    this.ribs.push({
      id: this.nextEntityId++,
      x: startX,
      depth: interceptDepth,
      vx: fromLeft ? 75 : -75,
      vDepth: 0,
      facing: fromLeft ? 1 : -1,
      targetWhaleId: bestTarget.id,
      state: 'ENTERING',
      stateTimer: 13 + Math.random() * 5,
      bobPhase: Math.random() * Math.PI * 2,
      bannerPhase: 0,
    });

    retroAudio.playRibHorn();
    this.alertBanner = {
      text: 'Activist RIB approaching! Do NOT shoot them or Whale Eaters will plummet!',
      tone: 'warning',
      timer: 4.0,
    };
  }

  private updateWhales(dt: number) {
    const survivors: WhaleEntity[] = [];

    for (const w of this.whales) {
      w.tailPhase += dt * (w.state === 'HOOKED' ? (w.surging ? 10 : 5) : 3.0);

      if (w.spoutActive > 0) {
        w.spoutActive = Math.max(0, w.spoutActive - dt);
      }

      if (w.state === 'HOOKED') {
        // Thrashing and bleeding on the line
        w.surgeTimer -= dt;
        if (w.surgeTimer <= 0) {
          w.surging = !w.surging;
          w.surgeTimer = w.surging ? 1.0 + Math.random() * 1.2 : 1.5 + Math.random() * 1.8;
          if (w.surging) {
            this.spawnSplashBurst(w.x, yFromDepth(w.depth), 8, '#f0f8ff');
            this.spawnSplashBurst(w.x, yFromDepth(w.depth), 5, '#b81d24');
          }
        }

        // Lateral fight wobble
        const swaySpeed = w.surging ? 52 : 20;
        w.x += Math.sin(w.tailPhase * 0.7) * swaySpeed * dt;
        w.x = Math.max(58, Math.min(CANVAS_WIDTH - 58, w.x));
        w.facing = Math.cos(w.tailPhase * 0.7) >= 0 ? 1 : -1;

        // Continuous trailing blood slick while hooked
        w.bleedTimer -= dt;
        if (w.bleedTimer <= 0) {
          w.bleedTimer = 0.28;
          this.spawnBloodSlick(w.x + (Math.random() - 0.5) * 18, w.depth, 16 + Math.random() * 16);
          this.seaRedness = Math.min(1, this.seaRedness + 0.025);
        }

        survivors.push(w);
        continue;
      }

      w.x += w.vx * dt;
      w.stateTimer -= dt;

      if (w.state === 'SURFACING') {
        w.surfaceProgress = Math.min(1, w.surfaceProgress + dt * 1.15);
        if (w.surfaceProgress >= 1) {
          w.state = 'SWIMMING';
          w.spoutActive = 1.25;
          retroAudio.playWhaleBlow();
        }
      } else if (w.state === 'SWIMMING') {
        w.spoutTimer -= dt;
        if (w.spoutTimer <= 0) {
          w.spoutActive = 1.15;
          w.spoutTimer = 3.2 + Math.random() * 3.8;
          if (w.x > 40 && w.x < CANVAS_WIDTH - 40) {
            retroAudio.playWhaleBlow();
          }
        }
        if (w.stateTimer <= 0) {
          w.state = 'DIVING';
        }
      } else if (w.state === 'DIVING') {
        w.surfaceProgress = Math.max(0, w.surfaceProgress - dt * 0.95);
        if (w.surfaceProgress <= 0) {
          continue; // Despawn cleanly; population remains untouched
        }
      }

      // Despawn if swum far off screen
      if ((w.facing === 1 && w.x > CANVAS_WIDTH + 110) || (w.facing === -1 && w.x < -110)) {
        continue;
      }

      survivors.push(w);
    }

    this.whales = survivors;
  }

  private updateRibs(dt: number) {
    const preset = DIFFICULTY_PRESETS[this.difficulty];
    const nextRibs: RibEntity[] = [];

    for (const rib of this.ribs) {
      rib.bobPhase += dt * 5.2;
      rib.bannerPhase += dt * 7.5;
      rib.stateTimer -= dt;

      if (rib.state === 'HIT') {
        rib.x += rib.vx * dt;
        rib.depth = Math.max(0.15, rib.depth - dt * 0.14);
        if (rib.stateTimer > 0 && rib.x > -90 && rib.x < CANVAS_WIDTH + 90) {
          nextRibs.push(rib);
        }
        continue;
      }

      const targetWhale =
        this.whales.find(
          (w) => w.id === rib.targetWhaleId && w.state !== 'DIVING' && w.surfaceProgress > 0.25
        ) ??
        this.whales.find((w) => w.state !== 'HOOKED' && w.surfaceProgress > 0.35) ??
        null;

      if (!targetWhale || rib.stateTimer <= 0) {
        rib.state = 'FLEEING';
      }

      if (rib.state === 'FLEEING') {
        const exitDir = rib.x < CANVAS_WIDTH * 0.5 ? -1 : 1;
        rib.vx += (exitDir * preset.ribSpeed * 1.35 - rib.vx) * dt * 3;
        rib.facing = rib.vx >= 0 ? 1 : -1;
        rib.x += rib.vx * dt;
        if (rib.x > -90 && rib.x < CANVAS_WIDTH + 90) {
          nextRibs.push(rib);
        }
        continue;
      }

      // Active interception: steer between bow cannon (x=320, depth=1.08) and target whale!
      if (targetWhale) {
        rib.targetWhaleId = targetWhale.id;
        const guardDepth = Math.min(0.88, targetWhale.depth + 0.11);
        // Line of sight x interpolation slightly closer to bow center than the whale
        const losRatio = (1.08 - guardDepth) / Math.max(0.12, 1.08 - targetWhale.depth);
        const leadWhaleX = targetWhale.x + targetWhale.vx * 0.28;
        const desiredX = CANNON_PIVOT_X + (leadWhaleX - CANNON_PIVOT_X) * losRatio;

        const dx = desiredX - rib.x;
        const dDepth = guardDepth - rib.depth;
        const maxVx = preset.ribSpeed * (0.75 + rib.depth * 0.5);

        rib.vx = Math.max(-maxVx, Math.min(maxVx, dx * 3.2));
        rib.vDepth = Math.max(-0.4, Math.min(0.4, dDepth * 2.4));

        rib.x += rib.vx * dt;
        rib.depth = Math.max(0.16, Math.min(0.9, rib.depth + rib.vDepth * dt));

        if (Math.abs(rib.vx) > 4) {
          rib.facing = rib.vx >= 0 ? 1 : -1;
        }
        if (Math.abs(dx) < 22 && Math.abs(dDepth) < 0.05) {
          rib.state = 'BLOCKING';
        }
      }

      nextRibs.push(rib);
    }

    this.ribs = nextRibs;
  }

  private updateHarpoon(dt: number) {
    const h = this.harpoon;

    if (h.phase === 'RELOADING') {
      h.reloadTimer -= dt;
      if (h.reloadTimer <= 0) {
        this.harpoon = this.createReadyHarpoon();
      }
      return;
    }

    if (h.phase === 'FLYING') {
      h.flightProgress = Math.min(1, h.flightProgress + dt / h.flightDuration);
      const t = h.flightProgress;

      // Parabolic flight arc across 2D perspective space
      const arcHeight = 36 + (1 - h.targetDepth) * 44;
      h.x = h.startX + (h.targetX - h.startX) * t;
      h.y = h.startY + (h.targetY - h.startY) * t - Math.sin(t * Math.PI) * arcHeight;
      h.depth = 1.08 + (h.targetDepth - 1.08) * t;

      // Mid-flight interception check if an activist RIB sits directly in front along the harpoon's arc
      if (t >= 0.48 && t <= 0.98) {
        const hitRib = this.findRibHit(h.x, h.y, h.depth);
        if (hitRib) {
          this.handleRibHit(hitRib);
          return;
        }
      }

      if (t >= 1) {
        this.resolveHarpoonLanding();
      }
      return;
    }

    if (h.phase === 'REELING_EMPTY') {
      // Hold right-click to quickly reel empty harpoon back into the cannon
      if (this.isReeling) {
        this.winchAngle += dt * 15;
        retroAudio.playWinchTick();
        h.distanceMeters = Math.max(0, h.distanceMeters - dt * 210);
        const progress = h.maxDistanceMeters > 0 ? h.distanceMeters / h.maxDistanceMeters : 0;
        const muzzle = this.getCannonMuzzlePosition();
        h.x = muzzle.x + (h.targetX - muzzle.x) * progress;
        h.y = muzzle.y + (h.targetY - muzzle.y) * progress;
        h.tension = Math.min(26, h.tension + dt * 35);

        if (h.distanceMeters <= 1) {
          this.harpoon = this.createReadyHarpoon();
        }
      } else {
        h.tension = Math.max(0, h.tension - dt * 40);
      }
      return;
    }

    if (h.phase === 'HOOKED') {
      const whale = this.whales.find((w) => w.id === h.hookedWhaleId);
      if (!whale) {
        this.harpoon = this.createReadyHarpoon();
        return;
      }

      const cfg = SPECIES_MAP[whale.speciesId];
      const whaleY = yFromDepth(whale.depth);
      h.x = whale.x;
      h.y = whaleY - 3 * scaleFromDepth(whale.depth);
      h.depth = whale.depth;

      if (this.isReeling) {
        this.winchAngle += dt * (whale.surging ? 7.5 : 13.5);
        retroAudio.playWinchTick();

        const pullRate = whale.surging ? 14 / cfg.stamina : 62 / Math.sqrt(cfg.stamina);
        h.distanceMeters = Math.max(0, h.distanceMeters - pullRate * dt);

        const tensionGain = whale.surging ? 54 * cfg.stamina : 16 * cfg.stamina;
        h.tension = Math.min(100, h.tension + tensionGain * dt);
      } else {
        // Letting line out relieves tension quickly while whale tries to swim away slightly
        const slipRate = whale.surging ? 22 * cfg.stamina : 7;
        h.distanceMeters = Math.min(255, h.distanceMeters + slipRate * dt);
        h.tension = Math.max(6, h.tension - 38 * dt);
      }

      // Sync whale depth visually as you reel it closer to the bow!
      whale.distanceMeters = h.distanceMeters;
      whale.depth = Math.max(0.08, Math.min(0.98, (255 - h.distanceMeters) / 225));

      if (h.tension >= 78) {
        retroAudio.playTensionWarn();
      }

      // Line Snap!
      if (h.tension >= 100) {
        retroAudio.playSnap();
        this.spawnSplashBurst(whale.x, whaleY, 12, '#ffffff');
        whale.state = 'DIVING';
        whale.surging = false;
        this.notices.push({
          id: this.nextEntityId++,
          text: 'LINE SNAPPED!',
          x: whale.x,
          y: whaleY - 18,
          color: '#ff4d4d',
          age: 0,
          maxAge: 1.5,
        });
        this.alertBanner = {
          text: 'Cable snapped under extreme tension! Release Right-Click when a whale surges.',
          tone: 'warning',
          timer: 4.0,
        };
        this.harpoon = {
          ...this.createReadyHarpoon(),
          phase: 'RELOADING',
          reloadTimer: 1.0,
        };
        return;
      }

      // Catch Secured!
      if (h.distanceMeters <= 18) {
        this.handleWhaleCaught(whale);
      }
    }
  }

  private findRibHit(px: number, py: number, pDepth: number): RibEntity | null {
    for (const rib of this.ribs) {
      if (rib.state === 'HIT') continue;
      if (Math.abs(rib.depth - pDepth) > 0.24) continue;
      const ry = yFromDepth(rib.depth);
      const scale = scaleFromDepth(rib.depth);
      const halfW = 28 * scale;
      const halfH = 17 * scale;
      if (Math.abs(px - rib.x) <= halfW && Math.abs(py - (ry - 4 * scale)) <= halfH) {
        return rib;
      }
    }
    return null;
  }

  private resolveHarpoonLanding() {
    const h = this.harpoon;
    const landX = h.targetX;
    const landY = h.targetY;
    const landDepth = h.targetDepth;

    // 1. Check Activist RIB boats FIRST (they shield whales in front of the line of sight)
    const hitRib = this.findRibHit(landX, landY, landDepth);
    if (hitRib) {
      this.handleRibHit(hitRib);
      return;
    }

    // 2. Check surfaced whales (closest depth first)
    const sortedWhales = [...this.whales]
      .filter((w) => w.state !== 'HOOKED' && w.surfaceProgress > 0.22)
      .sort((a, b) => b.depth - a.depth);

    for (const w of sortedWhales) {
      const cfg = SPECIES_MAP[w.speciesId];
      const wy = yFromDepth(w.depth);
      const scale = scaleFromDepth(w.depth);
      const halfW = cfg.bodyLength * 0.58 * scale;
      const halfH = Math.max(13, cfg.bodyHeight * 0.9 * scale);

      if (
        Math.abs(landX - w.x) <= halfW &&
        Math.abs(landY - (wy - 3 * scale)) <= halfH
      ) {
        this.handleWhaleHit(w);
        return;
      }
    }

    // 3. Missed shot — water splash, reel back with Right-Click
    retroAudio.playSplash();
    this.spawnSplashBurst(landX, landY, 14, '#e6f7ff');
    h.phase = 'REELING_EMPTY';
    h.x = landX;
    h.y = landY;
    h.distanceMeters = distanceFromDepth(landDepth);
    h.maxDistanceMeters = h.distanceMeters;
    h.tension = 5;
  }

  private handleRibHit(rib: RibEntity) {
    const preset = DIFFICULTY_PRESETS[this.difficulty];
    const ry = yFromDepth(rib.depth);

    rib.state = 'HIT';
    rib.stateTimer = 2.0;
    rib.vx = (rib.x < CANVAS_WIDTH * 0.5 ? -1 : 1) * 95;

    this.ribHits += 1;
    const penalty = preset.ribPenaltyEaters;
    this.whaleEaters = Math.max(0, this.whaleEaters - penalty);

    retroAudio.playRibHit();
    this.spawnSplashBurst(rib.x, ry, 18, '#ff9843');
    this.spawnSplashBurst(rib.x, ry, 12, '#ffffff');

    this.notices.push({
      id: this.nextEntityId++,
      text: `ACTIVIST BOAT HIT! -${penalty.toLocaleString()} EATERS`,
      x: Math.max(120, Math.min(CANVAS_WIDTH - 120, rib.x)),
      y: ry - 20,
      color: '#ff4444',
      age: 0,
      maxAge: 2.3,
    });

    this.alertBanner = {
      text: `PRESS OUTRAGE! Activist RIB struck — Whale Eaters dropped by ${penalty.toLocaleString()}!`,
      tone: 'danger',
      timer: 5.0,
    };

    // Harpoon lands in water and must be reeled back via Right-Click
    this.harpoon.phase = 'REELING_EMPTY';
    this.harpoon.targetX = rib.x;
    this.harpoon.targetY = ry;
    this.harpoon.x = rib.x;
    this.harpoon.y = ry;
    this.harpoon.distanceMeters = distanceFromDepth(rib.depth);
    this.harpoon.maxDistanceMeters = this.harpoon.distanceMeters;
    this.harpoon.tension = 8;
  }

  private handleWhaleHit(whale: WhaleEntity) {
    const wy = yFromDepth(whale.depth);
    this.shotsHit += 1;
    whale.state = 'HOOKED';
    whale.surfaceProgress = 1;
    whale.surging = false;
    whale.surgeTimer = 1.2 + Math.random() * 1.1;
    whale.bleedTimer = 0.25;
    whale.distanceMeters = distanceFromDepth(whale.depth);

    this.harpoon.phase = 'HOOKED';
    this.harpoon.hookedWhaleId = whale.id;
    this.harpoon.distanceMeters = whale.distanceMeters;
    this.harpoon.maxDistanceMeters = whale.distanceMeters;
    this.harpoon.tension = 24;

    // Immediate dramatic blood slicks & global sea redness bump!
    for (let i = 0; i < 4; i++) {
      this.spawnBloodSlick(
        whale.x + (Math.random() - 0.5) * 28,
        whale.depth + (Math.random() - 0.5) * 0.04,
        24 + Math.random() * 24
      );
    }
    this.seaRedness = Math.min(1, this.seaRedness + 0.26);

    this.spawnSplashBurst(whale.x, wy, 14, '#e6f7ff');
    this.spawnSplashBurst(whale.x, wy, 12, '#c81d25');
    retroAudio.playWhaleHit();

    const spec = this.species.find((s) => s.id === whale.speciesId);
    if (spec) {
      this.notices.push({
        id: this.nextEntityId++,
        text: `HOOKED ${spec.name.toUpperCase()}! HOLD RMB`,
        x: Math.max(120, Math.min(CANVAS_WIDTH - 120, whale.x)),
        y: wy - 20,
        color: '#ffe066',
        age: 0,
        maxAge: 1.8,
      });
    }
  }

  private handleWhaleCaught(whale: WhaleEntity) {
    const spec = this.species.find((s) => s.id === whale.speciesId);
    const wy = yFromDepth(whale.depth);

    if (spec) {
      const payout = computeSpeciesPrice(spec, this.whaleEaters);
      spec.remainingPop = Math.max(0, spec.remainingPop - 1);
      spec.killedCount += 1;
      this.earnings += payout;
      this.totalCaught += 1;

      const nextPrice = computeSpeciesPrice(spec, this.whaleEaters);
      const extinctMsg =
        spec.remainingPop === 0
          ? `${spec.name} is now EXTINCT in these waters!`
          : `${spec.name} landed for $${payout.toLocaleString()}! Scarcity raises next value to $${nextPrice.toLocaleString()}.`;

      this.notices.push({
        id: this.nextEntityId++,
        text: `+$${payout.toLocaleString()} ${spec.name.toUpperCase()}`,
        x: Math.max(110, Math.min(CANVAS_WIDTH - 110, whale.x)),
        y: Math.max(156, wy - 22),
        color: '#7cff8a',
        age: 0,
        maxAge: 2.2,
      });

      this.alertBanner = {
        text: extinctMsg,
        tone: spec.remainingPop === 0 ? 'warning' : 'profit',
        timer: 4.5,
      };
    }

    // Final crimson burst on haul-in
    for (let i = 0; i < 3; i++) {
      this.spawnBloodSlick(
        whale.x + (Math.random() - 0.5) * 32,
        Math.min(0.95, whale.depth),
        28 + Math.random() * 24
      );
    }
    this.seaRedness = Math.min(1, this.seaRedness + 0.14);

    this.whales = this.whales.filter((w) => w.id !== whale.id);
    this.harpoon = this.createReadyHarpoon();
    retroAudio.playCatch();
  }

  private spawnBloodSlick(x: number, depth: number, maxRadius: number) {
    this.bloodSlicks.push({
      id: this.nextEntityId++,
      x,
      depth: Math.max(0.08, Math.min(1.02, depth)),
      radius: 4 + Math.random() * 5,
      maxRadius,
      age: 0,
      maxAge: 18 + Math.random() * 10,
      seed: Math.random() * 100,
    });

    if (this.bloodSlicks.length > 65) {
      this.bloodSlicks.shift();
    }
  }

  private spawnSplashBurst(x: number, y: number, count: number, color: string) {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
      const spd = 25 + Math.random() * 75;
      this.splashes.push({
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 4,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        age: 0,
        maxAge: 0.4 + Math.random() * 0.35,
        color,
        size: 2 + Math.floor(Math.random() * 3),
      });
    }
  }

  private updateEffects(dt: number) {
    // Blood slicks expand, drift with swell, and linger on the sea
    this.bloodSlicks = this.bloodSlicks.filter((s) => {
      s.age += dt;
      s.radius += (s.maxRadius - s.radius) * Math.min(1, dt * 1.15);
      s.x += this.windKnots * 0.38 * dt;
      s.depth = Math.min(1.08, s.depth + dt * 0.008);
      return s.age < s.maxAge;
    });

    // Water splashes
    this.splashes = this.splashes.filter((p) => {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 170 * dt;
      return p.age < p.maxAge;
    });

    // Cannon smoke
    this.smoke = this.smoke.filter((s) => {
      s.age += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.radius += dt * 14;
      return s.age < s.maxAge;
    });

    // Floating notices
    this.notices = this.notices.filter((n) => {
      n.age += dt;
      n.y -= 18 * dt;
      return n.age < n.maxAge;
    });
  }

  private checkEndConditions() {
    if (this.gameState !== 'PLAYING') return;

    const totalRemaining = this.getTotalRemainingWhales();
    if (totalRemaining <= 0) {
      this.gameState = 'GAME_OVER';
      this.endingReason = 'ALL_WHALES_KILLED';
      this.isReeling = false;
      retroAudio.playGameOver(true);
      return;
    }

    if (this.whaleEaters <= 0) {
      this.gameState = 'GAME_OVER';
      this.endingReason = 'NO_WHALE_EATERS';
      this.isReeling = false;
      retroAudio.playGameOver(false);
    }
  }

  public getHudSnapshot(): HudSnapshot {
    let activeTargetLabel = 'Scanning horizon';
    if (this.harpoon.phase === 'HOOKED') {
      const hooked = this.whales.find((w) => w.id === this.harpoon.hookedWhaleId);
      if (hooked) {
        const spec = this.species.find((s) => s.id === hooked.speciesId);
        const price = spec ? computeSpeciesPrice(spec, this.whaleEaters) : 0;
        activeTargetLabel = hooked.surging
          ? `${spec?.name ?? 'Whale'} SURGING! ($${price.toLocaleString()})`
          : `${spec?.name ?? 'Whale'} — ${Math.round(this.harpoon.distanceMeters)}m ($${price.toLocaleString()})`;
      }
    } else if (this.harpoon.phase === 'REELING_EMPTY') {
      activeTargetLabel = `Harpoon in water — ${Math.round(this.harpoon.distanceMeters)}m (Hold RMB)`;
    } else if (this.harpoon.phase === 'FLYING') {
      activeTargetLabel = 'Harpoon away!';
    } else if (this.harpoon.phase === 'RELOADING') {
      activeTargetLabel = 'Loading spare harpoon...';
    } else if (this.hoverRibWarning) {
      activeTargetLabel = 'WARNING: Activist RIB in sights!';
    }

    return {
      gameState: this.gameState,
      difficulty: this.difficulty,
      earnings: this.earnings,
      totalRemainingWhales: this.getTotalRemainingWhales(),
      totalInitialWhales: this.getTotalInitialWhales(),
      totalCaught: this.totalCaught,
      whaleEaters: this.whaleEaters,
      maxWhaleEaters: MAX_WHALE_EATERS,
      demandMultiplier: computeDemandMultiplier(this.whaleEaters),
      ribHits: this.ribHits,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      headingDeg: Math.round(this.headingDeg),
      windKnots: Math.round(this.windKnots),
      linePhase: this.harpoon.phase,
      tension: Math.round(this.harpoon.tension),
      distanceMeters: Math.round(this.harpoon.distanceMeters),
      isReeling: this.isReeling,
      seaRedness: this.seaRedness,
      voyageSeconds: Math.floor(this.voyageSeconds),
      activeTargetLabel,
      species: this.species.map((s) => ({ ...s })),
      endingReason: this.endingReason,
      alertBanner: this.alertBanner ? { ...this.alertBanner } : null,
    };
  }
}
