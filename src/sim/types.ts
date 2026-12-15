export type OperatingMode = 'MODE_A' | 'MODE_B' | 'MODE_C';

export type StationId = 'S1' | 'S2' | 'S3' | 'S4';

export type BufferId = 'B1' | 'B2' | 'B3';

export type StationStatus = 'AVAILABLE' | 'PROCESSING' | 'WAITING' | 'FAULT' | 'STOPPED';

export type ControlMode = 'AUTO' | 'MANUAL';

export type SimRunState = 'IDLE' | 'RUNNING' | 'PAUSED' | 'STOPPED' | 'ESTOP' | 'COMPLETED';

export type TestScenarioId = 'TEST_1' | 'TEST_2' | 'TEST_3';

export type ProductLocation =
  | 'INBOUND_S1'
  | 'AT_S1'
  | 'IN_B1'
  | 'AT_S2'
  | 'IN_B2'
  | 'AT_S3'
  | 'IN_B3'
  | 'AT_S4'
  | 'OUTBOUND'
  | 'FINISHED';

export interface ProductRecord {
  id: number;
  code: string;
  createdAt: number;
  completedAt: number | null;
  location: ProductLocation;
  x: number;
  visitedStations: StationId[];
  fAssignedTo: 'S2' | 'S3' | null;
  fLocked: boolean;
  fExecutedAt: 'S2' | 'S3' | null;
  fCompleted: boolean;
  fExecutionCount: number;
  baseCompleted: Record<StationId, boolean>;
  currentStationRemaining: number;
  currentStationTotal: number;
}

export interface StationState {
  id: StationId;
  name: string;
  status: StationStatus;
  faulted: boolean;
  faultRemaining: number;
  currentProductId: number | null;
  processingRemaining: number;
  processingTotal: number;
  busyTime: number;
  idleTime: number;
  blockedTime: number;
  waitingTime: number;
  completedCount: number;
  actuatorProgress: number; // 0 to 1 for 3D mechanical animation
}

export interface BufferState {
  id: BufferId;
  name: string;
  capacity: number;
  productIds: number[];
}

export interface TonTimer {
  id: string;
  in: boolean;
  pt: number; // Preset Time (s)
  et: number; // Elapsed Time (s)
  q: boolean; // Done bit
}

export interface PlcState {
  inputs: {
    I0_0: boolean; // Product arrival sensor
    I0_1: boolean; // S1 completion sensor
    I0_2: boolean; // S2 product detection
    I0_3: boolean; // S3 product detection
    I0_4: boolean; // S4 product detection
    I0_5: boolean; // Start button
    I0_6: boolean; // Stop button
    I0_7: boolean; // Emergency stop (true = E-stop active)
  };
  outputs: {
    Q0_0: boolean; // Conveyor motor
    Q0_1: boolean; // S1 actuator
    Q0_2: boolean; // S2 actuator
    Q0_3: boolean; // S3 actuator
    Q0_4: boolean; // S4 actuator
    Q0_5: boolean; // Finished product indication
    Q0_6: boolean; // Fault indication
  };
  tags: {
    S1_BUSY: boolean;
    S2_BUSY: boolean;
    S3_BUSY: boolean;
    S4_BUSY: boolean;
    F_ASSIGNED_S2: boolean;
    F_ASSIGNED_S3: boolean;
    F_COMPLETED: boolean;
    SYSTEM_RUNNING: boolean;
    SYSTEM_FAULT: boolean;
  };
  timers: {
    TON_S1: TonTimer;
    TON_S2: TonTimer;
    TON_S3: TonTimer;
    TON_S4: TonTimer;
  };
  counters: {
    CTU_IN: number;
    CTU_OUT: number;
    CTU_F_S2: number;
    CTU_F_S3: number;
  };
  scanCount: number;
}

export interface PlcEventLog {
  id: number;
  simTime: number;
  severity: 'INFO' | 'WARN' | 'FAULT' | 'PLC';
  source: string;
  message: string;
}

export interface TimeSeriesPoint {
  time: number;
  throughputPerHour: number;
  finishedCount: number;
  wip: number;
  qB1: number;
  qB2: number;
  qB3: number;
  uS1: number;
  uS2: number;
  uS3: number;
  uS4: number;
}

export interface SimConfig {
  mode: OperatingMode;
  controlMode: ControlMode;
  arrivalInterval: number; // seconds
  bufferCapacity: number; // per buffer
  simDuration: number; // seconds (0 = unlimited)
  seed: number;
  stationTimes: {
    S1: number;
    S2_base: number;
    S3_base: number;
    S4: number;
    F_task: number;
  };
  variableProcessing: boolean; // Test 3 variability
  autoFaults: boolean; // Test 3 temporary faults
}

export interface PerformanceMetrics {
  elapsedTime: number;
  productsIntroduced: number;
  finishedProducts: number;
  wip: number;
  throughputPerSec: number;
  throughputPerHour: number;
  avgFlowTime: number;
  avgCycleTime: number;
  bottleneckStation: StationId | 'BALANCED';
  fAssignedS2Count: number;
  fAssignedS3Count: number;
  stationUtilization: Record<StationId, number>;
  stationIdleTime: Record<StationId, number>;
  stationBlockedTime: Record<StationId, number>;
  stationWaitingTime: Record<StationId, number>;
  queueLengths: Record<BufferId, number>;
  avgUtilization: number;
  totalIdleTime: number;
  // Theoretical reference calculations
  theoreticalStationTimes: Record<StationId, number>;
  theoreticalBottleneckTime: number;
  theoreticalEfficiency: number;
  theoreticalBalanceDelay: number;
  theoreticalThroughputPerHour: number;
  // Actual measured line efficiency based on observed station busy times / bottleneck
  actualLineEfficiency: number;
}

export interface SimulationSnapshot {
  simTime: number;
  runState: SimRunState;
  config: SimConfig;
  stations: Record<StationId, StationState>;
  buffers: Record<BufferId, BufferState>;
  products: ProductRecord[];
  plc: PlcState;
  metrics: PerformanceMetrics;
  logs: PlcEventLog[];
  history: TimeSeriesPoint[];
}

export interface ExperimentComparisonRow {
  id: string;
  mode: OperatingMode;
  condition: string;
  simDuration: number;
  finishedProducts: number;
  avgCycleTime: number;
  avgUtilization: number;
  throughputPerHour: number;
  totalIdleTime: number;
  bottleneck: string;
  fS2Count: number;
  fS3Count: number;
}
