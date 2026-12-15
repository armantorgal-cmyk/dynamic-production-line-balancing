import { createInitialPlcState, RisingEdgeDetector, updatePlcScan } from './plc';
import {
  BufferId,
  BufferState,
  ExperimentComparisonRow,
  OperatingMode,
  PerformanceMetrics,
  PlcEventLog,
  ProductRecord,
  SimConfig,
  SimRunState,
  SimulationSnapshot,
  StationId,
  StationState,
  TestScenarioId,
  TimeSeriesPoint,
} from './types';

export const DT = 0.05; // Fixed 50ms deterministic simulation step (20 Hz)

export const TRACK = {
  SOURCE_X: -10.5,
  S1_X: -6.8,
  B1_START: -5.4,
  B1_END: -3.4,
  S2_X: -2.0,
  B2_START: -0.6,
  B2_END: 1.4,
  S3_X: 2.8,
  B3_START: 4.2,
  B3_END: 6.2,
  S4_X: 7.6,
  OUTPUT_X: 10.6,
  CONVEYOR_SPEED: 3.2, // m/s
};

export function createDefaultConfig(mode: OperatingMode = 'MODE_C'): SimConfig {
  return {
    mode,
    controlMode: 'AUTO',
    arrivalInterval: 10,
    bufferCapacity: 3,
    simDuration: 300,
    seed: 42,
    stationTimes: {
      S1: 10,
      S2_base: 10,
      S3_base: 2,
      S4: 10,
      F_task: 8,
    },
    variableProcessing: false,
    autoFaults: false,
  };
}

export function getScenarioConfig(scenario: TestScenarioId, mode: OperatingMode): SimConfig {
  const base = createDefaultConfig(mode);
  if (scenario === 'TEST_1') {
    return {
      ...base,
      arrivalInterval: 10,
      bufferCapacity: 3,
      simDuration: 300,
      variableProcessing: false,
      autoFaults: false,
    };
  }
  if (scenario === 'TEST_2') {
    return {
      ...base,
      arrivalInterval: 6,
      bufferCapacity: 2,
      simDuration: 300,
      variableProcessing: false,
      autoFaults: false,
    };
  }
  // TEST_3: Variable workstation availability
  return {
    ...base,
    arrivalInterval: 8,
    bufferCapacity: 3,
    simDuration: 300,
    variableProcessing: true,
    autoFaults: true,
  };
}

// Deterministic Mulberry32 PRNG
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class ProductionLineSimulator {
  private simTime = 0;
  private runState: SimRunState = 'IDLE';
  private config: SimConfig;
  private stations!: Record<StationId, StationState>;
  private buffers!: Record<BufferId, BufferState>;
  private products: ProductRecord[] = [];
  private plc = createInitialPlcState();
  private logs: PlcEventLog[] = [];
  private history: TimeSeriesPoint[] = [];
  private edge = new RisingEdgeDetector();
  private rng: () => number;

  private nextProductId = 1;
  private nextLogId = 1;
  private arrivalTimer = 0;
  private historyTimer = 0;
  private nextAutoFaultTime = 45;
  private finishedPulseTimer = 0;
  private s1DonePulseTimer = 0;
  private pendingStartEdge = false;
  private pendingStopEdge = false;

  constructor(initialConfig?: Partial<SimConfig>) {
    this.config = { ...createDefaultConfig(), ...initialConfig };
    this.rng = createRng(this.config.seed);
    this.reset(this.config);
  }

  public reset(newConfig?: Partial<SimConfig>): void {
    if (newConfig) {
      this.config = {
        ...this.config,
        ...newConfig,
        stationTimes: {
          ...this.config.stationTimes,
          ...(newConfig.stationTimes ?? {}),
        },
      };
    }
    this.simTime = 0;
    this.runState = 'IDLE';
    this.rng = createRng(this.config.seed);
    this.nextProductId = 1;
    this.nextLogId = 1;
    this.arrivalTimer = 0; // First product arrives immediately on start
    this.historyTimer = 0;
    this.nextAutoFaultTime = 45;
    this.finishedPulseTimer = 0;
    this.s1DonePulseTimer = 0;
    this.pendingStartEdge = false;
    this.pendingStopEdge = false;
    this.products = [];
    this.logs = [];
    this.history = [];
    this.edge.reset();
    this.plc = createInitialPlcState();

    const mkStation = (id: StationId, name: string): StationState => ({
      id,
      name,
      status: 'STOPPED',
      faulted: false,
      faultRemaining: 0,
      currentProductId: null,
      processingRemaining: 0,
      processingTotal: 0,
      busyTime: 0,
      idleTime: 0,
      blockedTime: 0,
      waitingTime: 0,
      completedCount: 0,
      actuatorProgress: 0,
    });

    this.stations = {
      S1: mkStation('S1', 'Base Assembly'),
      S2: mkStation('S2', 'Component Fitting'),
      S3: mkStation('S3', 'Secondary & Inspection'),
      S4: mkStation('S4', 'Final Assembly & Packaging'),
    };

    this.buffers = {
      B1: { id: 'B1', name: 'Buffer 1 (S1→S2)', capacity: this.config.bufferCapacity, productIds: [] },
      B2: { id: 'B2', name: 'Buffer 2 (S2→S3)', capacity: this.config.bufferCapacity, productIds: [] },
      B3: { id: 'B3', name: 'Buffer 3 (S3→S4)', capacity: this.config.bufferCapacity, productIds: [] },
    };

    this.addLog('INFO', 'SYSTEM', `Simulation reset (${this.getModeLabel(this.config.mode)})`);
    this.syncPlc(false);
  }

  private getModeLabel(mode: OperatingMode): string {
    if (mode === 'MODE_A') return 'Mode A: Conventional Fixed';
    if (mode === 'MODE_B') return 'Mode B: Static Balanced';
    return 'Mode C: Dynamic PLC';
  }

  public updateConfig(partial: Partial<SimConfig>): void {
    const prevMode = this.config.mode;
    this.config = {
      ...this.config,
      ...partial,
      stationTimes: {
        ...this.config.stationTimes,
        ...(partial.stationTimes ?? {}),
      },
    };
    this.buffers.B1.capacity = this.config.bufferCapacity;
    this.buffers.B2.capacity = this.config.bufferCapacity;
    this.buffers.B3.capacity = this.config.bufferCapacity;
    if (partial.mode && partial.mode !== prevMode) {
      this.addLog('PLC', 'PLC', `Operating mode switched to ${this.getModeLabel(partial.mode)}`);
    }
  }

  public start(): void {
    if (this.runState === 'ESTOP') {
      this.addLog('WARN', 'PLC', 'Cannot start: Emergency Stop is active');
      return;
    }
    this.runState = 'RUNNING';
    this.pendingStartEdge = true;
    this.addLog('PLC', 'PLC', 'System STARTED (I0.5 rising edge)');
    this.updateStationStatuses();
    this.syncPlc(false);
  }

  public pause(): void {
    if (this.runState === 'RUNNING') {
      this.runState = 'PAUSED';
      this.addLog('INFO', 'SYSTEM', 'Simulation PAUSED');
      this.syncPlc(false);
    }
  }

  public resume(): void {
    if (this.runState === 'PAUSED') {
      this.runState = 'RUNNING';
      this.addLog('INFO', 'SYSTEM', 'Simulation RESUMED');
      this.syncPlc(false);
    }
  }

  public stop(): void {
    if (this.runState === 'ESTOP') return;
    this.runState = 'STOPPED';
    this.pendingStopEdge = true;
    this.updateStationStatuses();
    this.addLog('PLC', 'PLC', 'System STOPPED (I0.6 rising edge)');
    this.syncPlc(false);
  }

  public emergencyStop(): void {
    this.runState = 'ESTOP';
    this.updateStationStatuses();
    this.addLog('FAULT', 'E-STOP', 'EMERGENCY STOP ACTIVATED (I0.7) — All actuators & conveyors halted');
    this.syncPlc(false);
  }

  public clearEmergencyStop(): void {
    if (this.runState === 'ESTOP') {
      this.runState = 'STOPPED';
      this.updateStationStatuses();
      this.addLog('INFO', 'E-STOP', 'Emergency Stop cleared — System ready in STOPPED state');
      this.syncPlc(false);
    }
  }

  public triggerStationFault(id: StationId, duration = 0): void {
    const st = this.stations[id];
    if (!st.faulted) {
      st.faulted = true;
      st.faultRemaining = duration; // 0 = manual restore required
      st.status = 'FAULT';
      this.addLog('FAULT', id, `Workstation ${id} FAULT injected${duration > 0 ? ` (${duration.toFixed(1)}s)` : ' (manual restore)'}`);
      this.syncPlc(false);
    }
  }

  public restoreStation(id: StationId): void {
    const st = this.stations[id];
    if (st.faulted) {
      st.faulted = false;
      st.faultRemaining = 0;
      this.updateStationStatuses();
      this.addLog('INFO', id, `Workstation ${id} RESTORED to service`);
      this.syncPlc(false);
    }
  }

  public addManualProduct(): void {
    if (this.runState === 'ESTOP') return;
    this.spawnProduct();
    this.syncPlc(true);
  }

  private addLog(severity: PlcEventLog['severity'], source: string, message: string): void {
    this.logs.unshift({
      id: this.nextLogId++,
      simTime: Number(this.simTime.toFixed(2)),
      severity,
      source,
      message,
    });
    if (this.logs.length > 180) {
      this.logs.length = 180;
    }
  }

  private sampleProcessTime(nominal: number): number {
    if (!this.config.variableProcessing) return nominal;
    // Deterministic +/- 25% variation around nominal
    const factor = 0.75 + this.rng() * 0.5;
    return Math.max(1.0, Number((nominal * factor).toFixed(2)));
  }

  private spawnProduct(): void {
    const id = this.nextProductId++;
    const code = `P-${String(id).padStart(4, '0')}`;
    const p: ProductRecord = {
      id,
      code,
      createdAt: this.simTime,
      completedAt: null,
      location: 'INBOUND_S1',
      x: TRACK.SOURCE_X,
      visitedStations: [],
      fAssignedTo: null,
      fLocked: false,
      fExecutedAt: null,
      fCompleted: false,
      fExecutionCount: 0,
      baseCompleted: { S1: false, S2: false, S3: false, S4: false },
      currentStationRemaining: 0,
      currentStationTotal: 0,
    };
    this.products.push(p);
    this.plc.counters.CTU_IN += 1;
    this.addLog('PLC', 'I0.0', `Product ${code} detected at input station`);
  }

  /**
   * Core Dynamic PLC Allocation Algorithm (MODE C) and Static Modes (A & B).
   * Evaluates S2 and S3 workload, queue, remaining time, and fault availability.
   */
  private evaluateFlexibleAssignment(product: ProductRecord): 'S2' | 'S3' | null {
    if (product.fLocked && product.fAssignedTo) {
      return product.fAssignedTo;
    }

    const mode = this.config.mode;
    if (mode === 'MODE_A') return 'S2';
    if (mode === 'MODE_B') return 'S3';

    // MODE C: Dynamic PLC Allocation
    const s2 = this.stations.S2;
    const s3 = this.stations.S3;

    // If both S2 and S3 are faulted, wait in upstream buffer (no feasible assignment)
    if (s2.faulted && s3.faulted) {
      return null;
    }

    // If S2 is faulted and S3 is healthy, prefer S3 (avoid adding F to faulted S2)
    if (s2.faulted && !s3.faulted) {
      return 'S3';
    }
    // If S3 is faulted and S2 is healthy, prefer S2 (avoid adding F to faulted S3)
    if (s3.faulted && !s2.faulted) {
      return 'S2';
    }

    // Both S2 and S3 are available/healthy: estimate projected workload & completion time
    const s2Base = this.config.stationTimes.S2_base;
    const s3Base = this.config.stationTimes.S3_base;
    const fTime = this.config.stationTimes.F_task;

    // Remaining time at S2 + queued items in B1 ahead of this product
    let estS2Wait = s2.currentProductId !== null ? s2.processingRemaining : 0;
    for (const pid of this.buffers.B1.productIds) {
      if (pid === product.id) break;
      const queued = this.products.find((p) => p.id === pid);
      if (queued) {
        estS2Wait += s2Base + (queued.fAssignedTo === 'S2' ? fTime : 0);
      }
    }

    // Remaining time at S3 + queued items in B2 + items in S2/B1 ahead that have F->S3
    let estS3Wait = s3.currentProductId !== null ? s3.processingRemaining : 0;
    for (const pid of this.buffers.B2.productIds) {
      const queued = this.products.find((p) => p.id === pid);
      if (queued) {
        estS3Wait += s3Base + (queued.fAssignedTo === 'S3' && !queued.fCompleted ? fTime : 0);
      }
    }
    if (s2.currentProductId !== null) {
      const pInS2 = this.products.find((p) => p.id === s2.currentProductId);
      if (pInS2) {
        estS3Wait += s3Base + (pInS2.fAssignedTo === 'S3' ? fTime : 0);
      }
    }
    for (const pid of this.buffers.B1.productIds) {
      if (pid === product.id) break;
      const queued = this.products.find((p) => p.id === pid);
      if (queued) {
        estS3Wait += s3Base + (queued.fAssignedTo === 'S3' ? fTime : 0);
      }
    }

    // Projected completion time through S2+S3 for each option:
    const finishIfS2 = Math.max(estS2Wait + s2Base + fTime, estS3Wait) + s3Base;
    const finishIfS3 = Math.max(estS2Wait + s2Base, estS3Wait) + s3Base + fTime;

    return finishIfS2 < finishIfS3 ? 'S2' : 'S3';
  }

  public step(dt: number = DT): void {
    if (this.runState !== 'RUNNING') {
      return;
    }

    if (this.config.simDuration > 0 && this.simTime >= this.config.simDuration) {
      this.runState = 'COMPLETED';
      this.updateStationStatuses();
      this.addLog('INFO', 'SYSTEM', `Simulation completed at ${this.simTime.toFixed(1)}s`);
      this.syncPlc(false);
      return;
    }

    this.simTime += dt;
    if (this.finishedPulseTimer > 0) this.finishedPulseTimer = Math.max(0, this.finishedPulseTimer - dt);
    if (this.s1DonePulseTimer > 0) this.s1DonePulseTimer = Math.max(0, this.s1DonePulseTimer - dt);

    // Optional Test 3: automatic temporary workstation faults
    if (this.config.autoFaults && this.simTime >= this.nextAutoFaultTime) {
      const target: StationId = this.rng() < 0.5 ? 'S2' : 'S3';
      const dur = 12 + this.rng() * 10; // 12-22s temporary fault
      if (!this.stations[target].faulted) {
        this.triggerStationFault(target, Number(dur.toFixed(1)));
      }
      this.nextAutoFaultTime = this.simTime + 55 + this.rng() * 35;
    }

    // Recover timed faults
    for (const id of ['S1', 'S2', 'S3', 'S4'] as StationId[]) {
      const st = this.stations[id];
      if (st.faulted && st.faultRemaining > 0) {
        st.faultRemaining -= dt;
        if (st.faultRemaining <= 0) {
          this.restoreStation(id);
        }
      }
    }

    // 1. Product arrivals (Auto mode)
    let arrivalSensor = false;
    if (this.config.controlMode === 'AUTO') {
      this.arrivalTimer -= dt;
      if (this.arrivalTimer <= 0) {
        this.spawnProduct();
        arrivalSensor = true;
        this.arrivalTimer = this.config.arrivalInterval;
      }
    }

    // 2. Advance active processing at each station
    this.processStation('S1', dt);
    this.processStation('S2', dt);
    this.processStation('S3', dt);
    this.processStation('S4', dt);

    // 3. Transfer completed products downstream (reverse order S4 -> S3 -> S2 -> S1 -> Inbound)
    this.tryReleaseS4();
    this.tryTransferBufferToStation('B3', 'S4');
    this.tryReleaseStationToBuffer('S3', 'B3');
    this.tryTransferBufferToStation('B2', 'S3');
    this.tryReleaseStationToBuffer('S2', 'B2');

    // Dynamic PLC task assignment & reassignment for uncommitted products in B1
    for (const pid of this.buffers.B1.productIds) {
      const p = this.products.find((prod) => prod.id === pid);
      if (p && !p.fLocked) {
        const nextAssign = this.evaluateFlexibleAssignment(p);
        if (nextAssign !== p.fAssignedTo) {
          p.fAssignedTo = nextAssign;
          if (nextAssign) {
            this.addLog('PLC', 'ALLOC', `${p.code} F-task assigned to ${nextAssign}`);
          }
        }
      }
    }

    this.tryTransferBufferToStation('B1', 'S2');
    this.tryReleaseStationToBuffer('S1', 'B1');
    this.tryFeedInboundToS1();

    // 4. Update 3D positions along conveyor smoothly without collisions
    this.updateProductPositions(dt);

    // 5. Update station statuses & accumulate metrics
    this.updateStationStatuses();
    for (const id of ['S1', 'S2', 'S3', 'S4'] as StationId[]) {
      const st = this.stations[id];
      if (st.status === 'PROCESSING') st.busyTime += dt;
      else if (st.status === 'WAITING') {
        st.waitingTime += dt;
        if (st.currentProductId !== null && st.processingRemaining <= 0) {
          st.blockedTime += dt;
        }
      } else if (st.status === 'AVAILABLE') {
        st.idleTime += dt;
      }
    }

    // 6. Record time-series history every 2.0s
    this.historyTimer += dt;
    if (this.historyTimer >= 2.0) {
      this.historyTimer -= 2.0;
      const m = this.computeMetrics();
      this.history.push({
        time: Number(this.simTime.toFixed(1)),
        throughputPerHour: Number(m.throughputPerHour.toFixed(1)),
        finishedCount: m.finishedProducts,
        wip: m.wip,
        qB1: this.buffers.B1.productIds.length,
        qB2: this.buffers.B2.productIds.length,
        qB3: this.buffers.B3.productIds.length,
        uS1: Number(m.stationUtilization.S1.toFixed(1)),
        uS2: Number(m.stationUtilization.S2.toFixed(1)),
        uS3: Number(m.stationUtilization.S3.toFixed(1)),
        uS4: Number(m.stationUtilization.S4.toFixed(1)),
      });
      if (this.history.length > 300) {
        this.history.shift();
      }
    }

    // 7. PLC Scan
    this.syncPlc(arrivalSensor);
  }

  private processStation(id: StationId, dt: number): void {
    const st = this.stations[id];
    if (st.faulted || st.currentProductId === null) {
      st.actuatorProgress = Math.max(0, st.actuatorProgress - dt * 2.5);
      return;
    }

    const prod = this.products.find((p) => p.id === st.currentProductId);
    if (!prod) return;

    // Wait until product physically reaches the station fixture
    const targetX = this.getStationX(id);
    if (Math.abs(prod.x - targetX) > 0.08) {
      return;
    }

    if (st.processingRemaining > 0) {
      st.processingRemaining = Math.max(0, st.processingRemaining - dt);
      prod.currentStationRemaining = st.processingRemaining;
      const elapsedRatio =
        st.processingTotal > 0 ? 1 - st.processingRemaining / st.processingTotal : 1;
      // Smooth actuator down-and-up cycle
      st.actuatorProgress = Math.sin(elapsedRatio * Math.PI);

      if (st.processingRemaining <= 0) {
        st.completedCount += 1;
        prod.baseCompleted[id] = true;
        if (id === 'S1') {
          this.s1DonePulseTimer = 0.3;
          // Evaluate initial F assignment upon S1 completion
          const assigned = this.evaluateFlexibleAssignment(prod);
          prod.fAssignedTo = assigned;
          if (assigned) {
            this.addLog('PLC', 'ALLOC', `${prod.code} S1 complete → F allocated to ${assigned}`);
          } else {
            this.addLog('WARN', 'ALLOC', `${prod.code} S1 complete → Waiting in B1 (S2 & S3 unavailable)`);
          }
        }
        if (id === 'S2' && prod.fAssignedTo === 'S2' && !prod.fCompleted) {
          prod.fExecutedAt = 'S2';
          prod.fCompleted = true;
          prod.fExecutionCount += 1;
          this.plc.counters.CTU_F_S2 += 1;
        }
        if (id === 'S3' && prod.fAssignedTo === 'S3' && !prod.fCompleted) {
          prod.fExecutedAt = 'S3';
          prod.fCompleted = true;
          prod.fExecutionCount += 1;
          this.plc.counters.CTU_F_S3 += 1;
        }
      }
    } else {
      st.actuatorProgress = Math.max(0, st.actuatorProgress - dt * 2.5);
    }
  }

  private tryReleaseS4(): void {
    const s4 = this.stations.S4;
    if (s4.faulted || s4.currentProductId === null || s4.processingRemaining > 0) return;

    const prod = this.products.find((p) => p.id === s4.currentProductId);
    if (!prod) return;

    prod.location = 'OUTBOUND';
    prod.completedAt = this.simTime;
    s4.currentProductId = null;
    this.plc.counters.CTU_OUT += 1;
    this.finishedPulseTimer = 0.5;
    this.addLog('INFO', 'S4', `${prod.code} completed & released (F executed at ${prod.fExecutedAt})`);
  }

  private tryReleaseStationToBuffer(sId: StationId, bId: BufferId): void {
    const st = this.stations[sId];
    const buf = this.buffers[bId];
    if (st.faulted || st.currentProductId === null || st.processingRemaining > 0) return;
    if (buf.productIds.length >= buf.capacity) return;

    const prod = this.products.find((p) => p.id === st.currentProductId);
    if (!prod) return;

    buf.productIds.push(prod.id);
    prod.location = bId === 'B1' ? 'IN_B1' : bId === 'B2' ? 'IN_B2' : 'IN_B3';
    st.currentProductId = null;
  }

  private tryTransferBufferToStation(bId: BufferId, sId: StationId): void {
    const buf = this.buffers[bId];
    const st = this.stations[sId];
    if (st.faulted || st.currentProductId !== null || buf.productIds.length === 0) return;

    const headId = buf.productIds[0];
    const prod = this.products.find((p) => p.id === headId);
    if (!prod) {
      buf.productIds.shift();
      return;
    }

    // For S2 in dynamic mode, ensure F has been assigned (not null) before entering S2
    if (sId === 'S2') {
      if (prod.fAssignedTo === null) {
        const assignment = this.evaluateFlexibleAssignment(prod);
        if (assignment === null) return; // Wait in B1
        prod.fAssignedTo = assignment;
      }
      prod.fLocked = true; // Commit assignment upon entering S2
    }

    // Step 10: Verify F completed exactly once before entering S4
    if (sId === 'S4') {
      if (!prod.fCompleted || prod.fExecutionCount !== 1) {
        this.addLog('FAULT', 'INTERLOCK', `${prod.code} blocked at S4: F execution invariant failed`);
        return;
      }
    }

    buf.productIds.shift();
    this.assignProductToStation(prod, sId);
  }

  private tryFeedInboundToS1(): void {
    const s1 = this.stations.S1;
    if (s1.faulted || s1.currentProductId !== null) return;

    const nextInbound = this.products.find((p) => p.location === 'INBOUND_S1');
    if (!nextInbound) return;

    this.assignProductToStation(nextInbound, 'S1');
  }

  private assignProductToStation(prod: ProductRecord, sId: StationId): void {
    const st = this.stations[sId];
    st.currentProductId = prod.id;
    prod.location =
      sId === 'S1' ? 'AT_S1' : sId === 'S2' ? 'AT_S2' : sId === 'S3' ? 'AT_S3' : 'AT_S4';
    prod.visitedStations.push(sId);

    let duration = 0;
    if (sId === 'S1') duration = this.sampleProcessTime(this.config.stationTimes.S1);
    else if (sId === 'S2') {
      const base = this.sampleProcessTime(this.config.stationTimes.S2_base);
      const f = prod.fAssignedTo === 'S2' ? this.sampleProcessTime(this.config.stationTimes.F_task) : 0;
      duration = base + f;
    } else if (sId === 'S3') {
      const base = this.sampleProcessTime(this.config.stationTimes.S3_base);
      const f =
        prod.fAssignedTo === 'S3' && !prod.fCompleted
          ? this.sampleProcessTime(this.config.stationTimes.F_task)
          : 0;
      duration = base + f;
    } else {
      duration = this.sampleProcessTime(this.config.stationTimes.S4);
    }

    st.processingTotal = duration;
    st.processingRemaining = duration;
    prod.currentStationTotal = duration;
    prod.currentStationRemaining = duration;
  }

  private getStationX(id: StationId): number {
    if (id === 'S1') return TRACK.S1_X;
    if (id === 'S2') return TRACK.S2_X;
    if (id === 'S3') return TRACK.S3_X;
    return TRACK.S4_X;
  }

  private updateProductPositions(dt: number): void {
    const speed = TRACK.CONVEYOR_SPEED * dt;

    // Inbound staging queue before S1
    const inbound = this.products.filter((p) => p.location === 'INBOUND_S1');
    inbound.forEach((p, idx) => {
      const targetX = TRACK.S1_X - 1.2 - idx * 0.75;
      p.x = Math.min(targetX, p.x + speed);
    });

    // At stations
    for (const id of ['S1', 'S2', 'S3', 'S4'] as StationId[]) {
      const pid = this.stations[id].currentProductId;
      if (pid !== null) {
        const p = this.products.find((prod) => prod.id === pid);
        if (p) {
          const targetX = this.getStationX(id);
          if (p.x < targetX) p.x = Math.min(targetX, p.x + speed);
        }
      }
    }

    // Buffers (index 0 is front/downstream end)
    const positionBuffer = (bId: BufferId, startX: number, endX: number) => {
      const ids = this.buffers[bId].productIds;
      const cap = Math.max(1, this.buffers[bId].capacity);
      const spacing = (endX - startX) / cap;
      ids.forEach((pid, idx) => {
        const p = this.products.find((prod) => prod.id === pid);
        if (p) {
          const targetX = endX - idx * spacing;
          if (p.x < targetX) p.x = Math.min(targetX, p.x + speed);
        }
      });
    };

    positionBuffer('B1', TRACK.B1_START, TRACK.B1_END);
    positionBuffer('B2', TRACK.B2_START, TRACK.B2_END);
    positionBuffer('B3', TRACK.B3_START, TRACK.B3_END);

    // Outbound to finished collection area
    for (const p of this.products) {
      if (p.location === 'OUTBOUND') {
        p.x = Math.min(TRACK.OUTPUT_X, p.x + speed);
        if (p.x >= TRACK.OUTPUT_X - 0.05) {
          p.location = 'FINISHED';
        }
      }
    }
  }

  private updateStationStatuses(): void {
    const running = this.runState === 'RUNNING';
    for (const id of ['S1', 'S2', 'S3', 'S4'] as StationId[]) {
      const st = this.stations[id];
      if (st.faulted) {
        st.status = 'FAULT';
      } else if (!running) {
        st.status = 'STOPPED';
      } else if (st.currentProductId !== null) {
        if (st.processingRemaining > 0) {
          st.status = 'PROCESSING';
        } else {
          st.status = 'WAITING'; // Blocked waiting for downstream buffer
        }
      } else if (id === 'S2' && this.buffers.B1.productIds.length > 0) {
        st.status = 'WAITING';
      } else {
        st.status = 'AVAILABLE';
      }
    }
  }

  private syncPlc(arrivalSensor: boolean): void {
    const startEdge = this.pendingStartEdge;
    const stopEdge = this.pendingStopEdge;
    this.pendingStartEdge = false;
    this.pendingStopEdge = false;

    updatePlcScan(
      this.plc,
      this.runState,
      this.stations,
      this.products,
      arrivalSensor,
      this.s1DonePulseTimer > 0,
      this.finishedPulseTimer > 0,
      startEdge,
      stopEdge
    );
  }

  public computeMetrics(): PerformanceMetrics {
    const elapsed = this.simTime;
    const finished = this.products.filter((p) => p.completedAt !== null);
    const finishedCount = finished.length;
    const introducedCount = this.products.length;
    const wip = introducedCount - finishedCount;

    const throughputPerSec = elapsed > 0 ? finishedCount / elapsed : 0;
    const throughputPerHour = throughputPerSec * 3600;

    const avgFlowTime =
      finishedCount > 0
        ? finished.reduce((acc, p) => acc + ((p.completedAt ?? 0) - p.createdAt), 0) / finishedCount
        : 0;

    const avgCycleTime = finishedCount > 0 ? elapsed / finishedCount : 0;

    const stationUtilization: Record<StationId, number> = {
      S1: elapsed > 0 ? (this.stations.S1.busyTime / elapsed) * 100 : 0,
      S2: elapsed > 0 ? (this.stations.S2.busyTime / elapsed) * 100 : 0,
      S3: elapsed > 0 ? (this.stations.S3.busyTime / elapsed) * 100 : 0,
      S4: elapsed > 0 ? (this.stations.S4.busyTime / elapsed) * 100 : 0,
    };

    const avgUtilization =
      (stationUtilization.S1 +
        stationUtilization.S2 +
        stationUtilization.S3 +
        stationUtilization.S4) /
      4;

    // Bottleneck station (highest utilization / busy time)
    const ids: StationId[] = ['S1', 'S2', 'S3', 'S4'];
    let maxBusy = -1;
    let bottleneck: StationId | 'BALANCED' = 'BALANCED';
    for (const id of ids) {
      if (this.stations[id].busyTime > maxBusy) {
        maxBusy = this.stations[id].busyTime;
        bottleneck = id;
      }
    }
    if (elapsed === 0) bottleneck = 'BALANCED';

    // Theoretical Reference Calculations
    const t = this.config.stationTimes;
    const theoTimes: Record<StationId, number> =
      this.config.mode === 'MODE_A'
        ? { S1: t.S1, S2: t.S2_base + t.F_task, S3: t.S3_base, S4: t.S4 }
        : { S1: t.S1, S2: t.S2_base, S3: t.S3_base + t.F_task, S4: t.S4 };

    const totalWorkContent = theoTimes.S1 + theoTimes.S2 + theoTimes.S3 + theoTimes.S4;
    const theoBottleneck = Math.max(theoTimes.S1, theoTimes.S2, theoTimes.S3, theoTimes.S4);
    const theoEfficiency =
      theoBottleneck > 0 ? (totalWorkContent / (4 * theoBottleneck)) * 100 : 0;
    const theoBalanceDelay = 100 - theoEfficiency;
    const theoThroughputPerHour = theoBottleneck > 0 ? 3600 / theoBottleneck : 0;

    // Actual measured line efficiency from observed station busy times
    const totalBusy =
      this.stations.S1.busyTime +
      this.stations.S2.busyTime +
      this.stations.S3.busyTime +
      this.stations.S4.busyTime;
    const actualLineEfficiency =
      maxBusy > 0 ? (totalBusy / (4 * maxBusy)) * 100 : 0;

    return {
      elapsedTime: elapsed,
      productsIntroduced: introducedCount,
      finishedProducts: finishedCount,
      wip,
      throughputPerSec,
      throughputPerHour,
      avgFlowTime,
      avgCycleTime,
      bottleneckStation: bottleneck,
      fAssignedS2Count: this.plc.counters.CTU_F_S2,
      fAssignedS3Count: this.plc.counters.CTU_F_S3,
      stationUtilization,
      stationIdleTime: {
        S1: this.stations.S1.idleTime,
        S2: this.stations.S2.idleTime,
        S3: this.stations.S3.idleTime,
        S4: this.stations.S4.idleTime,
      },
      stationBlockedTime: {
        S1: this.stations.S1.blockedTime,
        S2: this.stations.S2.blockedTime,
        S3: this.stations.S3.blockedTime,
        S4: this.stations.S4.blockedTime,
      },
      stationWaitingTime: {
        S1: this.stations.S1.waitingTime,
        S2: this.stations.S2.waitingTime,
        S3: this.stations.S3.waitingTime,
        S4: this.stations.S4.waitingTime,
      },
      queueLengths: {
        B1: this.buffers.B1.productIds.length,
        B2: this.buffers.B2.productIds.length,
        B3: this.buffers.B3.productIds.length,
      },
      avgUtilization,
      totalIdleTime:
        this.stations.S1.idleTime +
        this.stations.S2.idleTime +
        this.stations.S3.idleTime +
        this.stations.S4.idleTime,
      theoreticalStationTimes: theoTimes,
      theoreticalBottleneckTime: theoBottleneck,
      theoreticalEfficiency: theoEfficiency,
      theoreticalBalanceDelay: theoBalanceDelay,
      theoreticalThroughputPerHour: theoThroughputPerHour,
      actualLineEfficiency,
    };
  }

  public getSnapshot(): SimulationSnapshot {
    return {
      simTime: this.simTime,
      runState: this.runState,
      config: structuredClone(this.config),
      stations: structuredClone(this.stations),
      buffers: structuredClone(this.buffers),
      products: structuredClone(this.products),
      plc: structuredClone(this.plc),
      metrics: this.computeMetrics(),
      logs: [...this.logs],
      history: [...this.history],
    };
  }
}

export function runHeadlessExperiment(
  config: SimConfig,
  durationSec: number,
  conditionLabel: string
): { row: ExperimentComparisonRow; snapshot: SimulationSnapshot } {
  const sim = new ProductionLineSimulator({ ...config, simDuration: durationSec });
  sim.start();
  const totalSteps = Math.ceil(durationSec / DT);
  for (let i = 0; i < totalSteps; i++) {
    sim.step(DT);
  }
  const snap = sim.getSnapshot();
  const m = snap.metrics;
  return {
    snapshot: snap,
    row: {
      id: `${config.mode}-${conditionLabel}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      mode: config.mode,
      condition: conditionLabel,
      simDuration: durationSec,
      finishedProducts: m.finishedProducts,
      avgCycleTime: Number(m.avgCycleTime.toFixed(2)),
      avgUtilization: Number(m.avgUtilization.toFixed(1)),
      throughputPerHour: Number(m.throughputPerHour.toFixed(1)),
      totalIdleTime: Number(m.totalIdleTime.toFixed(1)),
      bottleneck: m.bottleneckStation,
      fS2Count: m.fAssignedS2Count,
      fS3Count: m.fAssignedS3Count,
    },
  };
}
