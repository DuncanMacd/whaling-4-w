import React, { useEffect, useRef, useState } from 'react';
import { DialogType, Difficulty, GameState, UserSettings } from '../types/game';
import { retroAudio } from '../game/sound';

interface Win95MenuBarProps {
  gameState: GameState;
  difficulty: Difficulty;
  settings: UserSettings;
  onNewVoyage: () => void;
  onSelectDifficulty: (difficulty: Difficulty) => void;
  onTogglePause: () => void;
  onOpenDialog: (dialog: DialogType) => void;
  onToggleSound: () => void;
  onToggleScanlines: () => void;
  onResetScores: () => void;
}

type MenuKey = 'file' | 'game' | 'market' | 'options' | 'help' | null;

export const Win95MenuBar: React.FC<Win95MenuBarProps> = ({
  gameState,
  difficulty,
  settings,
  onNewVoyage,
  onSelectDifficulty,
  onTogglePause,
  onOpenDialog,
  onToggleSound,
  onToggleScanlines,
  onResetScores,
}) => {
  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, []);

  const trigger = (fn: () => void) => {
    retroAudio.playMenuClick();
    setOpenMenu(null);
    fn();
  };

  const toggleMenu = (key: MenuKey) => {
    retroAudio.playMenuClick();
    setOpenMenu((prev) => (prev === key ? null : key));
  };

  const itemCls =
    'w-full text-left px-4 py-1 flex items-center justify-between gap-6 text-[12px] text-black hover:bg-[#000080] hover:text-white whitespace-nowrap cursor-pointer';

  const renderTopButton = (key: Exclude<MenuKey, null>, underlineChar: string, rest: string) => (
    <button
      type="button"
      onClick={() => toggleMenu(key)}
      onMouseEnter={() => {
        if (openMenu && openMenu !== key) setOpenMenu(key);
      }}
      className={`px-2.5 py-0.5 text-[12px] leading-tight whitespace-nowrap shrink-0 cursor-pointer ${
        openMenu === key ? 'bg-[#000080] text-white' : 'text-black hover:bg-[#000080] hover:text-white'
      }`}
    >
      <span className="underline">{underlineChar}</span>
      {rest}
    </button>
  );

  return (
    <div
      ref={barRef}
      className="relative flex items-center gap-0.5 px-1 py-0.5 bg-[#c0c0c0] border-b border-[#808080] select-none z-30"
    >
      {/* File Menu */}
      <div className="relative">
        {renderTopButton('file', 'F', 'ile')}
        {openMenu === 'file' && (
          <div className="absolute left-0 top-full mt-0.5 min-w-[185px] win95-window py-0.5 z-50">
            <button type="button" className={itemCls} onClick={() => trigger(onNewVoyage)}>
              <span>New Voyage...</span>
              <span className="opacity-70 text-[11px]">F2</span>
            </button>
            <button
              type="button"
              className={itemCls}
              onClick={() => trigger(() => onOpenDialog('HIGH_SCORES'))}
            >
              <span>High Scores</span>
              <span className="opacity-70 text-[11px]">H</span>
            </button>
            <div className="my-1 border-t border-[#808080] border-b border-b-white" />
            <button type="button" className={itemCls} onClick={() => trigger(onResetScores)}>
              <span>Reset High Scores</span>
            </button>
          </div>
        )}
      </div>

      {/* Game Menu */}
      <div className="relative">
        {renderTopButton('game', 'G', 'ame')}
        {openMenu === 'game' && (
          <div className="absolute left-0 top-full mt-0.5 min-w-[195px] win95-window py-0.5 z-50">
            <button
              type="button"
              disabled={gameState !== 'PLAYING' && gameState !== 'PAUSED'}
              className={`${itemCls} disabled:text-[#808080] disabled:hover:bg-transparent disabled:cursor-default`}
              onClick={() => trigger(onTogglePause)}
            >
              <span>{gameState === 'PAUSED' ? 'Resume Voyage' : 'Pause Voyage'}</span>
              <span className="opacity-70 text-[11px]">P</span>
            </button>
            <div className="my-1 border-t border-[#808080] border-b border-b-white" />
            <div className="px-4 py-0.5 text-[11px] text-[#555555]">Sea Difficulty</div>
            {(['calm', 'atlantic', 'arctic'] as Difficulty[]).map((diff) => {
              const labels: Record<Difficulty, string> = {
                calm: 'Calm Seas',
                atlantic: 'North Atlantic',
                arctic: 'Arctic Gale',
              };
              return (
                <button
                  key={diff}
                  type="button"
                  className={itemCls}
                  onClick={() => trigger(() => onSelectDifficulty(diff))}
                >
                  <span>
                    {difficulty === diff ? '✓ ' : '   '}
                    {labels[diff]}
                  </span>
                </button>
              );
            })}
            <div className="my-1 border-t border-[#808080] border-b border-b-white" />
            <button type="button" className={itemCls} onClick={() => trigger(onToggleSound)}>
              <span>{settings.soundEnabled ? '✓ Sound Effects' : '   Sound Effects'}</span>
              <span className="opacity-70 text-[11px]">M</span>
            </button>
          </div>
        )}
      </div>

      {/* Market Menu */}
      <div className="relative">
        {renderTopButton('market', 'M', 'arket')}
        {openMenu === 'market' && (
          <div className="absolute left-0 top-full mt-0.5 min-w-[205px] win95-window py-0.5 z-50">
            <button
              type="button"
              className={itemCls}
              onClick={() => trigger(() => onOpenDialog('MARKET'))}
            >
              <span>Species & Price Ledger...</span>
              <span className="opacity-70 text-[11px]">Tab</span>
            </button>
          </div>
        )}
      </div>

      {/* Options Menu */}
      <div className="relative">
        {renderTopButton('options', 'O', 'ptions')}
        {openMenu === 'options' && (
          <div className="absolute left-0 top-full mt-0.5 min-w-[195px] win95-window py-0.5 z-50">
            <button type="button" className={itemCls} onClick={() => trigger(onToggleScanlines)}>
              <span>{settings.scanlinesEnabled ? '✓ CRT Scanlines' : '   CRT Scanlines'}</span>
            </button>
            <button type="button" className={itemCls} onClick={() => trigger(onToggleSound)}>
              <span>{settings.soundEnabled ? '✓ 90s Sound Blaster SFX' : '   90s Sound Blaster SFX'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Help Menu */}
      <div className="relative">
        {renderTopButton('help', 'H', 'elp')}
        {openMenu === 'help' && (
          <div className="absolute left-0 top-full mt-0.5 min-w-[200px] win95-window py-0.5 z-50">
            <button
              type="button"
              className={itemCls}
              onClick={() => trigger(() => onOpenDialog('CONTROLS'))}
            >
              <span>Controls & Field Guide...</span>
              <span className="opacity-70 text-[11px]">F1</span>
            </button>
            <div className="my-1 border-t border-[#808080] border-b border-b-white" />
            <button
              type="button"
              className={itemCls}
              onClick={() => trigger(() => onOpenDialog('ABOUT'))}
            >
              <span>About Whaling for Windows...</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
