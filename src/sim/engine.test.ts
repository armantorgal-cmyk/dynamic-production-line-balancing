import { describe, expect, it } from 'vitest';
import {
  DT,
  getScenarioConfig,
  ProductionLineSimulator,
  runHeadlessExperiment,
} from './engine';

describe('Experiment 10: Deterministic Production Line & PLC Engine', () => {
  it('Mode A executes F only at S2 and every finished product visits S1->S2->S3->S4 with F executed once', () => {
    const { snapshot } = runHeadlessExperiment(
      getScenarioConfig('TEST_1', 'MODE_A'),
      300,
      'Normal'
    );

    const finished = snapshot.products.filter((p) => p.completedAt !== null);
    expect(finished.length).toBeGreaterThan(5);
    expect(snapshot.metrics.fAssignedS2Count).toBeGreaterThan(0);
    expect(snapshot.metrics.fAssignedS3Count).toBe(0);

    for (const p of finished) {
      expect(p.visitedStations).toEqual(['S1', 'S2', 'S3', 'S4']);
      expect(p.fCompleted).toBe(true);
      expect(p.fExecutionCount).toBe(1);
      expect(p.fExecutedAt).toBe('S2');
    }

    expect(snapshot.plc.counters.CTU_OUT).toBe(snapshot.metrics.finishedProducts);
    expect(snapshot.plc.counters.CTU_IN).toBe(snapshot.metrics.productsIntroduced);
  });

  it('Mode B executes F only at S3 and achieves balanced throughput under Test 1', () => {
    const resA = runHeadlessExperiment(getScenarioConfig('TEST_1', 'MODE_A'), 300, 'Normal');
    const resB = runHeadlessExperiment(getScenarioConfig('TEST_1', 'MODE_B'), 300, 'Normal');

    const finishedB = resB.snapshot.products.filter((p) => p.completedAt !== null);
    expect(finishedB.length).toBeGreaterThan(resA.row.finishedProducts);
    expect(resB.snapshot.metrics.fAssignedS2Count).toBe(0);
    expect(resB.snapshot.metrics.fAssignedS3Count).toBeGreaterThan(0);

    for (const p of finishedB) {
      expect(p.visitedStations).toEqual(['S1', 'S2', 'S3', 'S4']);
      expect(p.fCompleted).toBe(true);
      expect(p.fExecutionCount).toBe(1);
      expect(p.fExecutedAt).toBe('S3');
    }
  });

  it('Mode C never exceeds buffer capacity, never overlaps products, and executes F exactly once', () => {
    const sim = new ProductionLineSimulator(getScenarioConfig('TEST_2', 'MODE_C'));
    sim.start();

    for (let i = 0; i < 6000; i++) {
      sim.step(DT);
      const snap = sim.getSnapshot();
      // Buffer capacity invariant
      expect(snap.buffers.B1.productIds.length).toBeLessThanOrEqual(snap.config.bufferCapacity);
      expect(snap.buffers.B2.productIds.length).toBeLessThanOrEqual(snap.config.bufferCapacity);
      expect(snap.buffers.B3.productIds.length).toBeLessThanOrEqual(snap.config.bufferCapacity);

      // No duplicate product IDs across stations and buffers
      const activeIds: number[] = [];
      (['S1', 'S2', 'S3', 'S4'] as const).forEach((s) => {
        const pid = snap.stations[s].currentProductId;
        if (pid !== null) activeIds.push(pid);
      });
      (['B1', 'B2', 'B3'] as const).forEach((b) => {
        activeIds.push(...snap.buffers[b].productIds);
      });
      expect(new Set(activeIds).size).toBe(activeIds.length);
    }

    const finalSnap = sim.getSnapshot();
    const finished = finalSnap.products.filter((p) => p.completedAt !== null);
    expect(finished.length).toBeGreaterThan(10);
    for (const p of finished) {
      expect(p.visitedStations).toEqual(['S1', 'S2', 'S3', 'S4']);
      expect(p.fCompleted).toBe(true);
      expect(p.fExecutionCount).toBe(1);
    }
  });

  it('Emergency Stop suspends all processing and movement, and Reset clears all state', () => {
    const sim = new ProductionLineSimulator(getScenarioConfig('TEST_1', 'MODE_C'));
    sim.start();
    for (let i = 0; i < 400; i++) sim.step(DT); // 20s

    sim.emergencyStop();
    const snapBefore = sim.getSnapshot();
    expect(snapBefore.runState).toBe('ESTOP');
    expect(snapBefore.plc.inputs.I0_7).toBe(true);
    expect(snapBefore.plc.outputs.Q0_0).toBe(false);
    expect(snapBefore.plc.outputs.Q0_6).toBe(true);

    // Stepping during ESTOP must not advance simTime or product positions
    for (let i = 0; i < 100; i++) sim.step(DT);
    const snapAfter = sim.getSnapshot();
    expect(snapAfter.simTime).toBe(snapBefore.simTime);
    expect(snapAfter.products).toEqual(snapBefore.products);

    // Reset clears everything
    sim.reset();
    const resetSnap = sim.getSnapshot();
    expect(resetSnap.simTime).toBe(0);
    expect(resetSnap.runState).toBe('IDLE');
    expect(resetSnap.products.length).toBe(0);
    expect(resetSnap.metrics.finishedProducts).toBe(0);
    expect(resetSnap.plc.counters.CTU_IN).toBe(0);
    expect(resetSnap.plc.counters.CTU_OUT).toBe(0);
  });

  it('Deterministic clock: identical results regardless of speed batching', () => {
    const cfg = getScenarioConfig('TEST_3', 'MODE_C');
    const sim1 = new ProductionLineSimulator(cfg);
    const sim2 = new ProductionLineSimulator(cfg);

    sim1.start();
    sim2.start();

    // sim1 steps 1 tick at a time (like 1x), sim2 steps in batches of 10 ticks (like 10x)
    for (let i = 0; i < 2000; i++) {
      sim1.step(DT);
    }
    for (let b = 0; b < 200; b++) {
      for (let k = 0; k < 10; k++) {
        sim2.step(DT);
      }
    }

    const s1 = sim1.getSnapshot();
    const s2 = sim2.getSnapshot();
    expect(s1.simTime).toBeCloseTo(s2.simTime, 6);
    expect(s1.metrics.finishedProducts).toBe(s2.metrics.finishedProducts);
    expect(s1.metrics.fAssignedS2Count).toBe(s2.metrics.fAssignedS2Count);
    expect(s1.metrics.fAssignedS3Count).toBe(s2.metrics.fAssignedS3Count);
    expect(s1.metrics.throughputPerHour).toBeCloseTo(s2.metrics.throughputPerHour, 6);
  });
});
