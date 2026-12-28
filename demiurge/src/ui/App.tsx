import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Game } from '../engine/Game';
import { t } from '../engine/strings';
import { ControlsPanel } from './ControlsPanel';
import { ChroniclePanel } from './ChroniclePanel';
import { ConfirmDialog } from './ConfirmDialog';
import { DevConsole } from './DevConsole';
import { EngineContext, useEngine, useSlice } from './engine';
import { ErrorBoundary } from './ErrorBoundary';
import { ForwardOverlay } from './ForwardOverlay';
import { GalleryPanel } from './GalleryPanel';
import { GenerationOverlay } from './GenerationOverlay';
import { InspectorPanel } from './InspectorPanel';
import { KingdomsPanel } from './KingdomsPanel';
import { MapModeMenu, MapLegend } from './MapModePanel';
import { MinimapPanel } from './MinimapPanel';
import { AgesDialog } from './AgesDialog';
import { SectionPanel } from './SectionPanel';
import { PopulationPanel } from './PopulationPanel';
import { PerfOverlay } from './PerfOverlay';
import { PowerBar } from './PowerBar';
import { SettingsPanel } from './SettingsPanel';
import { Toasts } from './Toasts';
import { TooltipLayer } from './Tooltip';
import { TopBar } from './TopBar';
import { WorldCreator } from './WorldCreator';

/** Mounts the canvas, creates the one engine and puts the interface on top of it. */
export function App() {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!canvasRef.current || !rootRef.current) return;
    let created: Game;
    try {
      created = new Game(canvasRef.current, rootRef.current);
      created.start();
    } catch (error) {
      console.error(error);
      setFailed(true);
      return;
    }
    setGame(created);
    return () => {
      created.dispose();
      setGame(null);
    };
  }, []);

  return (
    <div className="app" ref={rootRef}>
      <canvas className="stage" ref={canvasRef} />
      {failed && (
        <div className="fatal" role="alert">
          <h1 className="fatal-title">{t('app.fatal.title')}</h1>
          <p>{t('app.fatal.body')}</p>
        </div>
      )}
      {game && (
        <EngineContext value={game}>
          <Hud />
        </EngineContext>
      )}
    </div>
  );
}

function Hud() {
  const { reduceMotion, showPerf } = useSlice('settings');
  const { fullscreen, settingsOpen, mapMenuOpen, populationOpen, kingdomsOpen, chronicleOpen, consoleOpen, frost } = useSlice('shell');
  const { screen } = useSlice('flow');
  const inspecting = useSlice('inspector') !== null;
  const menu = settingsOpen || mapMenuOpen || populationOpen;
  return (
    <div
      className="hud"
      data-motion={reduceMotion ? 'reduced' : 'full'}
      data-view={fullscreen}
      data-glass={frost ? 'frosted' : 'plain'}
      data-screen={screen}
      data-right-panel={screen !== 'playing' ? undefined : menu ? 'menu' : inspecting || kingdomsOpen || chronicleOpen ? 'inspector' : undefined}
      data-wide={chronicleOpen || undefined}
      data-perf={showPerf || undefined}
      data-console={consoleOpen || undefined}
    >
      <Guarded name="world creator">
        <WorldCreator />
      </Guarded>
      {screen === 'playing' && <WorldHud />}
      <Guarded name="generation">
        <GenerationOverlay />
      </Guarded>
      <Guarded name="fast-forward">
        <ForwardOverlay />
      </Guarded>
      <Guarded name="gallery">
        <GalleryPanel />
      </Guarded>
      <Guarded name="performance">
        <PerfOverlay />
      </Guarded>
      <Guarded name="controls">
        <ControlsPanel />
      </Guarded>
      <Guarded name="crashtest">
        <CrashPanel />
      </Guarded>
      <Guarded name="console">
        <DevConsole />
      </Guarded>
      <Guarded name="toasts">
        <Toasts />
      </Guarded>
      <TooltipLayer />
    </div>
  );
}

/** Everything that needs a world to talk about. */
function WorldHud() {
  return (
    <>
      <Guarded name="top bar">
        <TopBar />
      </Guarded>
      <Guarded name="map modes">
        <MapModeMenu />
        <MapLegend />
      </Guarded>
      <Guarded name="cut through the world">
        <SectionPanel />
      </Guarded>
      <Guarded name="powers">
        <PowerBar />
      </Guarded>
      <Guarded name="inspector">
        <InspectorPanel />
      </Guarded>
      <Guarded name="population">
        <PopulationPanel />
      </Guarded>
      <Guarded name="kingdoms">
        <KingdomsPanel />
      </Guarded>
      <Guarded name="chronicle">
        <ChroniclePanel />
      </Guarded>
      <Guarded name="minimap">
        <MinimapPanel />
      </Guarded>
      <Guarded name="settings">
        <SettingsPanel />
      </Guarded>
      <Guarded name="ages of the earth">
        <AgesDialog />
      </Guarded>
      <Guarded name="new world">
        <ConfirmDialog />
      </Guarded>
    </>
  );
}

/** One broken panel never takes the rest of the interface down. */
function Guarded({ name, children }: { name: string; children: ReactNode }) {
  const { cmd } = useEngine();
  return (
    <ErrorBoundary
      onError={(error) => cmd.reportPanelError(`panel ${name}`, error)}
      onRetry={() => cmd.reloadCrashedPanel()}
    >
      {children}
    </ErrorBoundary>
  );
}

/** Target of `crashtest panel`. */
function CrashPanel() {
  const { crashPanel } = useSlice('shell');
  if (crashPanel) throw new Error('Deliberate failure inside an interface panel');
  return null;
}
