import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ExperimentComparisonRow,
  SimulationSnapshot,
  StationId,
  TestScenarioId,
} from '../sim/types';

interface AnalyticsPanelProps {
  snapshot: SimulationSnapshot;
  comparisons: ExperimentComparisonRow[];
  onRunBenchmark: (scenario: TestScenarioId) => void;
  onClearComparisons: () => void;
}

export const AnalyticsPanel: React.FC<AnalyticsPanelProps> = ({
  snapshot,
  comparisons,
  onRunBenchmark,
  onClearComparisons,
}) => {
  const { metrics, history } = snapshot;

  const stationData = (['S1', 'S2', 'S3', 'S4'] as StationId[]).map((id) => ({
    station: id,
    utilization: Number(metrics.stationUtilization[id].toFixed(1)),
    idleTime: Number(metrics.stationIdleTime[id].toFixed(1)),
    blockedTime: Number(metrics.stationBlockedTime[id].toFixed(1)),
    busyTime: Number(snapshot.stations[id].busyTime.toFixed(1)),
    nominalTime: metrics.theoreticalStationTimes[id],
  }));

  const fDistData = [
    { name: 'F at S2', value: metrics.fAssignedS2Count, color: '#f59e0b' },
    { name: 'F at S3', value: metrics.fAssignedS3Count, color: '#06b6d4' },
  ];

  // Find latest Mode A vs Mode C rows for side-by-side comparison
  const latestA = [...comparisons].reverse().find((r) => r.mode === 'MODE_A');
  const latestC = [...comparisons].reverse().find((r) => r.mode === 'MODE_C');

  return (
    <div className="space-y-4 text-xs">
      {/* Theoretical vs Actual Validation Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="bg-slate-900/75 border border-slate-700/70 rounded p-3">
          <div className="text-[11px] font-semibold text-amber-300 uppercase tracking-wider mb-2">
            Theoretical Line-Balancing Reference ({snapshot.config.mode.replace('_', ' ')})
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
            <div className="bg-slate-950/70 p-2 rounded border border-slate-800">
              <div className="text-[10px] text-slate-400">Bottleneck Cycle</div>
              <div className="text-sm font-bold text-slate-100">
                {metrics.theoreticalBottleneckTime.toFixed(1)} s
              </div>
            </div>
            <div className="bg-slate-950/70 p-2 rounded border border-slate-800">
              <div className="text-[10px] text-slate-400">Theo. Efficiency</div>
              <div className="text-sm font-bold text-amber-300">
                {metrics.theoreticalEfficiency.toFixed(2)}%
              </div>
            </div>
            <div className="bg-slate-950/70 p-2 rounded border border-slate-800">
              <div className="text-[10px] text-slate-400">Balance Delay</div>
              <div className="text-sm font-bold text-slate-200">
                {metrics.theoreticalBalanceDelay.toFixed(2)}%
              </div>
            </div>
            <div className="bg-slate-950/70 p-2 rounded border border-slate-800">
              <div className="text-[10px] text-slate-400">Ideal Throughput</div>
              <div className="text-sm font-bold text-sky-300">
                {metrics.theoreticalThroughputPerHour.toFixed(0)} p/hr
              </div>
            </div>
          </div>
          <div className="mt-1.5 text-[10px] text-slate-400">
            Nominal times: S1={metrics.theoreticalStationTimes.S1}s, S2=
            {metrics.theoreticalStationTimes.S2}s, S3={metrics.theoreticalStationTimes.S3}s, S4=
            {metrics.theoreticalStationTimes.S4}s (Work Content = 40s)
          </div>
        </div>

        <div className="bg-slate-900/75 border border-sky-500/30 rounded p-3">
          <div className="text-[11px] font-semibold text-sky-300 uppercase tracking-wider mb-2">
            Actual Measured Simulation Performance (Live)
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
            <div className="bg-slate-950/70 p-2 rounded border border-slate-800">
              <div className="text-[10px] text-slate-400">Avg Cycle Time</div>
              <div className="text-sm font-bold text-slate-100">
                {metrics.avgCycleTime > 0 ? `${metrics.avgCycleTime.toFixed(2)} s` : '—'}
              </div>
            </div>
            <div className="bg-slate-950/70 p-2 rounded border border-slate-800">
              <div className="text-[10px] text-slate-400">Measured Eff.</div>
              <div className="text-sm font-bold text-emerald-300">
                {metrics.actualLineEfficiency.toFixed(2)}%
              </div>
            </div>
            <div className="bg-slate-950/70 p-2 rounded border border-slate-800">
              <div className="text-[10px] text-slate-400">Avg Flow Time</div>
              <div className="text-sm font-bold text-slate-200">
                {metrics.avgFlowTime > 0 ? `${metrics.avgFlowTime.toFixed(1)} s` : '—'}
              </div>
            </div>
            <div className="bg-slate-950/70 p-2 rounded border border-slate-800">
              <div className="text-[10px] text-slate-400">Actual Throughput</div>
              <div className="text-sm font-bold text-sky-300">
                {metrics.throughputPerHour.toFixed(1)} p/hr
              </div>
            </div>
          </div>
          <div className="mt-1.5 text-[10px] text-slate-400">
            Includes startup transient, conveyor transit, starvation, blocking & fault downtime.
          </div>
        </div>
      </div>

      {/* Real-time Graphs Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {/* 1. Station Utilization & Workload */}
        <div className="bg-slate-900/70 border border-slate-700/60 rounded p-2.5 h-56 flex flex-col">
          <div className="text-[11px] font-semibold text-slate-200 mb-1">
            Station Utilization (%)
          </div>
          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stationData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="station" stroke="#94a3b8" fontSize={10} />
                <YAxis stroke="#94a3b8" fontSize={10} domain={[0, 100]} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155' }} />
                <Bar dataKey="utilization" name="Utilization %" fill="#38bdf8" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. Throughput vs Time */}
        <div className="bg-slate-900/70 border border-slate-700/60 rounded p-2.5 h-56 flex flex-col">
          <div className="text-[11px] font-semibold text-slate-200 mb-1">
            Throughput (products/hr) & Finished Count
          </div>
          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={history}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="time" stroke="#94a3b8" fontSize={10} />
                <YAxis stroke="#94a3b8" fontSize={10} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155' }} />
                <Legend wrapperStyle={{ fontSize: '10px' }} />
                <Line
                  type="monotone"
                  dataKey="throughputPerHour"
                  name="Throughput (p/hr)"
                  stroke="#38bdf8"
                  dot={false}
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="finishedCount"
                  name="Finished"
                  stroke="#10b981"
                  dot={false}
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 3. Buffer Queue Lengths vs Time */}
        <div className="bg-slate-900/70 border border-slate-700/60 rounded p-2.5 h-56 flex flex-col">
          <div className="text-[11px] font-semibold text-slate-200 mb-1">
            Buffer Queue Length vs Time
          </div>
          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={history}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="time" stroke="#94a3b8" fontSize={10} />
                <YAxis stroke="#94a3b8" fontSize={10} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155' }} />
                <Legend wrapperStyle={{ fontSize: '10px' }} />
                <Line type="stepAfter" dataKey="qB1" name="Buffer 1" stroke="#f59e0b" dot={false} strokeWidth={2} />
                <Line type="stepAfter" dataKey="qB2" name="Buffer 2" stroke="#06b6d4" dot={false} strokeWidth={2} />
                <Line type="stepAfter" dataKey="qB3" name="Buffer 3" stroke="#a855f7" dot={false} strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 4. Idle vs Busy vs Blocked Time */}
        <div className="bg-slate-900/70 border border-slate-700/60 rounded p-2.5 h-56 flex flex-col">
          <div className="text-[11px] font-semibold text-slate-200 mb-1">
            Busy vs Idle vs Blocked Time (s)
          </div>
          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stationData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="station" stroke="#94a3b8" fontSize={10} />
                <YAxis stroke="#94a3b8" fontSize={10} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155' }} />
                <Legend wrapperStyle={{ fontSize: '10px' }} />
                <Bar dataKey="busyTime" name="Busy (s)" fill="#3b82f6" />
                <Bar dataKey="idleTime" name="Idle (s)" fill="#22c55e" />
                <Bar dataKey="blockedTime" name="Blocked (s)" fill="#eab308" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 5. Workstation Workload Distribution (Nominal + F) */}
        <div className="bg-slate-900/70 border border-slate-700/60 rounded p-2.5 h-56 flex flex-col">
          <div className="text-[11px] font-semibold text-slate-200 mb-1">
            Nominal Station Workload (s)
          </div>
          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stationData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="station" stroke="#94a3b8" fontSize={10} />
                <YAxis stroke="#94a3b8" fontSize={10} domain={[0, 20]} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155' }} />
                <Bar dataKey="nominalTime" name="Assigned Cycle (s)" fill="#8b5cf6" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 6. Flexible Task F Allocation Distribution */}
        <div className="bg-slate-900/70 border border-slate-700/60 rounded p-2.5 h-56 flex flex-col">
          <div className="text-[11px] font-semibold text-slate-200 mb-1">
            Flexible Task F Allocation (S2 vs S3)
          </div>
          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={fDistData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={38}
                  outerRadius={62}
                  paddingAngle={4}
                  label={({ name, value }) => `${name}: ${value}`}
                >
                  {fDistData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Experimental Comparison Benchmark & Table */}
      <div className="bg-slate-900/75 border border-slate-700/70 rounded p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold text-sky-300 uppercase tracking-wider">
              Experimental Comparison Table (Identical Seed & Duration)
            </div>
            <div className="text-[10px] text-slate-400">
              Run all three modes (A, B, C) deterministically under each lab test condition to compare actual results.
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => onRunBenchmark('TEST_1')}
              className="px-2.5 py-1 rounded bg-sky-600/80 hover:bg-sky-500 text-white font-medium transition cursor-pointer"
            >
              Run Test 1 (All Modes)
            </button>
            <button
              onClick={() => onRunBenchmark('TEST_2')}
              className="px-2.5 py-1 rounded bg-amber-600/80 hover:bg-amber-500 text-white font-medium transition cursor-pointer"
            >
              Run Test 2 (High Demand)
            </button>
            <button
              onClick={() => onRunBenchmark('TEST_3')}
              className="px-2.5 py-1 rounded bg-purple-600/80 hover:bg-purple-500 text-white font-medium transition cursor-pointer"
            >
              Run Test 3 (Faults & Var)
            </button>
            {comparisons.length > 0 && (
              <button
                onClick={onClearComparisons}
                className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600 transition cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Side-by-side Conventional vs Dynamic Summary */}
        {latestA && latestC && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 bg-slate-950/70 border border-slate-800 rounded p-2.5">
            <div className="border-r border-slate-800 pr-2">
              <div className="text-[10px] uppercase text-amber-300 font-semibold">
                Side-by-Side: Conventional Fixed (Mode A)
              </div>
              <div className="mt-1 grid grid-cols-3 gap-2 font-mono text-[11px]">
                <div>Finished: <span className="text-white font-bold">{latestA.finishedProducts}</span></div>
                <div>Throughput: <span className="text-white font-bold">{latestA.throughputPerHour} p/h</span></div>
                <div>Avg Util: <span className="text-white font-bold">{latestA.avgUtilization}%</span></div>
              </div>
            </div>
            <div className="pl-1">
              <div className="text-[10px] uppercase text-emerald-300 font-semibold">
                Side-by-Side: Dynamic PLC (Mode C)
              </div>
              <div className="mt-1 grid grid-cols-3 gap-2 font-mono text-[11px]">
                <div>Finished: <span className="text-emerald-300 font-bold">{latestC.finishedProducts}</span></div>
                <div>Throughput: <span className="text-emerald-300 font-bold">{latestC.throughputPerHour} p/h</span></div>
                <div>Avg Util: <span className="text-emerald-300 font-bold">{latestC.avgUtilization}%</span></div>
              </div>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse font-mono text-[11px]">
            <thead>
              <tr className="border-b border-slate-700 text-slate-400">
                <th className="py-1.5 px-2">Mode</th>
                <th className="py-1.5 px-2">Operating Condition</th>
                <th className="py-1.5 px-2">Finished</th>
                <th className="py-1.5 px-2">Avg Cycle (s)</th>
                <th className="py-1.5 px-2">Avg Util (%)</th>
                <th className="py-1.5 px-2">Throughput (p/hr)</th>
                <th className="py-1.5 px-2">Total Idle (s)</th>
                <th className="py-1.5 px-2">Bottleneck</th>
                <th className="py-1.5 px-2">F (S2/S3)</th>
              </tr>
            </thead>
            <tbody>
              {comparisons.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-4 text-center text-slate-500 font-sans">
                    Click one of the "Run Test" buttons above to execute Modes A, B, and C side-by-side.
                  </td>
                </tr>
              ) : (
                comparisons.map((row) => (
                  <tr key={row.id} className="border-b border-slate-800/80 hover:bg-slate-800/40">
                    <td className="py-1.5 px-2 font-semibold text-sky-300">{row.mode}</td>
                    <td className="py-1.5 px-2 text-slate-300">{row.condition}</td>
                    <td className="py-1.5 px-2 text-slate-100">{row.finishedProducts}</td>
                    <td className="py-1.5 px-2 text-slate-200">{row.avgCycleTime}</td>
                    <td className="py-1.5 px-2 text-emerald-300">{row.avgUtilization}%</td>
                    <td className="py-1.5 px-2 text-sky-300">{row.throughputPerHour}</td>
                    <td className="py-1.5 px-2 text-slate-300">{row.totalIdleTime}</td>
                    <td className="py-1.5 px-2 text-amber-300">{row.bottleneck}</td>
                    <td className="py-1.5 px-2 text-slate-300">
                      {row.fS2Count} / {row.fS3Count}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
