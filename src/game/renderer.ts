import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  CANNON_PIVOT_X,
  CANNON_PIVOT_Y,
  HORIZON_Y,
  scaleFromDepth,
  WhalingEngine,
  yFromDepth,
} from './engine';
import { SPECIES_MAP } from './species';
import { RibEntity, WhaleEntity } from '../types/game';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mixHex(hexA: string, hexB: string, tRaw: number): string {
  const t = Math.max(0, Math.min(1, tRaw));
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  const r = Math.round(lerp(ar, br, t));
  const g = Math.round(lerp(ag, bg, t));
  const bl = Math.round(lerp(ab, bb, t));
  return `rgb(${r},${g},${bl})`;
}

// Pre-built checkerboard dither patterns for crisp 1994 256-color SVGA feel
const ditherCache = new Map<string, CanvasPattern | null>();

function getDitherPattern(
  ctx: CanvasRenderingContext2D,
  colorA: string,
  colorB: string
): CanvasPattern | null {
  const key = `${colorA}|${colorB}`;
  if (ditherCache.has(key)) return ditherCache.get(key) ?? null;

  const tile = document.createElement('canvas');
  tile.width = 4;
  tile.height = 4;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;

  tctx.fillStyle = colorA;
  tctx.fillRect(0, 0, 4, 4);
  tctx.fillStyle = colorB;
  tctx.fillRect(0, 0, 2, 2);
  tctx.fillRect(2, 2, 2, 2);

  const pat = ctx.createPattern(tile, 'repeat');
  ditherCache.set(key, pat);
  return pat;
}

export function renderScene(ctx: CanvasRenderingContext2D, engine: WhalingEngine) {
  ctx.imageSmoothingEnabled = false;

  drawSkyAndClouds(ctx, engine);
  drawMovingOcean(ctx, engine);
  drawBloodSlicks(ctx, engine);
  drawSeaEntities(ctx, engine);
  drawSplashes(ctx, engine);
  drawCableAndHarpoon(ctx, engine);
  drawRustySteelBow(ctx, engine);
  drawMuzzleSmoke(ctx, engine);
  drawFloatingNotices(ctx, engine);

  if (engine.gameState === 'PLAYING' || engine.gameState === 'PAUSED') {
    drawCrosshair(ctx, engine);
  }
}

function drawSkyAndClouds(ctx: CanvasRenderingContext2D, engine: WhalingEngine) {
  // Authentic 90s SVGA stepped blue sky with dithered transitions
  const bands = [
    { y: 0, h: 36, color: '#5b9ae8', next: '#76b5f0' },
    { y: 36, h: 36, color: '#76b5f0', next: '#9ad3f5' },
    { y: 72, h: 38, color: '#9ad3f5', next: '#c5f2f7' },
    { y: 110, h: HORIZON_Y - 110, color: '#c5f2f7', next: null },
  ];

  for (const b of bands) {
    ctx.fillStyle = b.color;
    ctx.fillRect(0, b.y, CANVAS_WIDTH, b.h);
    if (b.next) {
      const pat = getDitherPattern(ctx, b.color, b.next);
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fillRect(0, b.y + b.h - 10, CANVAS_WIDTH, 10);
      }
    }
  }

  // Pixelated cumulus clouds drifting slowly with wind
  const clouds = [
    { baseX: 40, y: 24, w: 150, h: 28 },
    { baseX: 380, y: 18, w: 170, h: 24 },
    { baseX: 520, y: 52, w: 120, h: 16 },
    { baseX: 210, y: 46, w: 96, h: 15 },
  ];

  for (const c of clouds) {
    const cx = ((c.baseX + engine.cloudOffset * 0.65) % (CANVAS_WIDTH + 200)) - 100;
    drawPixelCloud(ctx, Math.round(cx), c.y, c.w, c.h);
  }

  // Distant pixel seagulls
  const gullBase = (engine.waveTime * 14) % (CANVAS_WIDTH + 80);
  const gulls = [
    { x: (gullBase + 90) % CANVAS_WIDTH, y: 92, phase: 0 },
    { x: (gullBase + 114) % CANVAS_WIDTH, y: 86, phase: 1.4 },
    { x: (CANVAS_WIDTH - gullBase * 0.7 + 440) % CANVAS_WIDTH, y: 102, phase: 2.8 },
  ];
  ctx.fillStyle = '#2c4257';
  for (const g of gulls) {
    const flap = Math.sin(engine.waveTime * 6 + g.phase) > 0 ? -2 : 1;
    const gx = Math.round(g.x);
    const gy = Math.round(g.y);
    ctx.fillRect(gx - 4, gy + flap, 3, 1);
    ctx.fillRect(gx - 1, gy, 3, 2);
    ctx.fillRect(gx + 2, gy + flap, 3, 1);
  }
}

function drawPixelCloud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
) {
  // Subtle shadowed underside
  ctx.fillStyle = '#a4c0db';
  ctx.fillRect(x + 8, y + h - 5, w - 16, 6);
  ctx.fillRect(x + 2, y + h - 2, w - 4, 3);

  // Crisp bright pixel cloud puffs
  ctx.fillStyle = '#f5fbff';
  ctx.fillRect(x + 6, y + Math.floor(h * 0.45), w - 12, Math.ceil(h * 0.42));
  ctx.fillRect(x + Math.floor(w * 0.16), y + Math.floor(h * 0.18), Math.floor(w * 0.34), Math.floor(h * 0.5));
  ctx.fillRect(x + Math.floor(w * 0.42), y, Math.floor(w * 0.3), Math.floor(h * 0.65));
  ctx.fillRect(x + Math.floor(w * 0.65), y + Math.floor(h * 0.28), Math.floor(w * 0.22), Math.floor(h * 0.42));

  // Dithered bottom shadow strip
  const pat = getDitherPattern(ctx, '#f5fbff', '#9dbad6');
  if (pat) {
    ctx.fillStyle = pat;
    ctx.fillRect(x + 6, y + h - 8, w - 12, 4);
  }
}

function drawMovingOcean(ctx: CanvasRenderingContext2D, engine: WhalingEngine) {
  const red = engine.seaRedness;

  // Base ocean gradient shifts smoothly from deep 90s cobalt blue to ominous crimson-red!
  const horizonColor = mixHex('#2379b5', '#961e29', red * 0.88);
  const midColor = mixHex('#185e96', '#7d141f', red * 0.94);
  const deepColor = mixHex('#104370', '#5e0b14', red * 0.96);
  const crestColor = mixHex('#439cd6', '#c93842', red * 0.85);
  const foamColor = mixHex('#e8f8ff', '#ffcbcf', red * 0.65);

  // Fill ocean base
  ctx.fillStyle = deepColor;
  ctx.fillRect(0, HORIZON_Y, CANVAS_WIDTH, CANVAS_HEIGHT - HORIZON_Y);

  // Crisp horizon line
  ctx.fillStyle = mixHex('#1a5d8f', '#6b131c', red * 0.85);
  ctx.fillRect(0, HORIZON_Y, CANVAS_WIDTH, 2);

  // Animated perspective wave bands rolling continuously toward the ship
  const bandCount = 20;
  const scrollPhase = (engine.waveTime * 0.45) % 1;

  for (let i = 0; i < bandCount; i++) {
    const rawT = (i + scrollPhase) / bandCount;
    const t0 = rawT * rawT;
    const rawTNext = Math.min(1, (i + 1 + scrollPhase) / bandCount);
    const t1 = rawTNext * rawTNext;

    const y0 = Math.floor(HORIZON_Y + 2 + t0 * (CANVAS_HEIGHT - HORIZON_Y));
    const y1 = Math.ceil(HORIZON_Y + 2 + t1 * (CANVAS_HEIGHT - HORIZON_Y));
    const bandH = Math.max(2, y1 - y0);

    // Alternate depth shading across moving wave bands
    const depthShade = t0;
    const bandBase =
      depthShade < 0.35
        ? mixHex(horizonColor, midColor, depthShade / 0.35)
        : mixHex(midColor, deepColor, (depthShade - 0.35) / 0.65);

    ctx.fillStyle = bandBase;
    ctx.fillRect(0, y0, CANVAS_WIDTH, bandH);

    // Sinusoidal rolling pixel wave crests across each horizontal row
    const segStep = Math.max(8, Math.round(12 + depthShade * 18));
    const crestAmp = 1.5 + depthShade * 5.5;
    const speedDrift = engine.waveTime * (18 + depthShade * 34) * (i % 2 === 0 ? 1 : -0.75);

    for (let x = 0; x < CANVAS_WIDTH; x += segStep) {
      const waveVal = Math.sin((x + speedDrift) * (0.045 - depthShade * 0.022) + i * 1.9);
      const wy = Math.round(y0 + waveVal * crestAmp);

      // Mid-tone wave highlight ridge
      ctx.fillStyle = crestColor;
      ctx.fillRect(x, wy, segStep - 2, Math.max(1, Math.round(1 + depthShade * 3)));

      // Crisp pixel whitecaps on wave peaks
      if (waveVal > 0.45) {
        const capW = Math.max(4, Math.round(segStep * (0.55 + (waveVal - 0.45))));
        ctx.fillStyle = foamColor;
        ctx.fillRect(x + 2, wy - 1, capW, Math.max(1, Math.round(1 + depthShade * 2)));
      }
    }
  }
}

function drawBloodSlicks(ctx: CanvasRenderingContext2D, engine: WhalingEngine) {
  if (engine.bloodSlicks.length === 0) return;

  const sorted = [...engine.bloodSlicks].sort((a, b) => a.depth - b.depth);

  for (const s of sorted) {
    const life = 1 - s.age / s.maxAge;
    if (life <= 0) continue;

    const sy = Math.round(yFromDepth(s.depth));
    const scale = scaleFromDepth(s.depth);
    const rx = Math.max(6, Math.round(s.radius * scale * 1.45));
    const ry = Math.max(2, Math.round(s.radius * scale * 0.36));

    // Pixelated crimson oval + organic ragged wave streaks
    ctx.save();
    ctx.globalAlpha = Math.min(0.88, life * 1.15);

    // Outer deep crimson wash
    ctx.fillStyle = '#7c0c18';
    drawPixelEllipse(ctx, Math.round(s.x), sy, rx, ry, 2);

    // Inner bright blood core
    ctx.fillStyle = '#b91926';
    drawPixelEllipse(
      ctx,
      Math.round(s.x + Math.sin(engine.waveTime * 2 + s.seed) * 3),
      sy,
      Math.round(rx * 0.68),
      Math.max(2, Math.round(ry * 0.68)),
      2
    );

    // Crimson foam speckles riding the wave crests
    ctx.fillStyle = '#e04850';
    for (let k = -2; k <= 2; k++) {
      const fx = Math.round(s.x + k * (rx * 0.34) + Math.sin(engine.waveTime * 3 + s.seed + k) * 3);
      const fy = sy + ((k * 3) % Math.max(2, ry));
      ctx.fillRect(fx, fy, Math.max(3, Math.round(4 * scale)), 2);
    }

    ctx.restore();
  }
}

function drawPixelEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  step: number
) {
  for (let dy = -ry; dy <= ry; dy += step) {
    const ratio = dy / Math.max(1, ry);
    const span = Math.floor(rx * Math.sqrt(Math.max(0, 1 - ratio * ratio)));
    if (span > 0) {
      ctx.fillRect(cx - span, cy + dy, span * 2, step);
    }
  }
}

function drawSeaEntities(ctx: CanvasRenderingContext2D, engine: WhalingEngine) {
  type Drawable =
    | { kind: 'whale'; depth: number; entity: WhaleEntity }
    | { kind: 'rib'; depth: number; entity: RibEntity };

  const items: Drawable[] = [
    ...engine.whales.map((entity) => ({ kind: 'whale' as const, depth: entity.depth, entity })),
    ...engine.ribs.map((entity) => ({ kind: 'rib' as const, depth: entity.depth, entity })),
  ];

  // Back-to-front painter's sort so activist RIBs physically sit in front of whales!
  items.sort((a, b) => a.depth - b.depth);

  for (const item of items) {
    if (item.kind === 'whale') {
      drawWhale(ctx, item.entity, engine.waveTime, engine.seaRedness);
    } else {
      drawActivistRib(ctx, item.entity, engine.waveTime);
    }
  }
}

function drawWhale(
  ctx: CanvasRenderingContext2D,
  whale: WhaleEntity,
  waveTime: number,
  seaRedness: number
) {
  const cfg = SPECIES_MAP[whale.speciesId];
  const scale = scaleFromDepth(whale.depth);
  const wy = Math.round(yFromDepth(whale.depth));
  const wx = Math.round(whale.x);
  const len = Math.max(18, Math.round(cfg.bodyLength * scale));
  const h = Math.max(7, Math.round(cfg.bodyHeight * scale * whale.surfaceProgress));

  if (h <= 1) return;

  ctx.save();
  ctx.translate(wx, wy);

  // Water spout / blow mist rises above the head!
  if (whale.spoutActive > 0 && whale.surfaceProgress > 0.65) {
    const spoutX = whale.facing * (cfg.id === 'sperm' ? len * 0.36 : len * 0.16);
    const spoutH = (cfg.id === 'blue' ? 40 : cfg.id === 'fin' ? 34 : 26) * scale * Math.min(1, whale.spoutActive * 1.4);
    const mistColor = mixHex('#f0fbff', '#ffe2e2', seaRedness * 0.25);

    ctx.fillStyle = '#c4eaf7';
    ctx.fillRect(Math.round(spoutX - 2 * scale), Math.round(-h - spoutH), Math.max(2, Math.round(4 * scale)), Math.round(spoutH));

    // Pixelated fountain spray crown
    ctx.fillStyle = mistColor;
    const crownY = Math.round(-h - spoutH);
    const spread = Math.round(9 * scale);
    ctx.fillRect(Math.round(spoutX - spread), crownY, spread * 2, Math.max(2, Math.round(4 * scale)));
    ctx.fillRect(Math.round(spoutX - spread - 3 * scale), crownY + Math.round(3 * scale), Math.max(2, Math.round(4 * scale)), Math.max(2, Math.round(5 * scale)));
    ctx.fillRect(Math.round(spoutX + spread - 1 * scale), crownY + Math.round(3 * scale), Math.max(2, Math.round(4 * scale)), Math.max(2, Math.round(5 * scale)));
  }

  // Flip horizontally to match swim direction
  ctx.scale(whale.facing, 1);

  const halfL = Math.round(len / 2);

  // Dark pixel outline silhouette
  ctx.fillStyle = '#141c24';

  if (cfg.id === 'sperm') {
    // Iconic square blocky Sperm Whale head + back hump
    ctx.fillRect(-halfL, -h + 2, len, h);
    ctx.fillRect(Math.round(len * 0.05), -h - 2, Math.round(len * 0.45), h + 2);
    // Main grey body fill
    ctx.fillStyle = cfg.primaryColor;
    ctx.fillRect(-halfL + 2, -h + 4, len - 4, h - 4);
    ctx.fillRect(Math.round(len * 0.07), -h, Math.round(len * 0.41), h);
    // Top highlight ridge
    ctx.fillStyle = cfg.secondaryColor;
    ctx.fillRect(Math.round(len * 0.1), -h + 1, Math.round(len * 0.34), Math.max(2, Math.round(3 * scale)));
    // Eye
    ctx.fillStyle = '#e6eef5';
    ctx.fillRect(Math.round(len * 0.22), -Math.max(3, Math.round(h * 0.4)), 2, 2);
  } else {
    // Streamlined rorqual body (Minke, Sei, Fin, Blue)
    ctx.fillRect(-halfL, -Math.round(h * 0.72), len, Math.round(h * 0.72));
    ctx.fillRect(-Math.round(halfL * 0.72), -h, Math.round(len * 0.72), h);

    ctx.fillStyle = cfg.primaryColor;
    ctx.fillRect(-halfL + 2, -Math.round(h * 0.65), len - 4, Math.round(h * 0.65));
    ctx.fillRect(-Math.round(halfL * 0.66), -h + 2, Math.round(len * 0.66), h - 2);

    // Sunlit dorsal highlight
    ctx.fillStyle = cfg.secondaryColor;
    ctx.fillRect(-Math.round(halfL * 0.55), -h + 2, Math.round(len * 0.52), Math.max(2, Math.round(3 * scale)));

    // Distinctive Blue Whale mottling / Minke band
    if (cfg.id === 'blue') {
      ctx.fillStyle = cfg.bellyColor;
      for (let m = -3; m <= 3; m++) {
        ctx.fillRect(Math.round(m * 8 * scale), -Math.round(h * 0.55), Math.max(2, Math.round(4 * scale)), 2);
      }
    } else if (cfg.id === 'minke') {
      ctx.fillStyle = cfg.bellyColor;
      ctx.fillRect(Math.round(len * 0.08), -Math.round(h * 0.35), Math.max(3, Math.round(7 * scale)), Math.max(2, Math.round(2 * scale)));
    }

    // Curved dorsal fin (taller on Sei and Fin)
    const finH = Math.round((cfg.id === 'sei' ? 9 : cfg.id === 'fin' ? 8 : 5) * scale * whale.surfaceProgress);
    const finX = -Math.round(halfL * 0.38);
    ctx.fillStyle = '#141c24';
    ctx.fillRect(finX - 2, -h - finH, Math.max(4, Math.round(6 * scale)), finH + 2);
    ctx.fillStyle = cfg.primaryColor;
    ctx.fillRect(finX - 1, -h - finH + 1, Math.max(2, Math.round(4 * scale)), finH);

    // Tiny pale eye
    ctx.fillStyle = '#f0f7fc';
    ctx.fillRect(Math.round(halfL * 0.55), -Math.max(3, Math.round(h * 0.36)), 2, 2);
  }

  // Animated Tail Fluke breaking the surface behind the body!
  const tailLift = Math.sin(whale.tailPhase) * 5 * scale + (whale.surging ? 6 * scale : 0);
  if (tailLift > -1 && whale.surfaceProgress > 0.5) {
    const tailX = -halfL - Math.round(7 * scale);
    const tailY = -Math.round(Math.max(2, tailLift + 5 * scale));
    ctx.fillStyle = '#141c24';
    ctx.fillRect(tailX - Math.round(5 * scale), tailY, Math.round(12 * scale), Math.round(7 * scale));
    ctx.fillStyle = cfg.primaryColor;
    ctx.fillRect(tailX - Math.round(4 * scale), tailY + 1, Math.round(4 * scale), Math.round(5 * scale));
    ctx.fillRect(tailX + Math.round(2 * scale), tailY + 1, Math.round(4 * scale), Math.round(5 * scale));
  }

  // Embedded harpoon shaft sticking out when hooked!
  if (whale.state === 'HOOKED') {
    ctx.strokeStyle = '#dce6ef';
    ctx.lineWidth = Math.max(1.5, 2 * scale);
    ctx.beginPath();
    ctx.moveTo(0, -Math.round(h * 0.55));
    ctx.lineTo(-Math.round(6 * scale), -h - Math.round(9 * scale));
    ctx.stroke();

    // Red wound highlight
    ctx.fillStyle = '#d9262e';
    ctx.fillRect(-3, -Math.round(h * 0.65), 6, 4);
  }

  ctx.restore();

  // Churning waterline foam collar around the whale
  const foamW = Math.round(len * 0.65);
  const foamShift = Math.round(Math.sin(waveTime * 5 + whale.id) * 2);
  ctx.fillStyle = whale.state === 'HOOKED' ? '#ffd1d1' : '#e6f7ff';
  ctx.fillRect(wx - foamW + foamShift, wy - 1, foamW * 2, Math.max(2, Math.round(2.5 * scale)));
  if (whale.surging) {
    ctx.fillStyle = '#ff4f58';
    ctx.fillRect(wx - Math.round(foamW * 0.7), wy - 3, Math.round(foamW * 1.4), 2);
  }
}

function drawActivistRib(
  ctx: CanvasRenderingContext2D,
  rib: RibEntity,
  waveTime: number
) {
  const scale = scaleFromDepth(rib.depth);
  const bob = Math.sin(rib.bobPhase) * 2.5 * scale;
  const rx = Math.round(rib.x);
  const ry = Math.round(yFromDepth(rib.depth) + bob);

  ctx.save();
  ctx.translate(rx, ry);
  if (rib.state === 'HIT') {
    ctx.rotate(Math.sin(waveTime * 22) * 0.35);
  }
  ctx.scale(rib.facing, 1);

  const hullW = Math.round(42 * scale);
  const hullH = Math.round(10 * scale);
  const halfW = Math.round(hullW / 2);

  // Outboard engine spray wake behind the RIB
  ctx.fillStyle = '#f2fbff';
  ctx.fillRect(-halfW - Math.round(14 * scale), -2, Math.round(16 * scale), Math.max(2, Math.round(3 * scale)));
  ctx.fillRect(-halfW - Math.round(20 * scale), 0, Math.round(10 * scale), 2);

  // Dark rigid lower hull
  ctx.fillStyle = '#1b2229';
  ctx.fillRect(-halfW + 2, -Math.round(hullH * 0.45), hullW - 4, Math.round(hullH * 0.65));

  // Signature bright safety-orange inflatable pontoon tube (high contrast against blue OR red sea!)
  ctx.fillStyle = '#11161c';
  ctx.fillRect(-halfW - 1, -hullH - 1, hullW + 2, hullH + 1);
  ctx.fillStyle = '#f05a1a';
  ctx.fillRect(-halfW, -hullH, hullW, Math.max(4, hullH - 2));
  ctx.fillStyle = '#ff9a4d';
  ctx.fillRect(-halfW + 3, -hullH + 1, hullW - 8, Math.max(1, Math.round(2.5 * scale)));
  // Black rub-strake stripe along the inflatable tube
  ctx.fillStyle = '#20262e';
  ctx.fillRect(-halfW + 2, -Math.round(hullH * 0.42), hullW - 4, Math.max(1, Math.round(2 * scale)));

  // Outboard motor at stern
  ctx.fillStyle = '#2d3742';
  ctx.fillRect(-halfW - Math.round(4 * scale), -Math.round(hullH * 1.3), Math.max(4, Math.round(6 * scale)), Math.round(hullH * 1.1));

  // Two activist crew figures in yellow oilskins/lifevests
  const crewY = -hullH;
  // Helmsman
  ctx.fillStyle = '#f2c929';
  ctx.fillRect(-Math.round(9 * scale), crewY - Math.round(9 * scale), Math.max(4, Math.round(6 * scale)), Math.round(9 * scale));
  ctx.fillStyle = '#222222';
  ctx.fillRect(-Math.round(8 * scale), crewY - Math.round(12 * scale), Math.max(3, Math.round(4 * scale)), Math.round(3 * scale));

  // Front activist holding waving protest banner!
  ctx.fillStyle = '#f2c929';
  ctx.fillRect(Math.round(2 * scale), crewY - Math.round(10 * scale), Math.max(4, Math.round(6 * scale)), Math.round(10 * scale));
  ctx.fillStyle = '#222222';
  ctx.fillRect(Math.round(3 * scale), crewY - Math.round(13 * scale), Math.max(3, Math.round(4 * scale)), Math.round(3 * scale));

  // Protest banner pole & fluttering white/green flag ("NO WHALING" silhouette)
  const flutter = Math.round(Math.sin(rib.bannerPhase) * 2 * scale);
  const poleX = Math.round(6 * scale);
  const bannerTop = crewY - Math.round(24 * scale);
  const bannerW = Math.max(14, Math.round(22 * scale));
  const bannerH = Math.max(7, Math.round(10 * scale));

  ctx.fillStyle = '#333333';
  ctx.fillRect(poleX, bannerTop, Math.max(1, Math.round(2 * scale)), Math.round(16 * scale));

  ctx.fillStyle = '#111111';
  ctx.fillRect(poleX - Math.round(bannerW * 0.45) - 1, bannerTop - 1 + flutter, bannerW + 2, bannerH + 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(poleX - Math.round(bannerW * 0.45), bannerTop + flutter, bannerW, bannerH);
  // Green stripe + red prohibition dot so it reads cleanly as an activist sign at small scale
  ctx.fillStyle = '#1f9d4c';
  ctx.fillRect(poleX - Math.round(bannerW * 0.4), bannerTop + 2 + flutter, bannerW - 2, Math.max(2, Math.round(2.5 * scale)));
  ctx.fillStyle = '#d62828';
  ctx.fillRect(poleX - Math.round(bannerW * 0.35), bannerTop + Math.round(bannerH * 0.58) + flutter, Math.round(bannerW * 0.7), Math.max(1, Math.round(2 * scale)));

  ctx.restore();
}

function drawSplashes(ctx: CanvasRenderingContext2D, engine: WhalingEngine) {
  for (const p of engine.splashes) {
    const alpha = Math.max(0, 1 - p.age / p.maxAge);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    ctx.restore();
  }
}

function drawCableAndHarpoon(ctx: CanvasRenderingContext2D, engine: WhalingEngine) {
  const h = engine.harpoon;
  if (h.phase === 'READY' || h.phase === 'RELOADING') return;

  const muzzle = engine.getCannonMuzzlePosition();

  // Dynamic steel cable from cannon muzzle to harpoon
  const tensionNorm = h.tension / 100;
  const sag =
    h.phase === 'HOOKED'
      ? Math.max(0, (1 - tensionNorm) * 28)
      : h.phase === 'FLYING'
        ? 18
        : 24;
  const vibration =
    h.phase === 'HOOKED' && h.tension > 72
      ? Math.sin(engine.waveTime * 55) * ((h.tension - 72) / 14)
      : 0;

  const midX = (muzzle.x + h.x) * 0.5;
  const midY = (muzzle.y + h.y) * 0.5 + sag + vibration;

  // Dark outline + steel wire highlight
  ctx.strokeStyle = '#14191f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(muzzle.x, muzzle.y);
  ctx.quadraticCurveTo(midX, midY, h.x, h.y);
  ctx.stroke();

  ctx.strokeStyle = h.tension > 80 ? '#ff9966' : '#c8d4de';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(muzzle.x, muzzle.y);
  ctx.quadraticCurveTo(midX, midY, h.x, h.y);
  ctx.stroke();

  // Draw flying harpoon spearhead
  if (h.phase === 'FLYING' || h.phase === 'REELING_EMPTY') {
    const scale = Math.max(0.45, scaleFromDepth(h.depth));
    const angle = Math.atan2(h.targetY - h.startY, h.targetX - h.startX);

    ctx.save();
    ctx.translate(Math.round(h.x), Math.round(h.y));
    ctx.rotate(angle);

    // Shaft
    ctx.fillStyle = '#14191f';
    ctx.fillRect(-Math.round(14 * scale), -2, Math.round(22 * scale), 4);
    ctx.fillStyle = '#d8e3ec';
    ctx.fillRect(-Math.round(13 * scale), -1, Math.round(20 * scale), 2);

    // Barbed spear tip
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(Math.round(10 * scale), 0);
    ctx.lineTo(Math.round(2 * scale), -Math.round(4 * scale));
    ctx.lineTo(Math.round(4 * scale), 0);
    ctx.lineTo(Math.round(2 * scale), Math.round(4 * scale));
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }
}

function drawRustySteelBow(ctx: CanvasRenderingContext2D, engine: WhalingEngine) {
  const heaveY = Math.round(engine.bowHeave * 6.5);
  const rollX = Math.round(engine.bowRoll * 7.5);
  const rollTilt = engine.bowRoll * 0.022;

  ctx.save();
  ctx.translate(320 + rollX, 360 + heaveY);
  ctx.rotate(rollTilt);
  ctx.translate(-320, -360);

  // Bow geometry vertices matching the approved industrial steel whale-catcher bow mockup
  const prowX = 320;
  const prowY = 266;
  const leftOuterX = -20;
  const leftOuterY = 368;
  const rightOuterX = 660;
  const rightOuterY = 368;

  // 1. Main Steel Deck Surface
  ctx.fillStyle = '#627786';
  ctx.beginPath();
  ctx.moveTo(leftOuterX, 415);
  ctx.lineTo(leftOuterX, leftOuterY + 14);
  ctx.lineTo(prowX, prowY + 26);
  ctx.lineTo(rightOuterX, rightOuterY + 14);
  ctx.lineTo(rightOuterX, 415);
  ctx.closePath();
  ctx.fill();

  // Deck steel plate seams & rivets
  ctx.strokeStyle = '#33424d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(prowX, prowY + 26);
  ctx.lineTo(prowX, 415);
  ctx.moveTo(210, 326);
  ctx.lineTo(135, 415);
  ctx.moveTo(430, 326);
  ctx.lineTo(505, 415);
  ctx.moveTo(95, 368);
  ctx.lineTo(545, 368);
  ctx.stroke();

  // Authentic weathered rust pools & streaks on the steel deck!
  const deckRustSpots = [
    { x: 182, y: 360, w: 36, h: 12 },
    { x: 245, y: 376, w: 48, h: 14 },
    { x: 412, y: 356, w: 32, h: 12 },
    { x: 112, y: 388, w: 44, h: 15 },
    { x: 356, y: 382, w: 38, h: 11 },
    { x: 282, y: 318, w: 22, h: 9 },
  ];
  for (const r of deckRustSpots) {
    ctx.fillStyle = '#7a4528';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = '#995834';
    ctx.fillRect(r.x + 4, r.y + 2, Math.max(4, r.w - 12), Math.max(2, r.h - 5));
  }

  // 2. High Angled Steel Bulwarks (Port & Starboard Walls)
  // Port (left) inner wall
  ctx.fillStyle = '#4e6272';
  ctx.beginPath();
  ctx.moveTo(leftOuterX, leftOuterY);
  ctx.lineTo(prowX, prowY);
  ctx.lineTo(prowX, prowY + 34);
  ctx.lineTo(leftOuterX, leftOuterY + 46);
  ctx.closePath();
  ctx.fill();

  // Starboard (right) inner wall (slightly cooler shadow)
  ctx.fillStyle = '#445766';
  ctx.beginPath();
  ctx.moveTo(prowX, prowY);
  ctx.lineTo(rightOuterX, rightOuterY);
  ctx.lineTo(rightOuterX, rightOuterY + 46);
  ctx.lineTo(prowX, prowY + 34);
  ctx.closePath();
  ctx.fill();

  // Vertical steel structural ribs & rust streaks down the bulwark interior
  for (let i = 1; i <= 6; i++) {
    const t = i / 7;
    // Left ribs
    const lx = Math.round(lerp(leftOuterX + 20, prowX - 24, t));
    const lyTop = Math.round(lerp(leftOuterY - 5, prowY + 6, t));
    const lyBot = lyTop + Math.round(lerp(42, 30, t));
    ctx.fillStyle = '#25313a';
    ctx.fillRect(lx, lyTop, 5, lyBot - lyTop);
    ctx.fillStyle = '#6f8596';
    ctx.fillRect(lx + 5, lyTop, 2, lyBot - lyTop);
    if (i % 2 === 0) {
      ctx.fillStyle = '#874827';
      ctx.fillRect(lx - 6, lyTop + 8, 8, 16);
    }

    // Right ribs
    const rx = Math.round(lerp(prowX + 24, rightOuterX - 20, t));
    const ryTop = Math.round(lerp(prowY + 6, rightOuterY - 5, t));
    const ryBot = ryTop + Math.round(lerp(30, 42, t));
    ctx.fillStyle = '#202b33';
    ctx.fillRect(rx, ryTop, 5, ryBot - ryTop);
    ctx.fillStyle = '#657c8c';
    ctx.fillRect(rx - 2, ryTop, 2, ryBot - ryTop);
    if (i % 2 === 1) {
      ctx.fillStyle = '#824324';
      ctx.fillRect(rx + 4, ryTop + 6, 9, 18);
    }
  }

  // Top steel gunwale cap edge with crisp dark outline
  ctx.strokeStyle = '#151d24';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(leftOuterX, leftOuterY);
  ctx.lineTo(prowX, prowY);
  ctx.lineTo(rightOuterX, rightOuterY);
  ctx.stroke();

  ctx.strokeStyle = '#7e93a3';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(leftOuterX, leftOuterY - 1);
  ctx.lineTo(prowX, prowY - 1);
  ctx.lineTo(rightOuterX, rightOuterY - 1);
  ctx.stroke();

  // 3. Tubular Steel Pipe Handrails (Port & Starboard)
  // Left handrail
  const drawRail = (x1: number, y1: number, x2: number, y2: number, posts: number) => {
    for (let i = 0; i <= posts; i++) {
      const t = i / posts;
      const px = Math.round(lerp(x1, x2, t));
      const py = Math.round(lerp(y1, y2, t));
      ctx.fillStyle = '#151d24';
      ctx.fillRect(px - 2, py - 18, 5, 20);
      ctx.fillStyle = '#7a8f9e';
      ctx.fillRect(px - 1, py - 17, 2, 18);
    }
    ctx.strokeStyle = '#151d24';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x1, y1 - 17);
    ctx.lineTo(x2, y2 - 17);
    ctx.stroke();

    ctx.strokeStyle = '#9bb0bf';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1 - 18);
    ctx.lineTo(x2, y2 - 18);
    ctx.stroke();
  };

  drawRail(44, 348, 252, 286, 3);
  drawRail(388, 286, 596, 348, 3);

  // 4. Starboard Industrial Steel Cable Winch Drum (spins live during Right-Click reel!)
  drawDeckWinch(ctx, 434, 358, engine.winchAngle, engine.harpoon.tension);

  // 5. Centered Pedestal-Mounted Rusty Steel Harpoon Cannon (seen from behind!)
  drawHarpoonCannon(ctx, engine);

  ctx.restore();
}

function drawDeckWinch(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  winchAngle: number,
  tension: number
) {
  // Base steel mounting plate
  ctx.fillStyle = '#151c22';
  ctx.fillRect(x - 42, y + 18, 92, 14);
  ctx.fillStyle = '#475966';
  ctx.fillRect(x - 40, y + 20, 88, 10);
  // Rust accent on base plate
  ctx.fillStyle = '#854525';
  ctx.fillRect(x - 36, y + 22, 18, 6);

  // Left flange cheek
  ctx.fillStyle = '#151c22';
  ctx.beginPath();
  ctx.ellipse(x - 24, y, 13, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#607382';
  ctx.beginPath();
  ctx.ellipse(x - 24, y, 10, 23, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wound steel cable drum
  ctx.fillStyle = '#151c22';
  ctx.fillRect(x - 22, y - 20, 52, 40);
  ctx.fillStyle = '#53626e';
  ctx.fillRect(x - 20, y - 18, 48, 36);

  // Animated wound wire coils shifting subtly with rotation
  const coilShift = Math.floor(((winchAngle * 3) % 4 + 4) % 4);
  for (let cx = x - 18; cx < x + 26; cx += 5) {
    ctx.fillStyle = '#8a9ba8';
    ctx.fillRect(cx, y - 16 + (coilShift % 2), 2, 32);
    ctx.fillStyle = '#2b343b';
    ctx.fillRect(cx + 2, y - 16, 2, 32);
  }

  // Right flange cheek with rotating spokes!
  ctx.fillStyle = '#151c22';
  ctx.beginPath();
  ctx.ellipse(x + 28, y, 13, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = tension > 78 ? '#9e533e' : '#6c808f';
  ctx.beginPath();
  ctx.ellipse(x + 28, y, 10, 23, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rotating ratchet spokes on drum flange
  ctx.strokeStyle = '#1c242b';
  ctx.lineWidth = 2;
  for (let s = 0; s < 3; s++) {
    const a = winchAngle + (s * Math.PI) / 3;
    const dx = Math.cos(a) * 8;
    const dy = Math.sin(a) * 18;
    ctx.beginPath();
    ctx.moveTo(x + 28 - dx, y - dy);
    ctx.lineTo(x + 28 + dx, y + dy);
    ctx.stroke();
  }

  // Motor gearbox cylinder on right
  ctx.fillStyle = '#151c22';
  ctx.fillRect(x + 36, y - 8, 16, 18);
  ctx.fillStyle = '#758896';
  ctx.fillRect(x + 38, y - 6, 12, 14);
}

function drawHarpoonCannon(ctx: CanvasRenderingContext2D, engine: WhalingEngine) {
  const cx = CANNON_PIVOT_X;
  const cy = CANNON_PIVOT_Y;
  const yaw = engine.cannonYaw;
  const pitch = engine.cannonPitch;
  const recoil = engine.harpoon.recoil;

  // 1. Bolted Circular Steel Deck Pedestal
  ctx.fillStyle = '#141b21';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 46, 30, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#586a78';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 45, 27, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  // Pedestal rust stain
  ctx.fillStyle = '#874827';
  ctx.fillRect(cx - 18, cy + 43, 12, 4);

  // Pedestal column
  ctx.fillStyle = '#141b21';
  ctx.fillRect(cx - 17, cy + 12, 34, 34);
  ctx.fillStyle = '#627585';
  ctx.fillRect(cx - 14, cy + 14, 28, 31);
  ctx.fillStyle = '#899ead';
  ctx.fillRect(cx - 11, cy + 15, 6, 29);
  ctx.fillStyle = '#3c4b57';
  ctx.fillRect(cx + 6, cy + 15, 8, 29);

  // Swivel Yoke Arms
  ctx.fillStyle = '#141b21';
  ctx.fillRect(cx - 24, cy - 6, 48, 20);
  ctx.fillStyle = '#536573';
  ctx.fillRect(cx - 21, cy - 4, 42, 16);

  // 2. Pivoting Cast-Steel Harpoon Barrel (seen from behind!)
  const tipX = cx + yaw * (42 - recoil * 10);
  const tipY = cy - (28 + (1 - (pitch + 1) * 0.5) * 22) + recoil * 10;
  const breechX = cx - yaw * 8;
  const breechY = cy + 6 + recoil * 9;

  // Loaded Harpoon Spear protruding from muzzle when READY
  if (engine.harpoon.phase === 'READY') {
    const spearTipX = tipX + yaw * 19;
    const spearTipY = tipY - (14 + (1 - (pitch + 1) * 0.5) * 8);

    ctx.strokeStyle = '#141b21';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(spearTipX, spearTipY);
    ctx.stroke();

    ctx.strokeStyle = '#dde7f0';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(spearTipX, spearTipY);
    ctx.stroke();

    // Barbed tip
    ctx.fillStyle = '#f2f7fc';
    ctx.fillRect(Math.round(spearTipX - 3), Math.round(spearTipY - 3), 6, 6);
  }

  // Barrel outer dark pixel outline
  ctx.strokeStyle = '#12181d';
  ctx.lineWidth = 24;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(breechX, breechY);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();

  // Barrel main steel cylinder
  ctx.strokeStyle = '#5f7180';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.moveTo(breechX, breechY);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();

  // Barrel sunlit top metallic highlight
  ctx.strokeStyle = '#97abbc';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(breechX - 3, breechY - 3);
  ctx.lineTo(tipX - 2, tipY - 2);
  ctx.stroke();

  // Muzzle reinforcing collar ring
  ctx.fillStyle = '#141b21';
  ctx.beginPath();
  ctx.arc(tipX, tipY, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3b4a57';
  ctx.beginPath();
  ctx.arc(tipX, tipY, 7, 0, Math.PI * 2);
  ctx.fill();

  // Rear Breech Cap & Aiming Handle (closest to player!)
  ctx.fillStyle = '#12181d';
  ctx.beginPath();
  ctx.arc(breechX, breechY, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#738594';
  ctx.beginPath();
  ctx.arc(breechX, breechY, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#475763';
  ctx.beginPath();
  ctx.arc(breechX, breechY, 7, 0, Math.PI * 2);
  ctx.fill();
  // Rust smudge on rear breech
  ctx.fillStyle = '#8a4827';
  ctx.fillRect(Math.round(breechX + 4), Math.round(breechY + 3), 6, 5);

  // Rear iron sight post + grip handle
  ctx.fillStyle = '#141b21';
  ctx.fillRect(Math.round(breechX - 3), Math.round(breechY + 12), 6, 12);
  ctx.fillStyle = '#8b5733';
  ctx.fillRect(Math.round(breechX - 2), Math.round(breechY + 13), 4, 10);
}

function drawMuzzleSmoke(ctx: CanvasRenderingContext2D, engine: WhalingEngine) {
  for (const s of engine.smoke) {
    const life = Math.max(0, 1 - s.age / s.maxAge);
    ctx.save();
    ctx.globalAlpha = life * 0.72;
    ctx.fillStyle = '#dce4eb';
    const r = Math.round(s.radius);
    ctx.fillRect(Math.round(s.x - r), Math.round(s.y - r), r * 2, r * 2);
    ctx.fillStyle = '#a5b3bf';
    ctx.fillRect(Math.round(s.x - r + 2), Math.round(s.y + 1), Math.max(2, r * 2 - 4), Math.max(2, r - 1));
    ctx.restore();
  }
}

function drawFloatingNotices(ctx: CanvasRenderingContext2D, engine: WhalingEngine) {
  ctx.font = 'bold 11px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';

  for (const n of engine.notices) {
    const alpha = Math.min(1, (1 - n.age / n.maxAge) * 1.6);
    ctx.save();
    ctx.globalAlpha = alpha;
    const tx = Math.round(n.x);
    const ty = Math.round(n.y);
    ctx.fillStyle = '#000000';
    ctx.fillText(n.text, tx + 1, ty + 1);
    ctx.fillText(n.text, tx - 1, ty);
    ctx.fillStyle = n.color;
    ctx.fillText(n.text, tx, ty);
    ctx.restore();
  }
}

function drawCrosshair(ctx: CanvasRenderingContext2D, engine: WhalingEngine) {
  const x = Math.round(engine.aimX);
  const y = Math.round(engine.aimY);
  const isWarn = engine.hoverRibWarning;
  const isBusy = engine.harpoon.phase !== 'READY';

  ctx.save();

  // Classic crisp pixel reticle matching the approved concept mockup
  const outerColor = isWarn ? '#ff2a2a' : isBusy ? '#303b45' : '#000000';
  const innerColor = isWarn ? '#fff200' : isBusy ? '#a0b2c2' : '#ffffff';

  // White inner shadow ring for readability on both blue AND blood-red seas
  ctx.strokeStyle = innerColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, 12, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = outerColor;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, 12, 0, Math.PI * 2);
  ctx.stroke();

  // Crosshair ticks
  ctx.fillStyle = innerColor;
  ctx.fillRect(x - 19, y - 1, 13, 3);
  ctx.fillRect(x + 7, y - 1, 13, 3);
  ctx.fillRect(x - 1, y - 19, 3, 13);
  ctx.fillRect(x - 1, y + 7, 3, 13);

  ctx.fillStyle = outerColor;
  ctx.fillRect(x - 18, y, 11, 1);
  ctx.fillRect(x + 8, y, 11, 1);
  ctx.fillRect(x, y - 18, 1, 11);
  ctx.fillRect(x, y + 8, 1, 11);

  // Center pip
  ctx.fillStyle = isWarn ? '#ff2a2a' : '#000000';
  ctx.fillRect(x - 1, y - 1, 2, 2);

  // Instant visual caution if player aims directly at an activist RIB boat
  if (isWarn) {
    ctx.font = 'bold 10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#000000';
    ctx.fillText('ACTIVIST RIB!', x + 1, y + 26);
    ctx.fillStyle = '#ffeb3b';
    ctx.fillText('ACTIVIST RIB!', x, y + 25);
  }

  ctx.restore();
}
