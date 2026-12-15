import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  WhalingEngine,
} from './game/engine';
import { renderScene } from './game/renderer';
import { retroAudio } from './game/sound';
import {
  clearHighScores,
  loadHighScores,
  loadSettings,
  saveHighScore,
  saveSettings,
} from './game/storage';
import {
  DialogType,
  Difficulty,
  HighScoreEntry,
  HudSnapshot,
  UserSettings,
} from './types/game';
import { Win95MenuBar } from './components/Win95MenuBar';
import { Win95StatusBar } from './components/Win95StatusBar';
import {
  AboutDialog,
  ControlsDialog,
  GameOverDialog,
  HighScoresDialog,
  MarketDialog,
  TitleDialog,
} from './components/Win95Dialogs';

export default function App() {
  const [settings, setSettings] = useState<UserSettings>(() => {
    const loaded = loadSettings();
    retroAudio.setEnabled(loaded.soundEnabled);
    retroAudio.setVolume(loaded.volume);
    return loaded;
  });

  const engineRef = useRef<WhalingEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new WhalingEngine(settings.lastDifficulty);
  }

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(() => engineRef.current!.getHudSnapshot());
  const [activeDialog, setActiveDialog] = useState<DialogType>(null);
  const [highScores, setHighScores] = useState<HighScoreEntry[]>(() => loadHighScores());
  const [maximized, setMaximized] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const wasPlayingBeforeDialogRef = useRef(false);

  // Persist settings and sync audio engine
  useEffect(() => {
    saveSettings(settings);
    retroAudio.setEnabled(settings.soundEnabled);
    retroAudio.setVolume(settings.volume);
  }, [settings]);

  // Main 60fps simulation & pixel-art rendering loop
  useEffect(() => {
    let animId = 0;
    let lastTime = performance.now();
    let hudSyncAccum = 0;

    const frame = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      const engine = engineRef.current;
      const canvas = canvasRef.current;

      if (engine) {
        engine.step(dt);

        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            renderScene(ctx, engine);
          }
        }

        hudSyncAccum += dt;
        if (hudSyncAccum >= 0.065 || engine.gameState === 'GAME_OVER') {
          hudSyncAccum = 0;
          setHud(engine.getHudSnapshot());
        }
      }

      animId = requestAnimationFrame(frame);
    };

    animId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(animId);
  }, []);

  // Release right-click reeling cleanly if mouse button released outside canvas or window loses focus
  useEffect(() => {
    const releaseReel = () => {
      engineRef.current?.setReeling(false);
    };
    window.addEventListener('mouseup', releaseReel);
    window.addEventListener('blur', releaseReel);
    return () => {
      window.removeEventListener('mouseup', releaseReel);
      window.removeEventListener('blur', releaseReel);
    };
  }, []);

  const openDialog = useCallback((dialog: DialogType) => {
    const engine = engineRef.current;
    if (!engine) return;

    if (dialog !== null) {
      if (engine.gameState === 'PLAYING') {
        wasPlayingBeforeDialogRef.current = true;
        engine.setPaused(true);
        setHud(engine.getHudSnapshot());
      }
      setActiveDialog(dialog);
    } else {
      setActiveDialog(null);
      if (wasPlayingBeforeDialogRef.current && engine.gameState === 'PAUSED') {
        wasPlayingBeforeDialogRef.current = false;
        engine.setPaused(false);
        setHud(engine.getHudSnapshot());
      }
    }
  }, []);

  const handleStartVoyage = useCallback(
    (diffOverride?: Difficulty) => {
      const engine = engineRef.current;
      if (!engine) return;
      const diff = diffOverride ?? settings.lastDifficulty;
      wasPlayingBeforeDialogRef.current = false;
      setActiveDialog(null);
      setMinimized(false);
      engine.startNewVoyage(diff);
      setHud(engine.getHudSnapshot());
    },
    [settings.lastDifficulty]
  );

  const handleSelectDifficulty = useCallback(
    (diff: Difficulty) => {
      setSettings((prev) => ({ ...prev, lastDifficulty: diff }));
      const engine = engineRef.current;
      if (!engine) return;
      engine.difficulty = diff;
      if (engine.gameState === 'PLAYING' || engine.gameState === 'PAUSED') {
        engine.startNewVoyage(diff);
      }
      setHud(engine.getHudSnapshot());
    },
    []
  );

  const handleTogglePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.gameState === 'PLAYING') {
      engine.setPaused(true);
    } else if (engine.gameState === 'PAUSED') {
      engine.setPaused(false);
    }
    setHud(engine.getHudSnapshot());
  }, []);

  const handleSaveScore = useCallback((captainName: string) => {
    const engine = engineRef.current;
    if (!engine || !engine.endingReason) return;
    const accuracy =
      engine.shotsFired > 0 ? Math.round((engine.shotsHit / engine.shotsFired) * 100) : 0;

    const updated = saveHighScore({
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      captainName,
      earnings: engine.earnings,
      whalesCaught: engine.totalCaught,
      whaleEatersLeft: engine.whaleEaters,
      accuracy,
      endingReason: engine.endingReason,
      difficulty: engine.difficulty,
      date: new Date().toISOString().slice(0, 10),
    });
    setHighScores(updated);
  }, []);

  const handleClearScores = useCallback(() => {
    clearHighScores();
    setHighScores([]);
  }, []);

  // Classic retro Windows keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      if (e.key === 'F1') {
        e.preventDefault();
        openDialog(activeDialog === 'CONTROLS' ? null : 'CONTROLS');
      } else if (e.key === 'F2') {
        e.preventDefault();
        handleStartVoyage();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        openDialog(activeDialog === 'MARKET' ? null : 'MARKET');
      } else if (e.key === 'Escape') {
        if (activeDialog !== null) {
          openDialog(null);
        } else {
          handleTogglePause();
        }
      } else if (e.key === 'p' || e.key === 'P') {
        if (activeDialog === null) {
          handleTogglePause();
        }
      } else if (e.key === 'm' || e.key === 'M') {
        setSettings((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDialog, handleStartVoyage, handleTogglePause, openDialog]);

  const toCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 320, y: 196 };
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * CANVAS_WIDTH;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * CANVAS_HEIGHT;
    return { x, y };
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = toCanvasCoords(e);
    engineRef.current?.setAim(x, y, true);
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const engine = engineRef.current;
    if (!engine) return;
    const { x, y } = toCanvasCoords(e);
    engine.setAim(x, y, true);

    if (e.button === 0) {
      // Left-Click fires the harpoon when cursor is on the viewport
      engine.fireHarpoon();
      setHud(engine.getHudSnapshot());
    } else if (e.button === 2) {
      // Right-Click reels in the cable
      engine.setReeling(true);
      setHud(engine.getHudSnapshot());
    }
  };

  const handleCanvasMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button === 2) {
      engineRef.current?.setReeling(false);
    }
  };

  const handleCanvasMouseLeave = () => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setAim(engine.rawAimX, engine.rawAimY, false);
    engine.setReeling(false);
  };

  const alertToneCls =
    hud.alertBanner?.tone === 'danger'
      ? 'bg-[#8f1111]/95 text-white border-[#ff9999]'
      : hud.alertBanner?.tone === 'warning'
        ? 'bg-[#7d4900]/95 text-[#fff6cc] border-[#ffd266]'
        : hud.alertBanner?.tone === 'profit'
          ? 'bg-[#0e4f20]/95 text-[#dcffe5] border-[#78e08f]'
          : 'bg-[#000080]/92 text-white border-[#a8c8ff]';

  return (
    <div className="relative h-screen w-screen bg-[#008080] flex items-center justify-center p-2 sm:p-4 overflow-hidden">
      {/* Subtle Classic Windows 95 Desktop Shortcut Icons (left margin on wide screens) */}
      <div className="hidden xl:flex flex-col gap-5 absolute left-4 top-4 z-10 select-none">
        <button
          type="button"
          onClick={() => {
            retroAudio.playMenuClick();
            setMinimized(false);
          }}
          className="flex flex-col items-center gap-1 w-20 p-1 text-white hover:bg-[#000080]/60 cursor-pointer"
        >
          <img
            src="/src/assets/images/whaling_harpoon_icon_1797372007085.jpg"
            alt="Whaling for Windows icon"
            referrerPolicy="no-referrer"
            className="win95-raised w-9 h-9 object-cover pixel-canvas"
          />
          <span className="text-[11px] leading-tight text-center drop-shadow-[1px_1px_0_#000]">
            Whaling.exe
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            retroAudio.playMenuClick();
            setMinimized(false);
            openDialog('MARKET');
          }}
          className="flex flex-col items-center gap-1 w-20 p-1 text-white hover:bg-[#000080]/60 cursor-pointer"
        >
          <div className="win95-raised w-9 h-9 flex items-center justify-center bg-[#fffde0] text-[#000080] font-win-mono text-[13px] font-bold">
            $
          </div>
          <span className="text-[11px] leading-tight text-center drop-shadow-[1px_1px_0_#000]">
            Market.txt
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            retroAudio.playMenuClick();
            setMinimized(false);
            openDialog('HIGH_SCORES');
          }}
          className="flex flex-col items-center gap-1 w-20 p-1 text-white hover:bg-[#000080]/60 cursor-pointer"
        >
          <div className="win95-raised w-9 h-9 flex items-center justify-center bg-[#dfdfdf] text-[#111111] font-win-mono text-[11px] font-bold">
            LOG
          </div>
          <span className="text-[11px] leading-tight text-center drop-shadow-[1px_1px_0_#000]">
            Scores.log
          </span>
        </button>
      </div>

      {/* Main Windows 95 Application Window */}
      {!minimized ? (
        <main
          className={`win95-window relative z-20 flex flex-col transition-all duration-150 ${
            maximized
              ? 'w-full max-w-[min(1200px,calc((100vh-145px)*1.6))]'
              : 'w-full max-w-[min(960px,calc((100vh-155px)*1.6))]'
          }`}
        >
          {/* Classic Royal Navy Windows Title Bar */}
          <header className="win95-titlebar px-1.5 py-1 flex items-center justify-between gap-2 select-none">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src="/src/assets/images/whaling_harpoon_icon_1797372007085.jpg"
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="w-4 h-4 object-cover pixel-canvas border border-white shrink-0"
              />
              <h1 className="text-[13px] font-bold tracking-wide text-white whitespace-nowrap truncate">
                Whaling for Windows
              </h1>
            </div>

            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                aria-label="Minimize window"
                title="Minimize"
                onClick={() => {
                  retroAudio.playMenuClick();
                  engineRef.current?.setPaused(true);
                  setMinimized(true);
                }}
                className="win95-btn w-[18px] h-[16px] flex items-end justify-center pb-0.5 text-[11px] font-bold leading-none"
              >
                _
              </button>
              <button
                type="button"
                aria-label="Toggle window size"
                title={maximized ? 'Restore window' : 'Maximize window'}
                onClick={() => {
                  retroAudio.playMenuClick();
                  setMaximized((prev) => !prev);
                }}
                className="win95-btn w-[18px] h-[16px] flex items-center justify-center text-[10px] font-bold leading-none"
              >
                □
              </button>
              <button
                type="button"
                aria-label="Return to New Voyage dialog"
                title="New Voyage"
                onClick={() => {
                  retroAudio.playMenuClick();
                  openDialog('NEW_VOYAGE');
                }}
                className="win95-btn w-[18px] h-[16px] flex items-center justify-center text-[11px] font-bold leading-none ml-0.5"
              >
                ×
              </button>
            </div>
          </header>

          {/* Classic Windows Menu Bar */}
          <Win95MenuBar
            gameState={hud.gameState}
            difficulty={hud.difficulty}
            settings={settings}
            onNewVoyage={() => handleStartVoyage()}
            onSelectDifficulty={handleSelectDifficulty}
            onTogglePause={handleTogglePause}
            onOpenDialog={openDialog}
            onToggleSound={() =>
              setSettings((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
            }
            onToggleScanlines={() =>
              setSettings((prev) => ({ ...prev, scanlinesEnabled: !prev.scanlinesEnabled }))
            }
            onResetScores={handleClearScores}
          />

          {/* Central 256-Color Pixel Ocean & Steel Bow Viewport */}
          <div className="relative aspect-[16/10] w-full bg-[#104370] border-2 border-t-[#808080] border-l-[#808080] border-r-white border-b-white mx-auto overflow-hidden">
            <canvas
              ref={canvasRef}
              width={CANVAS_WIDTH}
              height={CANVAS_HEIGHT}
              onMouseMove={handleCanvasMouseMove}
              onMouseDown={handleCanvasMouseDown}
              onMouseUp={handleCanvasMouseUp}
              onMouseLeave={handleCanvasMouseLeave}
              onContextMenu={(e) => e.preventDefault()}
              className={`pixel-canvas w-full h-full block ${
                hud.gameState === 'PLAYING' && activeDialog === null
                  ? 'cursor-none'
                  : 'cursor-default'
              }`}
            />

            {/* Optional CRT Scanlines Overlay */}
            {settings.scanlinesEnabled && (
              <div className="pointer-events-none absolute inset-0 crt-scanlines z-10" />
            )}

            {/* Non-blocking Classic News/Alert Strip at Top of Viewport */}
            {hud.alertBanner && hud.gameState === 'PLAYING' && (
              <div
                className={`pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 z-20 px-3 py-1 border text-[11px] font-bold shadow-[2px_2px_0_rgba(0,0,0,0.5)] max-w-[92%] text-center ${alertToneCls}`}
              >
                {hud.alertBanner.text}
              </div>
            )}

            {/* Paused Overlay */}
            {hud.gameState === 'PAUSED' && activeDialog === null && (
              <div className="absolute inset-0 z-30 bg-black/40 flex items-center justify-center">
                <div className="win95-window w-[310px]">
                  <div className="win95-titlebar px-2 py-1 text-[12px] font-bold">
                    Voyage Paused
                  </div>
                  <div className="p-4 text-center space-y-3">
                    <p className="text-[12px]">
                      Harpoon deck standing by. Press <strong>P</strong> or click Resume to continue
                      the voyage.
                    </p>
                    <div className="flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          retroAudio.playMenuClick();
                          handleTogglePause();
                        }}
                        className="win95-btn px-4 py-1 text-[12px] font-bold"
                      >
                        Resume Voyage
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          retroAudio.playMenuClick();
                          openDialog('MARKET');
                        }}
                        className="win95-btn px-3 py-1 text-[12px]"
                      >
                        Market Ledger
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Opening Title / New Voyage Dialog */}
            {(hud.gameState === 'TITLE_MENU' || activeDialog === 'NEW_VOYAGE') &&
              activeDialog !== 'CONTROLS' &&
              activeDialog !== 'HIGH_SCORES' &&
              activeDialog !== 'MARKET' &&
              activeDialog !== 'ABOUT' && (
                <TitleDialog
                  difficulty={settings.lastDifficulty}
                  onSelectDifficulty={(diff) => {
                    setSettings((prev) => ({ ...prev, lastDifficulty: diff }));
                    if (engineRef.current) engineRef.current.difficulty = diff;
                  }}
                  onStart={() => handleStartVoyage(settings.lastDifficulty)}
                  onOpenDialog={openDialog}
                />
              )}

            {/* Modal Dialogs */}
            {activeDialog === 'MARKET' && (
              <MarketDialog hud={hud} onClose={() => openDialog(null)} />
            )}

            {activeDialog === 'HIGH_SCORES' && (
              <HighScoresDialog
                scores={highScores}
                onClear={handleClearScores}
                onClose={() => openDialog(null)}
              />
            )}

            {activeDialog === 'CONTROLS' && (
              <ControlsDialog onClose={() => openDialog(null)} />
            )}

            {activeDialog === 'ABOUT' && <AboutDialog onClose={() => openDialog(null)} />}

            {/* Game Over Voyage Report Dialog */}
            {hud.gameState === 'GAME_OVER' && activeDialog === null && (
              <GameOverDialog
                hud={hud}
                onSaveScore={handleSaveScore}
                onPlayAgain={() => handleStartVoyage(hud.difficulty)}
              />
            )}
          </div>

          {/* Classic Recessed Bottom Status Panel (Strictly NO Fire / Reel-In Buttons) */}
          <Win95StatusBar hud={hud} />
        </main>
      ) : (
        /* Classic Windows 95 Minimized Taskbar Restoration Card */
        <div className="win95-window p-3 flex items-center gap-3 z-20">
          <img
            src="/src/assets/images/whaling_harpoon_icon_1797372007085.jpg"
            alt="Whaling for Windows icon"
            referrerPolicy="no-referrer"
            className="w-6 h-6 object-cover pixel-canvas border border-[#808080]"
          />
          <span className="font-bold text-[12px]">Whaling for Windows (Minimized)</span>
          <button
            type="button"
            onClick={() => {
              retroAudio.playMenuClick();
              setMinimized(false);
            }}
            className="win95-btn px-3 py-1 text-[12px] font-bold"
          >
            Restore
          </button>
        </div>
      )}
    </div>
  );
}
