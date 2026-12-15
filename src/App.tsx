import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  Camera,
  Cpu,
  Download,
  FileSpreadsheet,
  FileText,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  Square,
  Wrench,
} from 'lucide-react';
import { AnalyticsPanel } from './components/AnalyticsPanel';
import { CameraPreset, FactoryScene3D } from './components/FactoryScene3D';
import { PlcMonitorPanel } from './components/PlcMonitorPanel';
import {
  createDefaultConfig,
  DT,
  getScenarioConfig,
  ProductionLineSimulator,
  runHeadlessExperiment,
} from './sim/engine';
import {
  ExperimentComparisonRow,
  OperatingMode,
  SimulationSnapshot,
  StationId,
  StationStatus,
  TestScenarioId,
} from './sim/types';
import {
  captureSceneScreenshot,
  exportExperimentalResultsCsv,
  exportPdfExperimentReport,
  exportPlcLogsCsv,
  exportWorkstationDataCsv,
} from './utils/exporters';

const SPEEDS = [0.5, 1, 2, 5, 10] as const;

const STATUS_BADGE: Record<StationStatus, string> = {
  AVAILABLE: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  PROCESSING: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
  WAITING: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40',
  FAULT: 'bg-red-500/20 text-red-300 border-red-500/40',
  STOPPED: 'bg-slate-600/20 text-slate-400 border-slate-600/40',
};

export function App() {
  const simRef = useRef<ProductionLineSimulator>(
    new ProductionLineSimulator(createDefaultConfig('MODE_C'))
  );
  const [snapshot, setSnapshot] = useState<SimulationSnapshot>(() =>
    simRef.current.getSnapshot()
  );
  const [speed, setSpeed] = useState<number>(1);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('PERSPECTIVE');
  const [cameraTrigger, setCameraTrigger] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<'PLC' | 'GRAPHS' | 'LOGS'>('PLC');
  const [comparisons, setComparisons] = useState<ExperimentComparisonRow[]>([]);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);

  const syncSnapshot = useCallback(() => {
    setSnapshot(simRef.current.getSnapshot());
  }, []);

  // Deterministic fixed-timestep animation loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let accumulator = 0;

    const tick = (now: number) => {
      const realDelta = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const sim = simRef.current;
      const currentState = sim.getSnapshot().runState;
      if (currentState === 'RUNNING') {
        accumulator += realDelta * speed;
        let steps = 0;
        const maxStepsPerFrame = 40;
        while (accumulator >= DT && steps < maxStepsPerFrame) {
          sim.step(DT);
          accumulator -= DT;
          steps++;
        }
        if (steps > 0) {
          setSnapshot(sim.getSnapshot());
        }
      } else {
        accumulator = 0;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [speed]);

  const handleModeChange = (mode: OperatingMode) => {
    simRef.current.updateConfig({ mode });
    syncSnapshot();
  };

  const handleApplyScenario = (scenario: TestScenarioId) => {
    const cfg = getScenarioConfig(scenario, snapshot.config.mode);
    simRef.current.reset(cfg);
    syncSnapshot();
  };

  const handleRunBenchmark = (scenario: TestScenarioId) => {
    const label =
      scenario === 'TEST_1'
        ? 'Test 1 (Normal 10s)'
        : scenario === 'TEST_2'
        ? 'Test 2 (High Demand 6s)'
        : 'Test 3 (Var & Faults)';
    const dur = Math.max(120, snapshot.config.simDuration || 300);
    const modes: OperatingMode[] = ['MODE_A', 'MODE_B', 'MODE_C'];
    const newRows = modes.map((m) => {
      const cfg = getScenarioConfig(scenario, m);
      cfg.seed = snapshot.config.seed;
      return runHeadlessExperiment(cfg, dur, label).row;
    });
    setComparisons((prev) => [...prev, ...newRows]);
  };

  const toggleFullscreen = () => {
    if (!viewportRef.current) return;
    if (!document.fullscreenElement) {
      viewportRef.current.requestFullscreen?.();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  };

  const { config, metrics, plc, stations, buffers, runState } = snapshot;

  return (
    <div className="min-h-screen w-full bg-[#0b0f17] text-slate-100 flex flex-col">
      {/* TOP BAR */}
      <header className="industrial-panel px-4 py-2.5 border-b border-slate-700/70 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded bg-sky-500/15 border border-sky-400/40 flex items-center justify-center text-sky-400">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-sm sm:text-base font-bold tracking-wide text-slate-100">
              EXPERIMENT 10: DYNAMIC PRODUCTION LINE BALANCING
            </h1>
            <p className="text-[11px] text-slate-400">
              PLC-Based Workstation Control &amp; Deterministic 3D Industrial Automation Simulator
            </p>
          </div>
        </div>

        {/* Live Top KPIs */}
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <div
            className={`px-2.5 py-1 rounded border font-bold ${
              runState === 'RUNNING'
                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                : runState === 'ESTOP'
                ? 'bg-red-500/25 border-red-500 text-red-200 animate-pulse'
                : runState === 'PAUSED'
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                : 'bg-slate-800 border-slate-600 text-slate-300'
            }`}
          >
            {runState}
          </div>
          <div className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700">
            TIME: <span className="text-sky-300 font-bold">{snapshot.simTime.toFixed(1)}s</span>
          </div>
          <div className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700">
            IN: <span className="text-slate-200 font-bold">{metrics.productsIntroduced}</span> |
            WIP: <span className="text-amber-300 font-bold"> {metrics.wip}</span> |
            OUT: <span className="text-emerald-300 font-bold"> {metrics.finishedProducts}</span>
          </div>
          <div className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700">
            THRU: <span className="text-sky-300 font-bold">{metrics.throughputPerHour.toFixed(1)} p/hr</span>
          </div>
        </div>

        {/* Export Actions */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <button
            onClick={() => exportExperimentalResultsCsv(comparisons, snapshot)}
            className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 cursor-pointer"
            title="Export Results CSV"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
            CSV
          </button>
          <button
            onClick={() => exportWorkstationDataCsv(snapshot)}
            className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 cursor-pointer"
            title="Export Workstation Data CSV"
          >
            <Download className="w-3.5 h-3.5 text-sky-400" />
            Stations
          </button>
          <button
            onClick={() => exportPlcLogsCsv(snapshot)}
            className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 cursor-pointer"
            title="Export PLC Logs CSV"
          >
            <Download className="w-3.5 h-3.5 text-amber-400" />
            Logs
          </button>
          <button
            onClick={() => captureSceneScreenshot(canvasRef.current)}
            className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 cursor-pointer"
            title="Capture 3D Screenshot"
          >
            <Camera className="w-3.5 h-3.5 text-purple-400" />
            Snap
          </button>
          <button
            onClick={() => exportPdfExperimentReport(snapshot, comparisons, canvasRef.current)}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white font-semibold cursor-pointer"
            title="Export Formatted PDF Lab Report"
          >
            <FileText className="w-3.5 h-3.5" />
            PDF Report
          </button>
        </div>
      </header>

      {/* MAIN WORKSPACE GRID */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-2.5 p-2.5">
        {/* LEFT PANEL: Controls, Operating Mode & Parameters */}
        <aside className="lg:col-span-3 industrial-panel rounded p-3 space-y-3 overflow-y-auto max-h-[640px]">
          {/* Playback Controls */}
          <div>
            <div className="text-[11px] font-semibold text-sky-300 uppercase tracking-wider mb-2">
              System Controls
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-xs">
              <button
                onClick={() => {
                  if (runState === 'PAUSED') simRef.current.resume();
                  else simRef.current.start();
                  syncSnapshot();
                }}
                disabled={runState === 'RUNNING' || runState === 'ESTOP'}
                className="flex items-center justify-center gap-1 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-semibold cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                {runState === 'PAUSED' ? 'Resume' : 'Start'}
              </button>
              <button
                onClick={() => {
                  simRef.current.pause();
                  syncSnapshot();
                }}
                disabled={runState !== 'RUNNING'}
                className="flex items-center justify-center gap-1 py-1.5 rounded bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white font-semibold cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
                Pause
              </button>
              <button
                onClick={() => {
                  simRef.current.stop();
                  syncSnapshot();
                }}
                disabled={runState === 'STOPPED' || runState === 'ESTOP'}
                className="flex items-center justify-center gap-1 py-1.5 rounded bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-white font-semibold cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
                Stop
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 mt-1.5 text-xs">
              <button
                onClick={() => {
                  simRef.current.reset();
                  syncSnapshot();
                }}
                className="flex items-center justify-center gap-1 py-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
              {runState === 'ESTOP' ? (
                <button
                  onClick={() => {
                    simRef.current.clearEmergencyStop();
                    syncSnapshot();
                  }}
                  className="flex items-center justify-center gap-1 py-1.5 rounded bg-emerald-700 hover:bg-emerald-600 text-white font-semibold cursor-pointer"
                >
                  Clear E-Stop
                </button>
              ) : (
                <button
                  onClick={() => {
                    simRef.current.emergencyStop();
                    syncSnapshot();
                  }}
                  className="flex items-center justify-center gap-1 py-1.5 rounded bg-red-600 hover:bg-red-500 text-white font-bold cursor-pointer"
                >
                  <AlertOctagon className="w-3.5 h-3.5" />
                  E-STOP
                </button>
              )}
            </div>
          </div>

          {/* Speed & Control Mode */}
          <div className="border-t border-slate-700/60 pt-2.5 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400 font-semibold uppercase">Sim Speed</span>
              <div className="flex gap-1">
                {SPEEDS.map((s) => (
                  <button
                    key={s}
                    onClick={() => setSpeed(s)}
                    className={`px-1.5 py-0.5 rounded font-mono text-[10px] cursor-pointer ${
                      speed === s
                        ? 'bg-sky-500 text-white font-bold'
                        : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                    }`}
                  >
                    {s}×
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400 font-semibold uppercase">Feed Mode</span>
              <div className="flex gap-1">
                {(['AUTO', 'MANUAL'] as const).map((cm) => (
                  <button
                    key={cm}
                    onClick={() => {
                      simRef.current.updateConfig({ controlMode: cm });
                      syncSnapshot();
                    }}
                    className={`px-2 py-0.5 rounded font-mono text-[10px] cursor-pointer ${
                      config.controlMode === cm
                        ? 'bg-sky-600 text-white font-bold'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {cm}
                  </button>
                ))}
                <button
                  onClick={() => {
                    simRef.current.addManualProduct();
                    syncSnapshot();
                  }}
                  disabled={runState === 'ESTOP'}
                  className="flex items-center gap-0.5 px-2 py-0.5 rounded bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-white font-mono text-[10px] cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  Add
                </button>
              </div>
            </div>
          </div>

          {/* Operating Mode */}
          <div className="border-t border-slate-700/60 pt-2.5">
            <div className="text-[11px] font-semibold text-sky-300 uppercase tracking-wider mb-1.5">
              Operating Mode
            </div>
            <div className="space-y-1.5 text-xs">
              {(
                [
                  { id: 'MODE_A', title: 'Mode A: Conventional Fixed', sub: 'F always at S2 (18s bottleneck)' },
                  { id: 'MODE_B', title: 'Mode B: Static Balanced', sub: 'F always at S3 (10-10-10-10s)' },
                  { id: 'MODE_C', title: 'Mode C: Dynamic PLC', sub: 'Real-time workload & fault routing' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  onClick={() => handleModeChange(m.id)}
                  className={`w-full text-left px-2.5 py-1.5 rounded border transition cursor-pointer ${
                    config.mode === m.id
                      ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                      : 'bg-slate-900/60 border-slate-700/70 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <div className="font-semibold text-[11px]">{m.title}</div>
                  <div className="text-[10px] text-slate-400">{m.sub}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Predefined Test Scenarios */}
          <div className="border-t border-slate-700/60 pt-2.5">
            <div className="text-[11px] font-semibold text-amber-300 uppercase tracking-wider mb-1.5">
              Predefined Lab Scenarios
            </div>
            <div className="grid grid-cols-3 gap-1 text-[10px]">
              <button
                onClick={() => handleApplyScenario('TEST_1')}
                className="py-1 px-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 cursor-pointer"
              >
                Test 1: Normal
              </button>
              <button
                onClick={() => handleApplyScenario('TEST_2')}
                className="py-1 px-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 cursor-pointer"
              >
                Test 2: High
              </button>
              <button
                onClick={() => handleApplyScenario('TEST_3')}
                className="py-1 px-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 cursor-pointer"
              >
                Test 3: Faults
              </button>
            </div>
          </div>

          {/* Parameters */}
          <div className="border-t border-slate-700/60 pt-2.5 space-y-2 text-[11px]">
            <div className="font-semibold text-slate-300 uppercase tracking-wider">
              Line Parameters
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-slate-400 text-[10px]">Arrival Int (s)</span>
                <input
                  type="number"
                  min={2}
                  max={60}
                  value={config.arrivalInterval}
                  onChange={(e) => {
                    simRef.current.updateConfig({ arrivalInterval: Math.max(2, Number(e.target.value)) });
                    syncSnapshot();
                  }}
                  className="mt-0.5 w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-slate-200"
                />
              </label>
              <label className="block">
                <span className="text-slate-400 text-[10px]">Buffer Cap</span>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={config.bufferCapacity}
                  onChange={(e) => {
                    simRef.current.updateConfig({ bufferCapacity: Math.max(1, Math.min(8, Number(e.target.value))) });
                    syncSnapshot();
                  }}
                  className="mt-0.5 w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-slate-200"
                />
              </label>
              <label className="block">
                <span className="text-slate-400 text-[10px]">Duration (s, 0=∞)</span>
                <input
                  type="number"
                  min={0}
                  max={3600}
                  step={30}
                  value={config.simDuration}
                  onChange={(e) => {
                    simRef.current.updateConfig({ simDuration: Math.max(0, Number(e.target.value)) });
                    syncSnapshot();
                  }}
                  className="mt-0.5 w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-slate-200"
                />
              </label>
              <label className="block">
                <span className="text-slate-400 text-[10px]">Flex Task F (s)</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={config.stationTimes.F_task}
                  onChange={(e) => {
                    simRef.current.updateConfig({
                      stationTimes: { ...config.stationTimes, F_task: Math.max(1, Number(e.target.value)) },
                    });
                    syncSnapshot();
                  }}
                  className="mt-0.5 w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-slate-200"
                />
              </label>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { k: 'S1', label: 'S1(s)', val: config.stationTimes.S1 },
                  { k: 'S2_base', label: 'S2(s)', val: config.stationTimes.S2_base },
                  { k: 'S3_base', label: 'S3(s)', val: config.stationTimes.S3_base },
                  { k: 'S4', label: 'S4(s)', val: config.stationTimes.S4 },
                ] as const
              ).map((st) => (
                <label key={st.k} className="block">
                  <span className="text-slate-400 text-[9px]">{st.label}</span>
                  <input
                    type="number"
                    min={1}
                    max={40}
                    value={st.val}
                    onChange={(e) => {
                      simRef.current.updateConfig({
                        stationTimes: {
                          ...config.stationTimes,
                          [st.k]: Math.max(1, Number(e.target.value)),
                        },
                      });
                      syncSnapshot();
                    }}
                    className="mt-0.5 w-full px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 font-mono text-[11px] text-slate-200"
                  />
                </label>
              ))}
            </div>
          </div>
        </aside>

        {/* CENTER: 3D Factory Viewport */}
        <section
          ref={viewportRef}
          className="lg:col-span-6 industrial-panel rounded overflow-hidden flex flex-col min-h-[460px] h-[640px]"
        >
          {/* Camera & Legend Toolbar */}
          <div className="px-3 py-1.5 bg-slate-900/90 border-b border-slate-700/70 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1">
              {(['PERSPECTIVE', 'TOP', 'FRONT', 'ISOMETRIC'] as CameraPreset[]).map((p) => (
                <button
                  key={p}
                  onClick={() => {
                    setCameraPreset(p);
                    setCameraTrigger((t) => t + 1);
                  }}
                  className={`px-2 py-0.5 rounded font-mono text-[10px] cursor-pointer ${
                    cameraPreset === p
                      ? 'bg-sky-600 text-white font-semibold'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-[10px] text-slate-300">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500" />Avail</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-blue-500" />Proc</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-yellow-500" />Wait</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500" />Fault</span>
              <button
                onClick={toggleFullscreen}
                className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                title="Toggle Fullscreen"
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* 3D Canvas */}
          <div className="flex-1 min-h-0">
            <FactoryScene3D
              snapshot={snapshot}
              cameraPreset={cameraPreset}
              cameraTrigger={cameraTrigger}
              onCanvasReady={(c) => {
                canvasRef.current = c;
              }}
            />
          </div>
        </section>

        {/* RIGHT PANEL: Live Workstation Monitoring */}
        <aside className="lg:col-span-3 industrial-panel rounded p-3 space-y-2.5 overflow-y-auto max-h-[640px]">
          <div className="flex items-center justify-between">
            <div className="text-[11px] font-semibold text-sky-300 uppercase tracking-wider">
              Workstation Monitoring
            </div>
            <span className="text-[10px] font-mono text-slate-400">
              Eff: {metrics.actualLineEfficiency.toFixed(1)}%
            </span>
          </div>

          <div className="space-y-2">
            {(['S1', 'S2', 'S3', 'S4'] as StationId[]).map((id) => {
              const st = stations[id];
              const util = metrics.stationUtilization[id];
              const pct =
                st.processingTotal > 0
                  ? Math.min(100, ((st.processingTotal - st.processingRemaining) / st.processingTotal) * 100)
                  : 0;
              const prod = st.currentProductId
                ? snapshot.products.find((p) => p.id === st.currentProductId)
                : undefined;

              return (
                <div
                  key={id}
                  className="bg-slate-900/75 border border-slate-700/70 rounded p-2 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold text-slate-100">{st.id}</span>{' '}
                      <span className="text-[11px] text-slate-400">{st.name}</span>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[9px] font-mono font-bold ${STATUS_BADGE[st.status]}`}
                    >
                      {st.status}
                    </span>
                  </div>

                  {/* Progress */}
                  <div className="h-1.5 bg-slate-800 rounded overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        st.faulted ? 'bg-red-500' : 'bg-sky-500'
                      }`}
                      style={{ width: `${st.currentProductId ? pct : 0}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between font-mono text-[10px] text-slate-300">
                    <span>
                      Part: {prod ? `${prod.code}${prod.fAssignedTo ? ` [F→${prod.fAssignedTo}]` : ''}` : '—'}
                    </span>
                    <span>Util: {util.toFixed(1)}%</span>
                  </div>

                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-mono text-slate-400">
                      Busy {st.busyTime.toFixed(0)}s | Idle {st.idleTime.toFixed(0)}s
                    </span>
                    {st.faulted ? (
                      <button
                        onClick={() => {
                          simRef.current.restoreStation(id);
                          syncSnapshot();
                        }}
                        className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-700 hover:bg-emerald-600 text-white font-mono cursor-pointer"
                      >
                        <Wrench className="w-3 h-3" />
                        Restore
                      </button>
                    ) : (
                      <button
                        onClick={() => {
                          simRef.current.triggerStationFault(id, 0);
                          syncSnapshot();
                        }}
                        className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-900/70 hover:bg-red-700 border border-red-500/40 text-red-200 font-mono cursor-pointer"
                      >
                        <ShieldAlert className="w-3 h-3" />
                        Fault
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Buffers & Key Metrics */}
          <div className="border-t border-slate-700/60 pt-2 space-y-1.5 text-[11px]">
            <div className="font-semibold text-slate-300 uppercase tracking-wider">
              Intermediate Buffers
            </div>
            {(['B1', 'B2', 'B3'] as const).map((bId) => {
              const b = buffers[bId];
              const pct = (b.productIds.length / Math.max(1, b.capacity)) * 100;
              return (
                <div key={bId} className="space-y-0.5">
                  <div className="flex justify-between font-mono text-[10px]">
                    <span className="text-slate-300">{b.name}</span>
                    <span className={b.productIds.length >= b.capacity ? 'text-red-400 font-bold' : 'text-slate-400'}>
                      {b.productIds.length} / {b.capacity}
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-800 rounded overflow-hidden">
                    <div
                      className={`h-full ${
                        b.productIds.length >= b.capacity ? 'bg-red-500' : 'bg-amber-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="border-t border-slate-700/60 pt-2 grid grid-cols-2 gap-1.5 font-mono text-[10px]">
            <div className="bg-slate-950/70 border border-slate-800 rounded p-1.5">
              <div className="text-slate-400">Bottleneck</div>
              <div className="text-amber-300 font-bold">{metrics.bottleneckStation}</div>
            </div>
            <div className="bg-slate-950/70 border border-slate-800 rounded p-1.5">
              <div className="text-slate-400">F (S2 / S3)</div>
              <div className="text-sky-300 font-bold">
                {metrics.fAssignedS2Count} / {metrics.fAssignedS3Count}
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* BOTTOM PANEL: PLC, Graphs & Event Logs */}
      <section className="mx-2.5 mb-2.5 industrial-panel rounded p-3">
        <div className="flex items-center justify-between border-b border-slate-700/70 pb-2 mb-3">
          <div className="flex items-center gap-1.5 text-xs">
            <button
              onClick={() => setActiveTab('PLC')}
              className={`px-3 py-1 rounded font-semibold cursor-pointer ${
                activeTab === 'PLC'
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              PLC I/O &amp; Ladder Logic
            </button>
            <button
              onClick={() => setActiveTab('GRAPHS')}
              className={`px-3 py-1 rounded font-semibold cursor-pointer ${
                activeTab === 'GRAPHS'
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              Performance Graphs &amp; Comparison
            </button>
            <button
              onClick={() => setActiveTab('LOGS')}
              className={`px-3 py-1 rounded font-semibold cursor-pointer ${
                activeTab === 'LOGS'
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              PLC Event Logs ({snapshot.logs.length})
            </button>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-slate-400 font-mono">
            <Activity className="w-3.5 h-3.5 text-emerald-400" />
            Deterministic Step: 50ms | Seed: {config.seed}
          </div>
        </div>

        {activeTab === 'PLC' && <PlcMonitorPanel plc={plc} />}
        {activeTab === 'GRAPHS' && (
          <AnalyticsPanel
            snapshot={snapshot}
            comparisons={comparisons}
            onRunBenchmark={handleRunBenchmark}
            onClearComparisons={() => setComparisons([])}
          />
        )}
        {activeTab === 'LOGS' && (
          <div className="max-h-60 overflow-y-auto bg-slate-950/80 border border-slate-800 rounded p-2 font-mono text-[11px] space-y-1">
            {snapshot.logs.map((log) => (
              <div key={log.id} className="flex items-start gap-2 border-b border-slate-900 pb-0.5">
                <span className="text-slate-500 w-14 shrink-0">{log.simTime.toFixed(2)}s</span>
                <span
                  className={`px-1 rounded text-[9px] w-12 text-center shrink-0 ${
                    log.severity === 'FAULT'
                      ? 'bg-red-500/20 text-red-300'
                      : log.severity === 'WARN'
                      ? 'bg-amber-500/20 text-amber-300'
                      : log.severity === 'PLC'
                      ? 'bg-sky-500/20 text-sky-300'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {log.severity}
                </span>
                <span className="text-slate-400 w-16 shrink-0">[{log.source}]</span>
                <span className="text-slate-200">{log.message}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default App;
