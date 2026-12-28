import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DragRaceScreen } from './components/DragRaceScreen';
import { DragSetupModal } from './components/DragSetupModal';
import { GarageView } from './components/GarageView';
import { HighwayScreen } from './components/HighwayScreen';
import { HighwaySetupModal } from './components/HighwaySetupModal';
import { MainMenu } from './components/MainMenu';
import { RecordsModal } from './components/RecordsModal';
import { SepangScreen } from './components/SepangScreen';
import { SettingsModal } from './components/SettingsModal';
import { ShowcaseCanvas, type ShowcaseCanvasHandle } from './components/ShowcaseCanvas';
import { CAR_BY_ID, CARS } from './data/cars';
import type { DragModeType, DragRunSummary, DragSetupConfig } from './engine/dragRules';
import type { HighwayRunSummary, HighwaySetupConfig } from './engine/highwayRules';
import { computeCarPerformance } from './engine/physics';
import { getGlbPreviewRevision } from './engine/renderer/modelLoader';
import {
  createDefaultSave,
  getCarCustomization,
  loadSave,
  persistSave,
  purchaseCar,
  recordDragRun,
  recordHighwayRun,
  recordSepangRun,
  resetCarTuning,
  topUpTng,
  updateCarCustomization,
  updateCarTuning,
} from './state/storage';
import type { GameMode, SaveData, TuningConfig, UserSettings } from './types';

type Screen = 'menu' | 'garage' | 'drag' | 'highway' | 'sepang';

function useViewportOffsets(screen: Screen): { x: number; y: number } {
  const [size, setSize] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  useEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (screen === 'menu') {
    if (size.h <= 500 && size.w > size.h) {
      return { x: 0.14, y: -0.02 };
    }
    return { x: 0, y: 0.08 };
  }

  const isSidePanel = size.w >= 768 || (size.h <= 500 && size.w > size.h);
  if (isSidePanel) {
    const drawerW = size.w >= 1024 ? 435 : size.h <= 500 ? 310 : 395;
    const fraction = Math.min(0.55, drawerW / Math.max(1, size.w));
    return { x: fraction * 0.5, y: 0 };
  }
  return { x: 0, y: 0.26 };
}

export default function App() {
  const [save, setSave] = useState<SaveData>(() => loadSave());
  const [screen, setScreen] = useState<Screen>('menu');
  const [dragSetupMode, setDragSetupMode] = useState<DragModeType | null>(null);
  const [activeDragConfig, setActiveDragConfig] = useState<DragSetupConfig | null>(null);
  const [showHighwaySetup, setShowHighwaySetup] = useState(false);
  const [activeHighwayConfig, setActiveHighwayConfig] = useState<HighwaySetupConfig | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showRecords, setShowRecords] = useState(false);
  const [glbRevision, setGlbRevision] = useState(() => getGlbPreviewRevision());

  const canvasRef = useRef<ShowcaseCanvasHandle | null>(null);

  useEffect(() => {
    persistSave(save);
  }, [save]);

  const activeCar = useMemo(
    () => CAR_BY_ID[save.selectedCarId] ?? CARS[0],
    [save.selectedCarId]
  );

  const activeCustom = useMemo(
    () => getCarCustomization(save, activeCar.id),
    [save, activeCar.id]
  );

  const activePerf = useMemo(
    () => computeCarPerformance(activeCar, activeCustom.tuning),
    [activeCar, activeCustom.tuning]
  );

  const offsets = useViewportOffsets(screen);

  const handleSelectMode = (mode: GameMode) => {
    if (mode === 'zero_to_100' || mode === 'quarter_mile') {
      setDragSetupMode(mode);
    } else if (mode === 'highway') {
      setShowHighwaySetup(true);
    } else {
      setScreen('sepang');
    }
  };

  const handleRevVisuals = useCallback(
    (
      rpmNorm: number,
      throttle: number,
      boostBar: number,
      flameIntensity: number,
      evActiveExhaust?: boolean
    ) => {
      canvasRef.current?.setRevVisuals(
        rpmNorm,
        throttle,
        boostBar,
        flameIntensity,
        evActiveExhaust
      );
    },
    []
  );

  const handleFinishDragRun = useCallback((summary: DragRunSummary) => {
    if (summary.fouled) return;
    setSave(
      (prev) =>
        recordDragRun(prev, {
          mode: summary.mode,
          zeroTo100s: summary.zeroTo100s,
          zeroTo200s: summary.zeroTo200s,
          quarterMileS: summary.quarterMileS,
          trapKmh: summary.trapKmh,
          rewardRm: summary.rewardRm,
        }).save
    );
  }, []);

  const handleFinishHighwayRun = useCallback(
    (summary: HighwayRunSummary, newTngBalance: number) => {
      setSave(
        (prev) =>
          recordHighwayRun(prev, {
            score: summary.score,
            rewardRm: summary.rewardRm,
            newTngBalance,
          }).save
      );
    },
    []
  );

  const handleFinishSepangRun = useCallback(
    (result: { bestLapS: number; rewardRm: number }) => {
      setSave((prev) => recordSepangRun(prev, result).save);
    },
    []
  );

  // Strictly keep ONLY ONE WebGL context alive (critical for iPhone/iPad Safari)
  if (screen === 'drag' && activeDragConfig) {
    return (
      <DragRaceScreen
        config={activeDragConfig}
        playerCar={activeCar}
        playerPaint={activeCustom.paintHex}
        playerPlate={activeCustom.plate}
        playerTuning={activeCustom.tuning}
        best0to100s={save.records.best0to100s}
        bestQuarterMileS={save.records.bestQuarterMileS}
        graphics={save.settings.graphics}
        timeOfDay={save.settings.timeOfDay}
        steeringMode={save.settings.steeringMode}
        soundEnabled={save.settings.soundEnabled}
        onFinishRun={handleFinishDragRun}
        onOpenGarage={() => {
          setActiveDragConfig(null);
          setScreen('garage');
        }}
        onMainMenu={() => {
          setActiveDragConfig(null);
          setScreen('menu');
        }}
      />
    );
  }

  if (screen === 'highway' && activeHighwayConfig) {
    return (
      <HighwayScreen
        config={activeHighwayConfig}
        playerCar={activeCar}
        playerPaint={activeCustom.paintHex}
        playerPlate={activeCustom.plate}
        playerTuning={activeCustom.tuning}
        tngBalance={save.tngBalance}
        bestHighwayScore={save.records.bestHighwayScore}
        graphics={save.settings.graphics}
        timeOfDay={save.settings.timeOfDay}
        steeringMode={save.settings.steeringMode}
        soundEnabled={save.settings.soundEnabled}
        onFinishRun={handleFinishHighwayRun}
        onOpenGarage={() => {
          setActiveHighwayConfig(null);
          setScreen('garage');
        }}
        onMainMenu={() => {
          setActiveHighwayConfig(null);
          setScreen('menu');
        }}
      />
    );
  }

  if (screen === 'sepang') {
    return (
      <SepangScreen
        playerCar={activeCar}
        playerPaint={activeCustom.paintHex}
        playerPlate={activeCustom.plate}
        playerTuning={activeCustom.tuning}
        bestSepangLapS={save.records.bestSepangLapS}
        graphics={save.settings.graphics}
        timeOfDay={save.settings.timeOfDay}
        steeringMode={save.settings.steeringMode}
        soundEnabled={save.settings.soundEnabled}
        initialRacingLine={save.settings.racingLine}
        onToggleRacingLine={() =>
          setSave((prev) => ({
            ...prev,
            settings: { ...prev.settings, racingLine: !prev.settings.racingLine },
          }))
        }
        onFinishRun={handleFinishSepangRun}
        onOpenGarage={() => setScreen('garage')}
        onMainMenu={() => setScreen('menu')}
      />
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#070b14]">
      <ShowcaseCanvas
        ref={canvasRef}
        car={activeCar}
        paintHex={activeCustom.paintHex}
        plate={activeCustom.plate}
        glbRevision={glbRevision}
        timeOfDay={save.settings.timeOfDay}
        graphics={save.settings.graphics}
        offsetXRatio={offsets.x}
        offsetYRatio={offsets.y}
      />

      {screen === 'menu' ? (
        <MainMenu
          car={activeCar}
          plate={activeCustom.plate}
          tunedHp={activePerf.peakHp}
          tunedTorqueNm={activePerf.peakTorqueNm}
          tunedWeightKg={activePerf.curbWeightKg}
          tunedDrivetrain={activePerf.effectiveDrivetrain}
          rmBalance={save.rmBalance}
          tngBalance={save.tngBalance}
          unlockedCount={save.unlockedCarIds.length}
          freePlayUnlockAll={save.freePlayUnlockAll}
          onOpenGarage={() => setScreen('garage')}
          onOpenRecords={() => setShowRecords(true)}
          onOpenSettings={() => setShowSettings(true)}
          onSelectMode={handleSelectMode}
          onTopUpTng={() => setSave((prev) => topUpTng(prev, 50).save)}
        />
      ) : (
        <GarageView
          save={save}
          activeCar={activeCar}
          activeCustom={activeCustom}
          onBack={() => setScreen('menu')}
          onSelectCar={(id) =>
            CAR_BY_ID[id] && setSave((prev) => ({ ...prev, selectedCarId: id }))
          }
          onBuyCar={(id) => setSave((prev) => purchaseCar(prev, id).save)}
          onToggleFreePlay={() =>
            setSave((prev) => ({ ...prev, freePlayUnlockAll: !prev.freePlayUnlockAll }))
          }
          onChangePaint={(hex) =>
            setSave((prev) => updateCarCustomization(prev, activeCar.id, { paintHex: hex }))
          }
          onChangePlate={(plate) =>
            setSave((prev) => updateCarCustomization(prev, activeCar.id, { plate }))
          }
          onChangeTuning={(patch: Partial<TuningConfig>) =>
            setSave((prev) => updateCarTuning(prev, activeCar.id, patch))
          }
          onResetTuning={() => setSave((prev) => resetCarTuning(prev, activeCar.id))}
          onTopUpTng={() => setSave((prev) => topUpTng(prev, 50).save)}
          onGlbPreviewChanged={() => setGlbRevision(getGlbPreviewRevision())}
          onRevVisuals={handleRevVisuals}
        />
      )}

      {dragSetupMode && (
        <DragSetupModal
          mode={dragSetupMode}
          playerCar={activeCar}
          playerPerf={activePerf}
          records={save.records}
          onStart={(cfg) => {
            setDragSetupMode(null);
            setActiveDragConfig(cfg);
            setScreen('drag');
          }}
          onOpenGarage={() => {
            setDragSetupMode(null);
            setScreen('garage');
          }}
          onClose={() => setDragSetupMode(null)}
        />
      )}

      {showHighwaySetup && (
        <HighwaySetupModal
          car={activeCar}
          tunedHp={activePerf.peakHp}
          tngBalance={save.tngBalance}
          rmBalance={save.rmBalance}
          bestScore={save.records.bestHighwayScore}
          onTopUpTng={() => setSave((prev) => topUpTng(prev, 50).save)}
          onStart={(cfg) => {
            setShowHighwaySetup(false);
            setActiveHighwayConfig(cfg);
            setScreen('highway');
          }}
          onClose={() => setShowHighwaySetup(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={save.settings}
          freePlayUnlockAll={save.freePlayUnlockAll}
          onUpdate={(patch: Partial<UserSettings>) =>
            setSave((prev) => ({
              ...prev,
              settings: { ...prev.settings, ...patch },
            }))
          }
          onToggleFreePlay={() =>
            setSave((prev) => ({ ...prev, freePlayUnlockAll: !prev.freePlayUnlockAll }))
          }
          onResetSave={() => {
            const fresh = createDefaultSave();
            setSave(fresh);
            persistSave(fresh);
          }}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showRecords && (
        <RecordsModal records={save.records} onClose={() => setShowRecords(false)} />
      )}
    </div>
  );
}
