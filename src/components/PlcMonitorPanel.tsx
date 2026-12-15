import React from 'react';
import { PlcState } from '../sim/types';

interface PlcMonitorPanelProps {
  plc: PlcState;
}

const INPUT_LABELS: { key: keyof PlcState['inputs']; addr: string; desc: string }[] = [
  { key: 'I0_0', addr: 'I0.0', desc: 'Product Arrival Sensor' },
  { key: 'I0_1', addr: 'I0.1', desc: 'S1 Completion Sensor' },
  { key: 'I0_2', addr: 'I0.2', desc: 'S2 Product Detection' },
  { key: 'I0_3', addr: 'I0.3', desc: 'S3 Product Detection' },
  { key: 'I0_4', addr: 'I0.4', desc: 'S4 Product Detection' },
  { key: 'I0_5', addr: 'I0.5', desc: 'Start Pushbutton' },
  { key: 'I0_6', addr: 'I0.6', desc: 'Stop Pushbutton' },
  { key: 'I0_7', addr: 'I0.7', desc: 'Emergency Stop (NC)' },
];

const OUTPUT_LABELS: { key: keyof PlcState['outputs']; addr: string; desc: string }[] = [
  { key: 'Q0_0', addr: 'Q0.0', desc: 'Conveyor Drive Motor' },
  { key: 'Q0_1', addr: 'Q0.1', desc: 'S1 Press Actuator' },
  { key: 'Q0_2', addr: 'Q0.2', desc: 'S2 Fitting Actuator' },
  { key: 'Q0_3', addr: 'Q0.3', desc: 'S3 Inspection/Assembly' },
  { key: 'Q0_4', addr: 'Q0.4', desc: 'S4 Packaging Actuator' },
  { key: 'Q0_5', addr: 'Q0.5', desc: 'Finished Product Beacon' },
  { key: 'Q0_6', addr: 'Q0.6', desc: 'Fault / Alarm Beacon' },
];

function LadderContact({
  label,
  active,
  nc = false,
}: {
  label: string;
  active: boolean;
  nc?: boolean;
}) {
  const energized = nc ? !active : active;
  return (
    <div className="flex flex-col items-center">
      <span className="text-[9px] font-mono text-slate-400 mb-0.5">{label}</span>
      <div
        className={`px-1.5 py-0.5 border-x-2 font-mono text-[10px] leading-none transition-colors ${
          energized
            ? 'border-emerald-400 text-emerald-300 bg-emerald-500/15'
            : 'border-slate-600 text-slate-500 bg-slate-900/60'
        }`}
      >
        {nc ? '|/|' : '| |'}
      </div>
    </div>
  );
}

function LadderCoil({ label, active }: { label: string; active: boolean }) {
  return (
    <div className="flex flex-col items-center">
      <span className="text-[9px] font-mono text-slate-400 mb-0.5">{label}</span>
      <div
        className={`px-2 py-0.5 rounded-full border font-mono text-[10px] leading-none transition-colors ${
          active
            ? 'border-sky-400 text-sky-200 bg-sky-500/25 shadow-[0_0_8px_rgba(56,189,248,0.4)]'
            : 'border-slate-600 text-slate-500 bg-slate-900/60'
        }`}
      >
        ( {active ? '1' : '0'} )
      </div>
    </div>
  );
}

function LadderWire({ energized }: { energized: boolean }) {
  return (
    <div
      className={`h-[2px] flex-1 min-w-[12px] mt-3 transition-colors ${
        energized ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.5)]' : 'bg-slate-700'
      }`}
    />
  );
}

export const PlcMonitorPanel: React.FC<PlcMonitorPanelProps> = ({ plc }) => {
  const run = plc.tags.SYSTEM_RUNNING;
  const estop = plc.inputs.I0_7;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs">
      {/* Digital Inputs */}
      <div className="lg:col-span-3 bg-slate-900/70 border border-slate-700/60 rounded p-2.5">
        <div className="text-[11px] font-semibold text-sky-300 uppercase tracking-wider mb-2 flex justify-between">
          <span>Digital Inputs (DI)</span>
          <span className="font-mono text-slate-400">Scan #{plc.scanCount}</span>
        </div>
        <div className="space-y-1">
          {INPUT_LABELS.map((item) => {
            const val = plc.inputs[item.key];
            return (
              <div
                key={item.key}
                className="flex items-center justify-between px-1.5 py-1 rounded bg-slate-950/60 border border-slate-800"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      val
                        ? item.key === 'I0_7'
                          ? 'bg-red-500 shadow-[0_0_6px_#ef4444]'
                          : 'bg-emerald-400 shadow-[0_0_6px_#34d399]'
                        : 'bg-slate-700'
                    }`}
                  />
                  <span className="font-mono text-slate-200">{item.addr}</span>
                  <span className="text-slate-400 truncate max-w-[140px]">{item.desc}</span>
                </div>
                <span
                  className={`font-mono text-[10px] px-1 rounded ${
                    val ? 'text-emerald-300 bg-emerald-950/70' : 'text-slate-500'
                  }`}
                >
                  {val ? 'TRUE' : 'FALSE'}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Digital Outputs */}
      <div className="lg:col-span-3 bg-slate-900/70 border border-slate-700/60 rounded p-2.5">
        <div className="text-[11px] font-semibold text-amber-300 uppercase tracking-wider mb-2">
          Digital Outputs (DO)
        </div>
        <div className="space-y-1">
          {OUTPUT_LABELS.map((item) => {
            const val = plc.outputs[item.key];
            return (
              <div
                key={item.key}
                className="flex items-center justify-between px-1.5 py-1 rounded bg-slate-950/60 border border-slate-800"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      val
                        ? item.key === 'Q0_6'
                          ? 'bg-red-500 shadow-[0_0_6px_#ef4444]'
                          : 'bg-sky-400 shadow-[0_0_6px_#38bdf8]'
                        : 'bg-slate-700'
                    }`}
                  />
                  <span className="font-mono text-slate-200">{item.addr}</span>
                  <span className="text-slate-400 truncate max-w-[140px]">{item.desc}</span>
                </div>
                <span
                  className={`font-mono text-[10px] px-1 rounded ${
                    val ? 'text-sky-300 bg-sky-950/70' : 'text-slate-500'
                  }`}
                >
                  {val ? 'ON' : 'OFF'}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Timers, Counters & Internal Tags */}
      <div className="lg:col-span-3 bg-slate-900/70 border border-slate-700/60 rounded p-2.5 flex flex-col justify-between gap-2">
        <div>
          <div className="text-[11px] font-semibold text-emerald-300 uppercase tracking-wider mb-1.5">
            TON Timers & Counters
          </div>
          <div className="space-y-1.5">
            {Object.values(plc.timers).map((t) => {
              const pct = t.pt > 0 ? Math.min(100, (t.et / t.pt) * 100) : 0;
              return (
                <div key={t.id} className="bg-slate-950/60 border border-slate-800 rounded p-1.5">
                  <div className="flex justify-between font-mono text-[10px] mb-1">
                    <span className={t.in ? 'text-sky-300' : 'text-slate-400'}>{t.id}</span>
                    <span className="text-slate-300">
                      {t.et.toFixed(1)}s / {t.pt.toFixed(1)}s
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-800 rounded overflow-hidden">
                    <div
                      className={`h-full transition-all ${t.in ? 'bg-sky-500' : 'bg-slate-600'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
          <div className="bg-slate-950/70 border border-slate-800 rounded px-2 py-1 flex justify-between">
            <span className="text-slate-400">CTU_IN</span>
            <span className="text-slate-100 font-bold">{plc.counters.CTU_IN}</span>
          </div>
          <div className="bg-slate-950/70 border border-slate-800 rounded px-2 py-1 flex justify-between">
            <span className="text-slate-400">CTU_OUT</span>
            <span className="text-emerald-300 font-bold">{plc.counters.CTU_OUT}</span>
          </div>
          <div className="bg-slate-950/70 border border-slate-800 rounded px-2 py-1 flex justify-between">
            <span className="text-slate-400">F@S2</span>
            <span className="text-amber-300 font-bold">{plc.counters.CTU_F_S2}</span>
          </div>
          <div className="bg-slate-950/70 border border-slate-800 rounded px-2 py-1 flex justify-between">
            <span className="text-slate-400">F@S3</span>
            <span className="text-cyan-300 font-bold">{plc.counters.CTU_F_S3}</span>
          </div>
        </div>
      </div>

      {/* Live Ladder Logic Visualization */}
      <div className="lg:col-span-3 bg-slate-900/70 border border-slate-700/60 rounded p-2.5">
        <div className="text-[11px] font-semibold text-purple-300 uppercase tracking-wider mb-2">
          Live Ladder Logic (LD)
        </div>
        <div className="space-y-2.5 border-l-2 border-r-2 border-slate-600 px-2 py-1 bg-slate-950/70 rounded">
          {/* Rung 1: System Run & Conveyor */}
          <div className="flex items-center gap-1">
            <LadderContact label="RUN" active={run} />
            <LadderWire energized={run} />
            <LadderContact label="I0.7" active={estop} nc />
            <LadderWire energized={run && !estop} />
            <LadderCoil label="Q0.0" active={plc.outputs.Q0_0} />
          </div>

          {/* Rung 2: S1 Press Interlock */}
          <div className="flex items-center gap-1">
            <LadderContact label="RUN" active={run} />
            <LadderWire energized={run} />
            <LadderContact label="S1_BUSY" active={plc.tags.S1_BUSY} />
            <LadderWire energized={plc.outputs.Q0_1} />
            <LadderCoil label="Q0.1" active={plc.outputs.Q0_1} />
          </div>

          {/* Rung 3: S2 + Dynamic F */}
          <div className="flex items-center gap-1">
            <LadderContact label="I0.2" active={plc.inputs.I0_2} />
            <LadderWire energized={plc.inputs.I0_2} />
            <LadderContact label="F_S2" active={plc.tags.F_ASSIGNED_S2} />
            <LadderWire energized={plc.outputs.Q0_2} />
            <LadderCoil label="Q0.2" active={plc.outputs.Q0_2} />
          </div>

          {/* Rung 4: S3 + Dynamic F */}
          <div className="flex items-center gap-1">
            <LadderContact label="I0.3" active={plc.inputs.I0_3} />
            <LadderWire energized={plc.inputs.I0_3} />
            <LadderContact label="F_S3" active={plc.tags.F_ASSIGNED_S3} />
            <LadderWire energized={plc.outputs.Q0_3} />
            <LadderCoil label="Q0.3" active={plc.outputs.Q0_3} />
          </div>

          {/* Rung 5: Fault & E-Stop */}
          <div className="flex items-center gap-1">
            <LadderContact label="SYS_FLT" active={plc.tags.SYSTEM_FAULT} />
            <LadderWire energized={plc.outputs.Q0_6} />
            <LadderCoil label="Q0.6" active={plc.outputs.Q0_6} />
          </div>
        </div>
      </div>
    </div>
  );
};
