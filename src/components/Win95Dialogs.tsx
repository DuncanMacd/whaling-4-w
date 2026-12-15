import React, { useState } from 'react';
import {
  DialogType,
  Difficulty,
  HighScoreEntry,
  HudSnapshot,
} from '../types/game';
import {
  computeSpeciesPrice,
  DIFFICULTY_PRESETS,
  SPECIES_MAP,
} from '../game/species';
import { retroAudio } from '../game/sound';
import harpoonIconUrl from '../assets/images/whaling_harpoon_icon_1797372007085.jpg';

interface Win95DialogShellProps {
  title: string;
  onClose?: () => void;
  widthClass?: string;
  children: React.ReactNode;
}

const Win95DialogShell: React.FC<Win95DialogShellProps> = ({
  title,
  onClose,
  widthClass = 'w-[460px]',
  children,
}) => (
  <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/35 p-3">
    <div className={`win95-window max-w-full ${widthClass} flex flex-col`}>
      <div className="win95-titlebar px-2 py-1 flex items-center justify-between gap-2">
        <span className="text-[12px] font-bold tracking-wide truncate">{title}</span>
        {onClose && (
          <button
            type="button"
            onClick={() => {
              retroAudio.playMenuClick();
              onClose();
            }}
            aria-label="Close dialog"
            className="win95-btn w-[18px] h-[16px] flex items-center justify-center text-[11px] font-bold leading-none"
          >
            ×
          </button>
        )}
      </div>
      <div className="p-3.5 text-[12px] text-black">{children}</div>
    </div>
  </div>
);

interface TitleDialogProps {
  difficulty: Difficulty;
  onSelectDifficulty: (d: Difficulty) => void;
  onStart: () => void;
  onOpenDialog: (d: DialogType) => void;
}

export const TitleDialog: React.FC<TitleDialogProps> = ({
  difficulty,
  onSelectDifficulty,
  onStart,
  onOpenDialog,
}) => (
  <Win95DialogShell title="Whaling for Windows — New Voyage" widthClass="w-[480px]">
    <div className="flex items-start gap-3 mb-3">
      <img
        src={harpoonIconUrl}
        alt="Whaling for Windows harpoon gun icon"
        referrerPolicy="no-referrer"
        className="win95-sunken w-14 h-14 shrink-0 object-cover pixel-canvas"
      />
      <div>
        <h2 className="font-win-pixel text-[15px] text-[#000080] leading-snug">
          Whaling for Windows
        </h2>
        <p className="text-[12px] text-[#222222] mt-1 leading-relaxed">
          Take the bow harpoon cannon of a rusty whale-catcher. Five whale species roam the sea—as
          you kill each species, its price rises while sightings grow rarer. Avoid activist RIB
          boats or public outrage will wipe out your Whale Eaters!
        </p>
      </div>
    </div>

    <div className="win95-sunken bg-[#d8d4cc] p-2.5 mb-3">
      <div className="text-[11px] font-bold mb-1.5 text-[#000080]">Select Sea Conditions</div>
      <div className="space-y-1.5">
        {(['calm', 'atlantic', 'arctic'] as Difficulty[]).map((diff) => {
          const preset = DIFFICULTY_PRESETS[diff];
          const selected = difficulty === diff;
          return (
            <label
              key={diff}
              className={`flex items-start gap-2 p-1.5 cursor-pointer border ${
                selected ? 'bg-[#000080] text-white border-black' : 'bg-[#ece9e2] border-[#999999]'
              }`}
            >
              <input
                type="radio"
                name="difficulty"
                checked={selected}
                onChange={() => {
                  retroAudio.playMenuClick();
                  onSelectDifficulty(diff);
                }}
                className="mt-0.5"
              />
              <div>
                <div className="text-[12px] font-bold leading-tight">{preset.label}</div>
                <div
                  className={`text-[11px] leading-snug ${
                    selected ? 'text-[#d9e8ff]' : 'text-[#444444]'
                  }`}
                >
                  {preset.summary}
                </div>
              </div>
            </label>
          );
        })}
      </div>
    </div>

    <div className="win95-sunken-white px-2.5 py-2 mb-3 text-[11px] leading-relaxed">
      <div className="font-bold text-[#000080] mb-0.5">Direct Mouse Controls</div>
      <div>
        <strong>Move Mouse</strong> over the sea to aim · <strong>Left-Click</strong> to fire
        harpoon · <strong>Hold Right-Click</strong> to reel in cable (ease off if tension peaks).
      </div>
    </div>

    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            retroAudio.playMenuClick();
            onOpenDialog('CONTROLS');
          }}
          className="win95-btn px-3 py-1 text-[12px] whitespace-nowrap"
        >
          Field Guide
        </button>
        <button
          type="button"
          onClick={() => {
            retroAudio.playMenuClick();
            onOpenDialog('HIGH_SCORES');
          }}
          className="win95-btn px-3 py-1 text-[12px] whitespace-nowrap"
        >
          High Scores
        </button>
      </div>
      <button
        type="button"
        onClick={() => {
          retroAudio.playMenuClick();
          onStart();
        }}
        className="win95-btn px-5 py-1.5 text-[12px] font-bold whitespace-nowrap"
      >
        Start Voyage
      </button>
    </div>
  </Win95DialogShell>
);

interface MarketDialogProps {
  hud: HudSnapshot;
  onClose: () => void;
}

export const MarketDialog: React.FC<MarketDialogProps> = ({ hud, onClose }) => {
  const demandPct = Math.round(hud.demandMultiplier * 100);

  return (
    <Win95DialogShell title="Whale Market & Species Ledger" onClose={onClose} widthClass="w-[540px]">
      <div className="win95-sunken bg-[#d8d4cc] p-2 mb-3 flex items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold text-[#000080]">Whale Eaters (Market Demand)</div>
          <div className="text-[11px] text-[#333333]">
            Hitting activist RIB boats drives buyers away and crashes whale prices.
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="font-win-mono text-[14px] font-bold text-black">
            {hud.whaleEaters.toLocaleString()} / {hud.maxWhaleEaters.toLocaleString()}
          </div>
          <div className="font-win-mono text-[11px] font-bold text-[#000080]">
            Price Factor: {demandPct}%
          </div>
        </div>
      </div>

      <div className="win95-sunken-white overflow-hidden mb-3">
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="bg-[#c0c0c0] border-b border-[#808080] text-left">
              <th className="py-1 px-2 font-bold">Species</th>
              <th className="py-1 px-2 font-bold text-right">Left</th>
              <th className="py-1 px-2 font-bold text-right">Killed</th>
              <th className="py-1 px-2 font-bold">Sightings</th>
              <th className="py-1 px-2 font-bold text-right">Current Price</th>
            </tr>
          </thead>
          <tbody>
            {hud.species.map((s) => {
              const ratio = s.remainingPop / s.initialPop;
              const rarity =
                s.remainingPop === 0
                  ? 'EXTINCT'
                  : ratio <= 0.25
                    ? 'Very Rare'
                    : ratio <= 0.55
                      ? 'Scarce'
                      : 'Common';
              const price = computeSpeciesPrice(s, hud.whaleEaters);
              const cfg = SPECIES_MAP[s.id];

              return (
                <tr
                  key={s.id}
                  className="border-b border-[#e0e0e0] last:border-b-0 odd:bg-white even:bg-[#f5f5f5]"
                >
                  <td className="py-1.5 px-2">
                    <div className="font-bold text-black">{s.name}</div>
                    <div className="text-[10px] text-[#555555]">{cfg.description}</div>
                  </td>
                  <td className="py-1.5 px-2 text-right font-win-mono font-bold">
                    {s.remainingPop}/{s.initialPop}
                  </td>
                  <td className="py-1.5 px-2 text-right font-win-mono">{s.killedCount}</td>
                  <td
                    className={`py-1.5 px-2 font-bold ${
                      rarity === 'EXTINCT'
                        ? 'text-[#b81414]'
                        : rarity === 'Very Rare'
                          ? 'text-[#9c5a00]'
                          : 'text-[#1b4d2b]'
                    }`}
                  >
                    {rarity}
                  </td>
                  <td className="py-1.5 px-2 text-right font-win-mono font-bold text-[#0d5c1e]">
                    {s.remainingPop === 0 ? '—' : `$${price.toLocaleString()}`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end">
        <button type="button" onClick={onClose} className="win95-btn px-5 py-1 text-[12px] font-bold">
          Close
        </button>
      </div>
    </Win95DialogShell>
  );
};

interface HighScoresDialogProps {
  scores: HighScoreEntry[];
  onClear: () => void;
  onClose: () => void;
}

export const HighScoresDialog: React.FC<HighScoresDialogProps> = ({
  scores,
  onClear,
  onClose,
}) => (
  <Win95DialogShell title="Whaling for Windows — High Scores" onClose={onClose} widthClass="w-[520px]">
    <div className="win95-sunken-white min-h-[160px] max-h-[260px] overflow-y-auto mb-3">
      {scores.length === 0 ? (
        <div className="p-6 text-center text-[#555555]">
          No completed voyages recorded yet. Finish a voyage to post your earnings!
        </div>
      ) : (
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="bg-[#c0c0c0] border-b border-[#808080] text-left">
              <th className="py-1 px-2">#</th>
              <th className="py-1 px-2">Captain</th>
              <th className="py-1 px-2 text-right">Earnings</th>
              <th className="py-1 px-2 text-right">Caught</th>
              <th className="py-1 px-2">Outcome</th>
              <th className="py-1 px-2">Seas</th>
            </tr>
          </thead>
          <tbody>
            {scores.map((row, idx) => (
              <tr key={row.id} className="border-b border-[#e5e5e5] odd:bg-white even:bg-[#f4f4f4]">
                <td className="py-1 px-2 font-win-mono">{idx + 1}.</td>
                <td className="py-1 px-2 font-bold">{row.captainName}</td>
                <td className="py-1 px-2 text-right font-win-mono font-bold text-[#0d5c1e]">
                  ${row.earnings.toLocaleString()}
                </td>
                <td className="py-1 px-2 text-right font-win-mono">{row.whalesCaught}</td>
                <td className="py-1 px-2">
                  {row.endingReason === 'ALL_WHALES_KILLED' ? 'All Killed' : 'No Eaters'}
                </td>
                <td className="py-1 px-2 capitalize">{row.difficulty}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>

    <div className="flex items-center justify-between">
      <button
        type="button"
        disabled={scores.length === 0}
        onClick={() => {
          retroAudio.playMenuClick();
          onClear();
        }}
        className="win95-btn px-3 py-1 text-[12px] disabled:opacity-50"
      >
        Clear Scores
      </button>
      <button type="button" onClick={onClose} className="win95-btn px-5 py-1 text-[12px] font-bold">
        OK
      </button>
    </div>
  </Win95DialogShell>
);

export const ControlsDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <Win95DialogShell title="Controls & Field Guide" onClose={onClose} widthClass="w-[480px]">
    <div className="space-y-2.5 text-[12px] leading-relaxed mb-3">
      <div className="win95-sunken-white p-2.5">
        <div className="font-bold text-[#000080] mb-1">Mouse & Keyboard Controls</div>
        <ul className="space-y-1 text-[11px] list-disc pl-4">
          <li>
            <strong>Mouse Move</strong>: Move the harpoon sight and swivel the bow cannon.
          </li>
          <li>
            <strong>Left-Click (on ocean)</strong>: Fire the harpoon. Account for crosswind shown on
            the Wind gauge!
          </li>
          <li>
            <strong>Hold Right-Click</strong>: Engage the steel deck winch to reel in hooked whales
            or retrieve missed harpoons.
          </li>
          <li>
            <strong>P / Esc</strong>: Pause or resume voyage · <strong>Tab</strong>: Open Market
            Ledger.
          </li>
        </ul>
      </div>

      <div className="win95-sunken-white p-2.5">
        <div className="font-bold text-[#000080] mb-1">Scarcity, Whale Eaters & Activist RIBs</div>
        <ul className="space-y-1 text-[11px] list-disc pl-4">
          <li>
            <strong>Scarcity Pricing</strong>: Each whale species grows more valuable every time you
            kill one, but remaining whales of that species surface less frequently.
          </li>
          <li>
            <strong>Activist RIB Boats</strong>: Fast orange inflatable boats rush between your
            cannon and whales. Do <strong>not</strong> shoot them—every RIB hit slashes Whale Eaters
            and collapses whale prices!
          </li>
          <li>
            <strong>Blood on the Sea</strong>: Striking whales stains the moving waves crimson.
            Rapid hunting turns the entire ocean red before slowly clearing back to blue.
          </li>
          <li>
            <strong>Ending the Voyage</strong>: The game ends when all 36 whales are killed OR when
            Whale Eaters drop to 0.
          </li>
        </ul>
      </div>
    </div>

    <div className="flex justify-end">
      <button type="button" onClick={onClose} className="win95-btn px-5 py-1 text-[12px] font-bold">
        OK
      </button>
    </div>
  </Win95DialogShell>
);

export const AboutDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <Win95DialogShell title="About Whaling for Windows" onClose={onClose} widthClass="w-[410px]">
    <div className="flex items-start gap-3 mb-3">
      <img
        src={harpoonIconUrl}
        alt="Whaling for Windows harpoon gun icon"
        referrerPolicy="no-referrer"
        className="win95-sunken w-14 h-14 shrink-0 object-cover pixel-canvas"
      />
      <div>
        <div className="font-bold text-[14px]">Whaling for Windows</div>
        <div className="text-[11px] text-[#444444]">Version 1.0 (SVGA 256-Color Edition)</div>
        <p className="text-[11px] mt-2 leading-relaxed">
          Inspired by classic 1990s Windows PC shareware and maritime arcade simulations. Crafted
          for modern browsers with authentic beveled chrome, procedural pixel seas, and synthesized
          Sound Blaster effects.
        </p>
      </div>
    </div>
    <div className="border-t border-[#808080] border-b border-b-white my-2.5" />
    <div className="flex items-center justify-between text-[11px] text-[#444444]">
      <span>640×400 Pixel Mode · Sound Blaster Ready</span>
      <button type="button" onClick={onClose} className="win95-btn px-5 py-1 text-[12px] font-bold">
        OK
      </button>
    </div>
  </Win95DialogShell>
);

interface GameOverDialogProps {
  hud: HudSnapshot;
  onSaveScore: (captainName: string) => void;
  onPlayAgain: () => void;
}

export const GameOverDialog: React.FC<GameOverDialogProps> = ({
  hud,
  onSaveScore,
  onPlayAgain,
}) => {
  const [captainName, setCaptainName] = useState('Capt. Ahab');
  const [saved, setSaved] = useState(false);

  const isExtinction = hud.endingReason === 'ALL_WHALES_KILLED';
  const accuracy =
    hud.shotsFired > 0 ? Math.round((hud.shotsHit / hud.shotsFired) * 100) : 0;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (saved) return;
    retroAudio.playMenuClick();
    onSaveScore(captainName.trim() || 'Anonymous');
    setSaved(true);
  };

  return (
    <Win95DialogShell
      title={
        isExtinction
          ? 'Voyage Complete — All Whales Killed'
          : 'Voyage Ended — No Whale Eaters Left'
      }
      widthClass="w-[500px]"
    >
      <div
        className={`win95-sunken p-2.5 mb-3 ${
          isExtinction ? 'bg-[#e6dfd3]' : 'bg-[#f2dede]'
        }`}
      >
        <div
          className={`font-win-pixel text-[13px] ${
            isExtinction ? 'text-[#000080]' : 'text-[#9e1414]'
          }`}
        >
          {isExtinction
            ? 'THE SEAS ARE EMPTY'
            : 'MARKET COLLAPSE — ZERO WHALE EATERS'}
        </div>
        <p className="text-[11px] mt-1 leading-relaxed">
          {isExtinction
            ? 'Every last whale across all five species has been harpooned. The ledger is closed.'
            : 'Public outrage over activist RIB boat strikes drove the last Whale Eaters away. Nobody will buy your catch.'}
        </p>
      </div>

      <div className="grid grid-cols-4 gap-1.5 mb-3">
        <div className="win95-sunken-white p-2 text-center">
          <div className="text-[10px] text-[#555555]">Total Earnings</div>
          <div className="font-win-mono text-[13px] font-bold text-[#0d5c1e]">
            ${hud.earnings.toLocaleString()}
          </div>
        </div>
        <div className="win95-sunken-white p-2 text-center">
          <div className="text-[10px] text-[#555555]">Whales Killed</div>
          <div className="font-win-mono text-[13px] font-bold">
            {hud.totalCaught}/{hud.totalInitialWhales}
          </div>
        </div>
        <div className="win95-sunken-white p-2 text-center">
          <div className="text-[10px] text-[#555555]">RIBs Struck</div>
          <div className="font-win-mono text-[13px] font-bold text-[#b81414]">{hud.ribHits}</div>
        </div>
        <div className="win95-sunken-white p-2 text-center">
          <div className="text-[10px] text-[#555555]">Accuracy</div>
          <div className="font-win-mono text-[13px] font-bold">{accuracy}%</div>
        </div>
      </div>

      <div className="win95-sunken-white p-2 mb-3">
        <div className="text-[11px] font-bold text-[#000080] mb-1">Species Catch Breakdown</div>
        <div className="grid grid-cols-5 gap-1 text-center text-[11px]">
          {hud.species.map((s) => (
            <div key={s.id} className="bg-[#f0f0f0] border border-[#cccccc] py-1 px-1">
              <div className="font-bold truncate">{s.name.replace(' Whale', '')}</div>
              <div className="font-win-mono text-[11px]">
                {s.killedCount}/{s.initialPop}
              </div>
            </div>
          ))}
        </div>
      </div>

      <form onSubmit={handleSave} className="flex items-center gap-2 mb-3">
        <label htmlFor="captain-name" className="text-[11px] font-bold whitespace-nowrap">
          Captain Name:
        </label>
        <input
          id="captain-name"
          type="text"
          maxLength={20}
          disabled={saved}
          value={captainName}
          onChange={(e) => setCaptainName(e.target.value)}
          className="win95-sunken-white px-2 py-0.5 text-[12px] flex-1 min-w-0"
        />
        <button
          type="submit"
          disabled={saved}
          className="win95-btn px-3 py-1 text-[11px] font-bold whitespace-nowrap disabled:opacity-60"
        >
          {saved ? 'Recorded' : 'Save Score'}
        </button>
      </form>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => {
            retroAudio.playMenuClick();
            onPlayAgain();
          }}
          className="win95-btn px-5 py-1.5 text-[12px] font-bold"
        >
          Play Again
        </button>
      </div>
    </Win95DialogShell>
  );
};
