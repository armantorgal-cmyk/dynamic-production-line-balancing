import { jsPDF } from 'jspdf';
import {
  ExperimentComparisonRow,
  SimulationSnapshot,
  StationId,
} from '../sim/types';

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportExperimentalResultsCsv(
  comparisons: ExperimentComparisonRow[],
  snapshot: SimulationSnapshot
) {
  const rows =
    comparisons.length > 0
      ? comparisons
      : [
          {
            mode: snapshot.config.mode,
            condition: 'Current Live Run',
            simDuration: Number(snapshot.simTime.toFixed(1)),
            finishedProducts: snapshot.metrics.finishedProducts,
            avgCycleTime: Number(snapshot.metrics.avgCycleTime.toFixed(2)),
            avgUtilization: Number(snapshot.metrics.avgUtilization.toFixed(1)),
            throughputPerHour: Number(snapshot.metrics.throughputPerHour.toFixed(1)),
            totalIdleTime: Number(snapshot.metrics.totalIdleTime.toFixed(1)),
            bottleneck: snapshot.metrics.bottleneckStation,
            fS2Count: snapshot.metrics.fAssignedS2Count,
            fS3Count: snapshot.metrics.fAssignedS3Count,
          },
        ];

  const header =
    'Mode,Condition,SimDuration_s,FinishedProducts,AvgCycleTime_s,AvgUtilization_pct,Throughput_per_hr,TotalIdleTime_s,Bottleneck,F_at_S2,F_at_S3';
  const lines = rows.map(
    (r) =>
      `${r.mode},"${r.condition}",${r.simDuration},${r.finishedProducts},${r.avgCycleTime},${r.avgUtilization},${r.throughputPerHour},${r.totalIdleTime},${r.bottleneck},${r.fS2Count},${r.fS3Count}`
  );
  downloadBlob(
    new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' }),
    `exp10_results_${Date.now()}.csv`
  );
}

export function exportPlcLogsCsv(snapshot: SimulationSnapshot) {
  const header = 'LogID,SimTime_s,Severity,Source,Message';
  const lines = snapshot.logs.map(
    (l) => `${l.id},${l.simTime},${l.severity},"${l.source}","${l.message.replace(/"/g, '""')}"`
  );
  downloadBlob(
    new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' }),
    `exp10_plc_logs_${Date.now()}.csv`
  );
}

export function exportWorkstationDataCsv(snapshot: SimulationSnapshot) {
  const header =
    'Station,Name,Status,CompletedCount,BusyTime_s,IdleTime_s,BlockedTime_s,WaitingTime_s,Utilization_pct';
  const lines = (['S1', 'S2', 'S3', 'S4'] as StationId[]).map((id) => {
    const st = snapshot.stations[id];
    const util = snapshot.metrics.stationUtilization[id].toFixed(2);
    return `${st.id},"${st.name}",${st.status},${st.completedCount},${st.busyTime.toFixed(2)},${st.idleTime.toFixed(2)},${st.blockedTime.toFixed(2)},${st.waitingTime.toFixed(2)},${util}`;
  });
  downloadBlob(
    new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' }),
    `exp10_workstations_${Date.now()}.csv`
  );
}

export function captureSceneScreenshot(canvas: HTMLCanvasElement | null) {
  if (!canvas) return;
  const dataUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `exp10_3d_line_${Date.now()}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function exportPdfExperimentReport(
  snapshot: SimulationSnapshot,
  comparisons: ExperimentComparisonRow[],
  canvas: HTMLCanvasElement | null
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let y = 16;
  const margin = 14;
  const maxW = 182;

  const addHeading = (title: string) => {
    if (y > 265) {
      doc.addPage();
      y = 16;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(14, 116, 144);
    doc.text(title, margin, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(30, 41, 59);
  };

  const addParagraph = (text: string) => {
    const lines = doc.splitTextToSize(text, maxW);
    for (const line of lines) {
      if (y > 278) {
        doc.addPage();
        y = 16;
      }
      doc.text(line, margin, y);
      y += 4.5;
    }
    y += 2;
  };

  // Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text('EXPERIMENT 10: DYNAMIC PRODUCTION LINE BALANCING', margin, y);
  y += 6;
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text('Using PLC-Based Workstation Control — Mechanical Engineering Automation Lab', margin, y);
  y += 8;

  addHeading('1. Aim');
  addParagraph(
    'To develop and evaluate a PLC-based automated production line that dynamically redistributes compatible flexible tasks between workstations based on real-time station availability, workload, and buffer queue status.'
  );

  addHeading('2. Problem Statement');
  addParagraph(
    'Conventional fixed-allocation assembly lines suffer from severe bottlenecking when one station carries disproportionate work content (e.g., S2 = 18s vs S3 = 2s), resulting in upstream buffer congestion, downstream starvation, and low line balancing efficiency (55.56%).'
  );

  addHeading('3. Equipment and Software');
  addParagraph(
    'Virtual 3D Industrial Automation Simulator built with React, TypeScript, Three.js (React Three Fiber), Deterministic Discrete-Event Simulation Engine (50 ms fixed clock), Virtual PLC Controller (DI/DO, TON Timers, Counters, Interlocks, Ladder Logic), and Recharts.'
  );

  addHeading('4. Production Line Configuration');
  addParagraph(
    'Serial Layout: Product Source -> S1 (Base Assembly, 10s) -> Buffer 1 -> S2 (Component Fitting, 10s base + optional F=8s) -> Buffer 2 -> S3 (Secondary & Inspection, 2s base + optional F=8s) -> Buffer 3 -> S4 (Final Assembly & Packaging, 10s) -> Finished Products. Total work content = 40s.'
  );

  addHeading('5. Working Principle & PLC Control Sequence');
  addParagraph(
    'The virtual PLC scans digital inputs (I0.0-I0.7), executes rising-edge detection and TON timers, enforces E-Stop and buffer-capacity interlocks, and assigns flexible task F (8s) per unique product ID. In Mode C (Dynamic PLC Allocation), before a product enters S2, the PLC evaluates remaining processing times, queued workloads in B1 and B2, and station fault status to assign F to either S2 or S3.'
  );

  addHeading('6. Experimental Procedure');
  addParagraph(
    '1) Configure workstation times (S1=10s, S2_base=10s, S3_base=2s, S4=10s, F=8s). 2) Select operating mode (Mode A: Conventional, Mode B: Static Balanced, Mode C: Dynamic PLC). 3) Execute Test 1 (Normal, 10s arrival), Test 2 (High Demand, 6s arrival), and Test 3 (Variable times & faults) under identical seed and duration. 4) Record throughput, utilization, idle time, and bottleneck.'
  );

  if (canvas) {
    try {
      const imgData = canvas.toDataURL('image/png');
      if (y > 195) {
        doc.addPage();
        y = 16;
      }
      addHeading('7. 3D Simulation Viewport Snapshot');
      doc.addImage(imgData, 'PNG', margin, y, 175, 82);
      y += 87;
    } catch {
      // Ignore canvas taint if any
    }
  }

  addHeading('8. Theoretical Reference vs Measured Simulation Results');
  const m = snapshot.metrics;
  addParagraph(
    `Theoretical Reference (${snapshot.config.mode}): Bottleneck Cycle = ${m.theoreticalBottleneckTime.toFixed(1)} s | Line Efficiency = ${m.theoreticalEfficiency.toFixed(2)}% | Balance Delay = ${m.theoreticalBalanceDelay.toFixed(2)}% | Ideal Throughput = ${m.theoreticalThroughputPerHour.toFixed(0)} products/hr.`
  );
  addParagraph(
    `Measured Simulation (Elapsed ${snapshot.simTime.toFixed(1)} s): Introduced = ${m.productsIntroduced} | Finished = ${m.finishedProducts} | Throughput = ${m.throughputPerHour.toFixed(1)} p/hr | Avg Cycle Time = ${m.avgCycleTime.toFixed(2)} s | Avg Flow Time = ${m.avgFlowTime.toFixed(1)} s | Measured Line Efficiency = ${m.actualLineEfficiency.toFixed(2)}% | Bottleneck = ${m.bottleneckStation}.`
  );

  addHeading('9. Observation Table');
  const tableRows =
    comparisons.length > 0
      ? comparisons
      : [
          {
            mode: snapshot.config.mode,
            condition: 'Live Run',
            finishedProducts: m.finishedProducts,
            avgCycleTime: Number(m.avgCycleTime.toFixed(2)),
            avgUtilization: Number(m.avgUtilization.toFixed(1)),
            throughputPerHour: Number(m.throughputPerHour.toFixed(1)),
            totalIdleTime: Number(m.totalIdleTime.toFixed(1)),
            bottleneck: m.bottleneckStation,
          },
        ];

  doc.setFont('courier', 'bold');
  doc.setFontSize(8);
  doc.text('MODE     | CONDITION           | FIN | CYC(s) | UTIL% | THRU(p/h) | IDLE(s) | BNK', margin, y);
  y += 4;
  doc.setFont('courier', 'normal');
  for (const r of tableRows) {
    if (y > 278) {
      doc.addPage();
      y = 16;
    }
    const line = `${r.mode.padEnd(8)} | ${r.condition.slice(0, 19).padEnd(19)} | ${String(r.finishedProducts).padEnd(3)} | ${String(r.avgCycleTime).padEnd(6)} | ${String(r.avgUtilization).padEnd(5)} | ${String(r.throughputPerHour).padEnd(9)} | ${String(r.totalIdleTime).padEnd(7)} | ${r.bottleneck}`;
    doc.text(line, margin, y);
    y += 4;
  }
  y += 4;

  addHeading('10. Conclusion');
  addParagraph(
    'The simulation validates that moving from Conventional Fixed Allocation (Mode A, 55.56% theoretical efficiency, S2 bottleneck at 18s) to Balanced / Dynamic PLC Allocation (Modes B & C, 100% nominal balance) eliminates persistent Buffer 1 congestion, reduces idle time, and increases production throughput. Under variable processing times and station faults (Test 3), Dynamic PLC Allocation adapts task F assignments in real time without violating serial sequence or single-execution invariants.'
  );

  doc.save(`Experiment10_Lab_Report_${Date.now()}.pdf`);
}
