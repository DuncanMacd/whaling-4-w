import React from 'react';
import { HudSnapshot } from '../types/game';

interface Win95StatusBarProps {
  hud: HudSnapshot;
}

export const Win95StatusBar: React.FC<Win95StatusBarProps> = ({ hud }) => {
  // Semicircular wind gauge angle (-72deg = strong West, +72deg = strong East)
  const windNorm = Math.max(-1, Math.min(1, hud.windKnots / 26));
  const windAngle = windNorm * 70;
  const windLabel =
    hud.windKnots === 0
      ? 'Calm'
      : `${Math.abs(hud.windKnots)}kt ${hud.windKnots > 0 ? 'E' : 'W'}`;

  const eatersPct = Math.round((hud.whaleEaters / hud.maxWhaleEaters) * 100);
  const priceFactorPct = Math.round(hud.demandMultiplier * 100);

  // Explicit text status for Line Tension (never hue-only)
  let tensionLabel = 'READY';
  if (hud.linePhase === 'FLYING') {
    tensionLabel = 'AWAY';
  } else if (hud.linePhase === 'RELOADING') {
    tensionLabel = 'RELOAD';
  } else if (hud.linePhase === 'REELING_EMPTY') {
    tensionLabel = hud.isReeling ? 'REELING' : 'HOLD RMB';
  } else if (hud.linePhase === 'HOOKED') {
    if (hud.tension >= 82) tensionLabel = 'SNAP RISK';
    else if (hud.tension >= 60) tensionLabel = 'HIGH';
    else if (hud.isReeling) tensionLabel = 'PULLING';
    else tensionLabel = 'SLACK';
  }

  const totalSegments = 14;
  const filledSegments = Math.round((hud.tension / 100) * totalSegments);

  return (
    <div className="bg-[#c0c0c0] border-t-2 border-white px-2 py-1.5 select-none">
      <div className="grid grid-cols-[64px_88px_1fr_1fr_176px] gap-1.5 items-stretch">
        {/* 1. Classic Pixel Compass */}
        <div
          className="win95-sunken flex flex-col items-center justify-center p-1 bg-[#c8c8c8]"
          title={`Ship Heading: ${hud.headingDeg}°`}
        >
          <svg viewBox="0 0 56 56" className="w-12 h-12" aria-label="Ship Compass">
            <circle cx="28" cy="28" r="24" fill="#e8ecef" stroke="#222222" strokeWidth="2.5" />
            <circle cx="28" cy="28" r="21" fill="none" stroke="#808080" strokeWidth="1" />
            <text x="28" y="13" textAnchor="middle" fontSize="8" fontWeight="bold" fill="#000000">
              N
            </text>
            <text x="28" y="49" textAnchor="middle" fontSize="8" fontWeight="bold" fill="#000000">
              S
            </text>
            <text x="45" y="31" textAnchor="middle" fontSize="8" fontWeight="bold" fill="#000000">
              E
            </text>
            <text x="11" y="31" textAnchor="middle" fontSize="8" fontWeight="bold" fill="#000000">
              W
            </text>
            <g transform={`rotate(${hud.headingDeg} 28 28)`}>
              <polygon points="28,12 31.5,28 24.5,28" fill="#cc1f1f" stroke="#111" strokeWidth="0.8" />
              <polygon points="28,44 31.5,28 24.5,28" fill="#2d3a45" stroke="#111" strokeWidth="0.8" />
              <circle cx="28" cy="28" r="2.6" fill="#d9d9d9" stroke="#111" strokeWidth="1" />
            </g>
          </svg>
        </div>

        {/* 2. Classic Wind Gauge */}
        <div
          className="win95-sunken flex flex-col items-center justify-between px-1.5 py-1 bg-[#c8c8c8]"
          title={`Crosswind: ${windLabel}`}
        >
          <div className="flex items-center justify-between w-full text-[11px] font-bold leading-none">
            <span>Wind</span>
            <span className="font-win-mono text-[10px] font-semibold">{windLabel}</span>
          </div>
          <svg viewBox="0 0 80 42" className="w-[74px] h-[36px]" aria-label="Wind Gauge">
            <path d="M 8 38 A 32 32 0 0 1 28 9 L 40 38 Z" fill="#2ca842" stroke="#111" strokeWidth="1.2" />
            <path d="M 28 9 A 32 32 0 0 1 52 9 L 40 38 Z" fill="#e69d22" stroke="#111" strokeWidth="1.2" />
            <path d="M 52 9 A 32 32 0 0 1 72 38 L 40 38 Z" fill="#d92626" stroke="#111" strokeWidth="1.2" />
            <path d="M 8 38 A 32 32 0 0 1 72 38" fill="none" stroke="#111" strokeWidth="2" />
            <line x1="6" y1="38" x2="74" y2="38" stroke="#111" strokeWidth="2" />
            <g transform={`rotate(${windAngle} 40 38)`}>
              <polygon points="40,10 42.5,38 37.5,38" fill="#1a1a1a" />
              <circle cx="40" cy="38" r="3.2" fill="#555555" stroke="#111" strokeWidth="1" />
            </g>
          </svg>
        </div>

        {/* 3. Whales Remaining & Whale Eaters Market Pool */}
        <div className="grid grid-rows-2 gap-1">
          <div className="win95-sunken px-2 py-0.5 flex items-center justify-between bg-[#d4d0c8]">
            <span className="text-[11px] font-bold text-black">Whales Left:</span>
            <span className="font-win-mono text-[12px] font-bold text-[#000080]">
              {hud.totalRemainingWhales}
              <span className="text-[10px] text-[#555555] font-normal">/{hud.totalInitialWhales}</span>
            </span>
          </div>
          <div className="win95-sunken px-2 py-0.5 flex items-center justify-between bg-[#d4d0c8]">
            <span className="text-[11px] font-bold text-black">Whale Eaters:</span>
            <span
              className={`font-win-mono text-[12px] font-bold ${
                eatersPct <= 25
                  ? 'text-[#b81414]'
                  : eatersPct <= 55
                    ? 'text-[#9c5a00]'
                    : 'text-[#115e28]'
              }`}
              title={`Price Demand Multiplier: ${priceFactorPct}%`}
            >
              {hud.whaleEaters.toLocaleString()}
              <span className="text-[10px] font-normal text-[#444444]"> ({priceFactorPct}%)</span>
            </span>
          </div>
        </div>

        {/* 4. Earnings & Live Target / Sea Status */}
        <div className="grid grid-rows-2 gap-1">
          <div className="win95-sunken px-2 py-0.5 flex items-center justify-between bg-[#d4d0c8]">
            <span className="text-[11px] font-bold text-black">Earnings:</span>
            <span className="font-win-mono text-[12px] font-bold text-[#0d5c1e]">
              ${hud.earnings.toLocaleString()}
            </span>
          </div>
          <div className="win95-sunken px-2 py-0.5 flex items-center justify-between gap-2 bg-[#d4d0c8] overflow-hidden">
            <span
              className={`text-[11px] font-semibold truncate ${
                hud.activeTargetLabel.includes('WARNING') || hud.activeTargetLabel.includes('SURGING')
                  ? 'text-[#b81414]'
                  : 'text-[#1b2b3a]'
              }`}
              title={hud.activeTargetLabel}
            >
              {hud.activeTargetLabel}
            </span>
            {hud.seaRedness >= 0.45 && (
              <span className="font-win-mono text-[10px] font-bold text-[#9c1118] shrink-0">
                RED SEA
              </span>
            )}
          </div>
        </div>

        {/* 5. Line Tension Gauge & Direct Mouse Legend (Strictly NO Fire/Reel Buttons!) */}
        <div className="win95-sunken px-2 py-1 flex flex-col justify-between bg-[#c8c8c8]">
          <div className="flex items-center justify-between text-[11px] leading-none">
            <span className="font-bold text-black">Line Tension</span>
            <span
              className={`font-win-mono text-[10px] font-bold ${
                tensionLabel === 'SNAP RISK'
                  ? 'text-[#c41414]'
                  : tensionLabel === 'HIGH'
                    ? 'text-[#a85b00]'
                    : 'text-[#000080]'
              }`}
            >
              {tensionLabel}
            </span>
          </div>

          <div
            className="win95-sunken-white p-[2px] grid gap-[2px] bg-[#1a1f24]"
            style={{ gridTemplateColumns: `repeat(${totalSegments}, minmax(0, 1fr))` }}
            aria-label={`Line tension ${hud.tension} percent`}
          >
            {Array.from({ length: totalSegments }).map((_, idx) => {
              const active = idx < filledSegments;
              let color = '#394652';
              if (active) {
                if (idx >= 11) color = '#df2929';
                else if (idx >= 8) color = '#e69d22';
                else color = '#2da84f';
              }
              return <div key={idx} className="h-[11px]" style={{ backgroundColor: color }} />;
            })}
          </div>

          <div className="flex items-center justify-between text-[10px] font-bold text-[#1f1f1f] leading-none pt-0.5">
            <span>LMB: Fire</span>
            <span>RMB: Reel</span>
          </div>
        </div>
      </div>
    </div>
  );
};
