import { PlcState, ProductRecord, SimRunState, StationId, StationState, TonTimer } from './types';

export function createInitialPlcState(): PlcState {
  const mkTimer = (id: string, pt: number): TonTimer => ({
    id,
    in: false,
    pt,
    et: 0,
    q: false,
  });

  return {
    inputs: {
      I0_0: false,
      I0_1: false,
      I0_2: false,
      I0_3: false,
      I0_4: false,
      I0_5: false,
      I0_6: false,
      I0_7: false,
    },
    outputs: {
      Q0_0: false,
      Q0_1: false,
      Q0_2: false,
      Q0_3: false,
      Q0_4: false,
      Q0_5: false,
      Q0_6: false,
    },
    tags: {
      S1_BUSY: false,
      S2_BUSY: false,
      S3_BUSY: false,
      S4_BUSY: false,
      F_ASSIGNED_S2: false,
      F_ASSIGNED_S3: false,
      F_COMPLETED: false,
      SYSTEM_RUNNING: false,
      SYSTEM_FAULT: false,
    },
    timers: {
      TON_S1: mkTimer('TON_S1', 10),
      TON_S2: mkTimer('TON_S2', 10),
      TON_S3: mkTimer('TON_S3', 2),
      TON_S4: mkTimer('TON_S4', 10),
    },
    counters: {
      CTU_IN: 0,
      CTU_OUT: 0,
      CTU_F_S2: 0,
      CTU_F_S3: 0,
    },
    scanCount: 0,
  };
}

export class RisingEdgeDetector {
  private prev = new Map<string, boolean>();

  detect(key: string, signal: boolean): boolean {
    const old = this.prev.get(key) ?? false;
    this.prev.set(key, signal);
    return signal && !old;
  }

  reset() {
    this.prev.clear();
  }
}

export function updatePlcScan(
  plc: PlcState,
  runState: SimRunState,
  stations: Record<StationId, StationState>,
  products: ProductRecord[],
  arrivalSensorActive: boolean,
  s1DonePulse: boolean,
  finishedPulse: boolean,
  startEdge: boolean,
  stopEdge: boolean
): void {
  plc.scanCount += 1;

  const estopActive = runState === 'ESTOP';
  const running = runState === 'RUNNING';
  const anyFault =
    stations.S1.faulted ||
    stations.S2.faulted ||
    stations.S3.faulted ||
    stations.S4.faulted;

  // Digital Inputs
  plc.inputs.I0_0 = arrivalSensorActive;
  plc.inputs.I0_1 = s1DonePulse;
  plc.inputs.I0_2 = stations.S2.currentProductId !== null;
  plc.inputs.I0_3 = stations.S3.currentProductId !== null;
  plc.inputs.I0_4 = stations.S4.currentProductId !== null;
  plc.inputs.I0_5 = startEdge;
  plc.inputs.I0_6 = stopEdge;
  plc.inputs.I0_7 = estopActive;

  // Internal Tags
  plc.tags.SYSTEM_RUNNING = running && !estopActive;
  plc.tags.SYSTEM_FAULT = anyFault || estopActive;
  plc.tags.S1_BUSY = stations.S1.status === 'PROCESSING';
  plc.tags.S2_BUSY = stations.S2.status === 'PROCESSING';
  plc.tags.S3_BUSY = stations.S3.status === 'PROCESSING';
  plc.tags.S4_BUSY = stations.S4.status === 'PROCESSING';

  // Active F tags reflect products currently in S2 or S3 (or most recently assigned)
  const pS2 = stations.S2.currentProductId
    ? products.find((p) => p.id === stations.S2.currentProductId)
    : undefined;
  const pS3 = stations.S3.currentProductId
    ? products.find((p) => p.id === stations.S3.currentProductId)
    : undefined;

  plc.tags.F_ASSIGNED_S2 = pS2 ? pS2.fAssignedTo === 'S2' : false;
  plc.tags.F_ASSIGNED_S3 = pS3 ? pS3.fAssignedTo === 'S3' : false;
  plc.tags.F_COMPLETED =
    (pS2?.fCompleted ?? false) || (pS3?.fCompleted ?? false);

  // Digital Outputs (E-Stop interlocks all motion and actuators)
  if (estopActive || !running) {
    plc.outputs.Q0_0 = false;
    plc.outputs.Q0_1 = false;
    plc.outputs.Q0_2 = false;
    plc.outputs.Q0_3 = false;
    plc.outputs.Q0_4 = false;
  } else {
    plc.outputs.Q0_0 = true; // Conveyor motor energized
    plc.outputs.Q0_1 = plc.tags.S1_BUSY && !stations.S1.faulted;
    plc.outputs.Q0_2 = plc.tags.S2_BUSY && !stations.S2.faulted;
    plc.outputs.Q0_3 = plc.tags.S3_BUSY && !stations.S3.faulted;
    plc.outputs.Q0_4 = plc.tags.S4_BUSY && !stations.S4.faulted;
  }

  plc.outputs.Q0_5 = finishedPulse;
  plc.outputs.Q0_6 = anyFault || estopActive;

  // TON Timers reflect active station processing
  const syncTon = (ton: TonTimer, st: StationState) => {
    ton.in = plc.tags.SYSTEM_RUNNING && st.status === 'PROCESSING';
    ton.pt = st.processingTotal > 0 ? st.processingTotal : ton.pt;
    ton.et =
      st.processingTotal > 0
        ? Math.max(0, st.processingTotal - st.processingRemaining)
        : 0;
    ton.q = st.currentProductId !== null && st.processingRemaining <= 0 && !st.faulted;
  };

  syncTon(plc.timers.TON_S1, stations.S1);
  syncTon(plc.timers.TON_S2, stations.S2);
  syncTon(plc.timers.TON_S3, stations.S3);
  syncTon(plc.timers.TON_S4, stations.S4);
}
