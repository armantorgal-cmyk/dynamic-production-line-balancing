import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Grid, Html, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { TRACK } from '../sim/engine';
import {
  ProductRecord,
  SimulationSnapshot,
  StationId,
  StationState,
  StationStatus,
} from '../sim/types';

export type CameraPreset = 'PERSPECTIVE' | 'TOP' | 'FRONT' | 'ISOMETRIC';

interface FactoryScene3DProps {
  snapshot: SimulationSnapshot;
  cameraPreset: CameraPreset;
  cameraTrigger: number;
  onCanvasReady?: (canvas: HTMLCanvasElement) => void;
}

const STATUS_HEX: Record<StationStatus, string> = {
  AVAILABLE: '#22c55e',
  PROCESSING: '#3b82f6',
  WAITING: '#eab308',
  FAULT: '#ef4444',
  STOPPED: '#64748b',
};

function CameraRig({
  preset,
  trigger,
}: {
  preset: CameraPreset;
  trigger: number;
}) {
  const { camera } = useThree();
  const controlsRef = useRef<any>(null);

  useEffect(() => {
    const pos: Record<CameraPreset, [number, number, number]> = {
      PERSPECTIVE: [0, 7.5, 14.5],
      TOP: [0, 19.5, 0.01],
      FRONT: [0, 3.2, 16.5],
      ISOMETRIC: [12.5, 10.5, 12.5],
    };
    const [x, y, z] = pos[preset];
    camera.position.set(x, y, z);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0.8, 0);
      controlsRef.current.update();
    }
  }, [preset, trigger, camera]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={5}
      maxDistance={32}
      maxPolarAngle={Math.PI / 2 - 0.04}
    />
  );
}

function TowerLight({ status }: { status: StationStatus }) {
  const isFault = status === 'FAULT';
  const isWait = status === 'WAITING';
  const isAvail = status === 'AVAILABLE' || status === 'PROCESSING';

  return (
    <group position={[0.62, 2.25, -0.62]}>
      {/* Pole */}
      <mesh position={[0, -0.35, 0]} castShadow>
        <cylinderGeometry args={[0.025, 0.025, 0.7, 12]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.3} />
      </mesh>
      {/* Red */}
      <mesh position={[0, 0.24, 0]}>
        <cylinderGeometry args={[0.055, 0.055, 0.11, 16]} />
        <meshStandardMaterial
          color={isFault ? '#ef4444' : '#450a0a'}
          emissive={isFault ? '#ef4444' : '#000000'}
          emissiveIntensity={isFault ? 2.2 : 0}
          roughness={0.25}
        />
      </mesh>
      {/* Yellow */}
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.055, 0.055, 0.11, 16]} />
        <meshStandardMaterial
          color={isWait ? '#eab308' : '#422006'}
          emissive={isWait ? '#eab308' : '#000000'}
          emissiveIntensity={isWait ? 1.8 : 0}
          roughness={0.25}
        />
      </mesh>
      {/* Green */}
      <mesh position={[0, 0.0, 0]}>
        <cylinderGeometry args={[0.055, 0.055, 0.11, 16]} />
        <meshStandardMaterial
          color={isAvail ? '#22c55e' : '#052e16'}
          emissive={isAvail ? '#22c55e' : '#000000'}
          emissiveIntensity={isAvail ? 1.6 : 0}
          roughness={0.25}
        />
      </mesh>
      {/* Cap */}
      <mesh position={[0, 0.31, 0]}>
        <cylinderGeometry args={[0.058, 0.058, 0.03, 16]} />
        <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.4} />
      </mesh>
    </group>
  );
}

function ConveyorLine({ motorRunning }: { motorRunning: boolean }) {
  const rollerRefs = useRef<THREE.Mesh[]>([]);
  const length = 22.0;

  const rollerPositions = useMemo(() => {
    const arr: number[] = [];
    for (let x = -10.8; x <= 10.8; x += 0.45) {
      arr.push(Number(x.toFixed(2)));
    }
    return arr;
  }, []);

  const legPositions = useMemo(() => {
    const arr: number[] = [];
    for (let x = -10.2; x <= 10.2; x += 2.55) {
      arr.push(Number(x.toFixed(2)));
    }
    return arr;
  }, []);

  useFrame((_, delta) => {
    if (!motorRunning) return;
    const rot = delta * 8.0;
    for (const r of rollerRefs.current) {
      if (r) r.rotation.z -= rot;
    }
  });

  return (
    <group>
      {/* Main dark rubber belt */}
      <mesh position={[0, 0.88, 0]} receiveShadow castShadow>
        <boxGeometry args={[length, 0.04, 0.68]} />
        <meshStandardMaterial color="#181f2a" roughness={0.85} metalness={0.15} />
      </mesh>

      {/* Extruded Aluminum Side Rails */}
      <mesh position={[0, 0.9, 0.39]} castShadow receiveShadow>
        <boxGeometry args={[length, 0.14, 0.06]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.9, -0.39]} castShadow receiveShadow>
        <boxGeometry args={[length, 0.14, 0.06]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.3} />
      </mesh>

      {/* Guide rails */}
      <mesh position={[0, 1.01, 0.34]}>
        <boxGeometry args={[length, 0.03, 0.02]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh position={[0, 1.01, -0.34]}>
        <boxGeometry args={[length, 0.03, 0.02]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
      </mesh>

      {/* Steel Rollers */}
      {rollerPositions.map((rx, idx) => (
        <mesh
          key={rx}
          ref={(el) => {
            if (el) rollerRefs.current[idx] = el;
          }}
          position={[rx, 0.87, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          castShadow
        >
          <cylinderGeometry args={[0.03, 0.03, 0.66, 10]} />
          <meshStandardMaterial color="#64748b" metalness={0.9} roughness={0.25} />
        </mesh>
      ))}

      {/* Support Legs + Leveling Feet */}
      {legPositions.map((lx) => (
        <group key={lx} position={[lx, 0, 0]}>
          <mesh position={[0, 0.42, 0.36]} castShadow>
            <boxGeometry args={[0.08, 0.84, 0.08]} />
            <meshStandardMaterial color="#475569" metalness={0.8} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.42, -0.36]} castShadow>
            <boxGeometry args={[0.08, 0.84, 0.08]} />
            <meshStandardMaterial color="#475569" metalness={0.8} roughness={0.35} />
          </mesh>
          {/* Cross brace */}
          <mesh position={[0, 0.35, 0]}>
            <boxGeometry args={[0.05, 0.05, 0.72]} />
            <meshStandardMaterial color="#64748b" metalness={0.8} roughness={0.35} />
          </mesh>
          {/* Floor pads */}
          <mesh position={[0, 0.015, 0.36]}>
            <cylinderGeometry args={[0.07, 0.08, 0.03, 12]} />
            <meshStandardMaterial color="#0f172a" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.015, -0.36]}>
            <cylinderGeometry args={[0.07, 0.08, 0.03, 12]} />
            <meshStandardMaterial color="#0f172a" roughness={0.8} />
          </mesh>
        </group>
      ))}

      {/* Drive Motor Housing at output end */}
      <group position={[10.8, 0.75, 0.56]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.14, 0.14, 0.36, 16]} />
          <meshStandardMaterial color="#1d4ed8" metalness={0.6} roughness={0.4} />
        </mesh>
      </group>
    </group>
  );
}

function PhotoSensor({ x, active, label }: { x: number; active: boolean; label: string }) {
  return (
    <group position={[x, 1.06, 0.44]}>
      <mesh castShadow>
        <boxGeometry args={[0.07, 0.09, 0.06]} />
        <meshStandardMaterial color="#0f172a" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.02, -0.035]}>
        <sphereGeometry args={[0.018, 10, 10]} />
        <meshStandardMaterial
          color={active ? '#22c55e' : '#ef4444'}
          emissive={active ? '#22c55e' : '#ef4444'}
          emissiveIntensity={active ? 2.5 : 0.6}
        />
      </mesh>
      {active && (
        <mesh position={[0, 0, -0.44]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.004, 0.004, 0.82, 6]} />
          <meshBasicMaterial color="#ef4444" transparent opacity={0.75} />
        </mesh>
      )}
      <Html position={[0, 0.14, 0]} center distanceFactor={14}>
        <div className="px-1 py-0.5 rounded bg-slate-950/85 border border-slate-700 text-[9px] font-mono text-slate-300 whitespace-nowrap pointer-events-none">
          {label}
        </div>
      </Html>
    </group>
  );
}

function WorkstationAssembly({
  station,
  x,
  fActiveAtStation,
}: {
  station: StationState;
  x: number;
  fActiveAtStation: boolean;
}) {
  const statusColor = STATUS_HEX[station.status];
  const stroke = station.actuatorProgress * 0.36;

  return (
    <group position={[x, 0, 0]}>
      {/* Base Machine Plinth */}
      <mesh position={[0, 0.05, 0]} receiveShadow castShadow>
        <boxGeometry args={[1.55, 0.1, 1.55]} />
        <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.5} />
      </mesh>

      {/* 4 Structural Gantry Columns */}
      {[
        [-0.65, -0.65],
        [0.65, -0.65],
        [-0.65, 0.65],
        [0.65, 0.65],
      ].map(([cx, cz], idx) => (
        <mesh key={idx} position={[cx, 1.1, cz]} castShadow>
          <boxGeometry args={[0.09, 2.1, 0.09]} />
          <meshStandardMaterial color="#64748b" metalness={0.85} roughness={0.28} />
        </mesh>
      ))}

      {/* Top Gantry Crossbeams */}
      <mesh position={[0, 2.12, -0.65]} castShadow>
        <boxGeometry args={[1.42, 0.1, 0.1]} />
        <meshStandardMaterial color="#475569" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[0, 2.12, 0.65]} castShadow>
        <boxGeometry args={[1.42, 0.1, 0.1]} />
        <meshStandardMaterial color="#475569" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[0, 2.12, 0]} castShadow>
        <boxGeometry args={[0.32, 0.12, 1.38]} />
        <meshStandardMaterial color="#334155" metalness={0.85} roughness={0.32} />
      </mesh>

      {/* Pneumatic Cylinder Barrel */}
      <mesh position={[0, 2.38, 0]} castShadow>
        <cylinderGeometry args={[0.09, 0.09, 0.48, 16]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
      </mesh>

      {/* Moving Piston Rod + Tooling Head */}
      <group position={[0, 1.72 - stroke, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.032, 0.032, 0.65, 16]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.12} />
        </mesh>
        {/* Station-specific end effector */}
        {station.id === 'S1' && (
          <mesh position={[0, -0.34, 0]} castShadow>
            <boxGeometry args={[0.36, 0.1, 0.36]} />
            <meshStandardMaterial color="#0284c7" metalness={0.7} roughness={0.3} />
          </mesh>
        )}
        {station.id === 'S2' && (
          <group position={[0, -0.34, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.4, 0.08, 0.28]} />
              <meshStandardMaterial
                color={fActiveAtStation ? '#f59e0b' : '#0284c7'}
                metalness={0.75}
                roughness={0.28}
              />
            </mesh>
            {/* Dual pneumatic fingers */}
            <mesh position={[-0.14, -0.07, 0]}>
              <boxGeometry args={[0.04, 0.1, 0.14]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
            </mesh>
            <mesh position={[0.14, -0.07, 0]}>
              <boxGeometry args={[0.04, 0.1, 0.14]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
            </mesh>
          </group>
        )}
        {station.id === 'S3' && (
          <group position={[0, -0.32, 0]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.14, 0.18, 0.12, 16]} />
              <meshStandardMaterial
                color={fActiveAtStation ? '#06b6d4' : '#334155'}
                metalness={0.8}
                roughness={0.25}
              />
            </mesh>
            {/* Inspection Laser Cone when processing */}
            {station.status === 'PROCESSING' && (
              <mesh position={[0, -0.22, 0]}>
                <coneGeometry args={[0.22, 0.38, 16, 1, true]} />
                <meshBasicMaterial color="#06b6d4" transparent opacity={0.25} side={THREE.DoubleSide} />
              </mesh>
            )}
          </group>
        )}
        {station.id === 'S4' && (
          <group position={[0, -0.34, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.44, 0.11, 0.44]} />
              <meshStandardMaterial color="#10b981" metalness={0.7} roughness={0.3} />
            </mesh>
          </group>
        )}
      </group>

      {/* Workstation Fixture Clamps */}
      <mesh position={[0, 0.94, 0.42]}>
        <boxGeometry args={[0.42, 0.08, 0.06]} />
        <meshStandardMaterial color="#38bdf8" metalness={0.7} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.94, -0.42]}>
        <boxGeometry args={[0.42, 0.08, 0.06]} />
        <meshStandardMaterial color="#38bdf8" metalness={0.7} roughness={0.35} />
      </mesh>

      {/* Status LED Strip on Gantry Header */}
      <mesh position={[0, 2.12, 0.71]}>
        <boxGeometry args={[0.9, 0.05, 0.02]} />
        <meshStandardMaterial
          color={statusColor}
          emissive={statusColor}
          emissiveIntensity={1.6}
        />
      </mesh>

      <TowerLight status={station.status} />

      {/* Station Label Badge */}
      <Html position={[0, 2.78, 0]} center distanceFactor={14}>
        <div className="px-2 py-1 rounded bg-slate-950/90 border border-slate-700/80 shadow-lg text-center pointer-events-none select-none min-w-[96px]">
          <div className="flex items-center justify-center gap-1.5">
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: statusColor }}
            />
            <span className="text-[11px] font-bold text-slate-100 tracking-wide">
              {station.id}
            </span>
            {fActiveAtStation && (
              <span className="px-1 rounded bg-amber-500/25 text-amber-300 text-[9px] font-bold">
                +F
              </span>
            )}
          </div>
          <div className="text-[9px] text-slate-400">
            {station.status === 'PROCESSING'
              ? `${station.processingRemaining.toFixed(1)}s`
              : station.status}
          </div>
        </div>
      </Html>
    </group>
  );
}

function ControlCabinet({ plcRunning, plcFault }: { plcRunning: boolean; plcFault: boolean }) {
  return (
    <group position={[-2.0, 0, 2.6]}>
      {/* Main Cabinet Body */}
      <mesh position={[0, 0.95, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.35, 1.9, 0.65]} />
        <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.42} />
      </mesh>
      {/* Plinth */}
      <mesh position={[0, 0.06, 0]} castShadow>
        <boxGeometry args={[1.38, 0.12, 0.68]} />
        <meshStandardMaterial color="#0f172a" roughness={0.7} />
      </mesh>
      {/* HMI Screen on front */}
      <mesh position={[-0.25, 1.32, 0.335]}>
        <boxGeometry args={[0.48, 0.34, 0.02]} />
        <meshStandardMaterial
          color={plcFault ? '#7f1d1d' : plcRunning ? '#0c4a6e' : '#1e293b'}
          emissive={plcFault ? '#ef4444' : plcRunning ? '#0ea5e9' : '#000000'}
          emissiveIntensity={0.8}
        />
      </mesh>
      {/* Virtual PLC Rack Window */}
      <mesh position={[0.32, 1.25, 0.33]}>
        <boxGeometry args={[0.42, 0.52, 0.02]} />
        <meshStandardMaterial color="#0f172a" metalness={0.4} roughness={0.2} />
      </mesh>
      {/* PLC Status LEDs */}
      <mesh position={[0.2, 1.4, 0.345]}>
        <sphereGeometry args={[0.02, 8, 8]} />
        <meshStandardMaterial
          color={plcRunning ? '#22c55e' : '#64748b'}
          emissive={plcRunning ? '#22c55e' : '#000000'}
          emissiveIntensity={2}
        />
      </mesh>
      <mesh position={[0.3, 1.4, 0.345]}>
        <sphereGeometry args={[0.02, 8, 8]} />
        <meshStandardMaterial
          color={plcFault ? '#ef4444' : '#450a0a'}
          emissive={plcFault ? '#ef4444' : '#000000'}
          emissiveIntensity={2}
        />
      </mesh>
      {/* E-Stop Mushroom Button */}
      <mesh position={[-0.25, 0.96, 0.36]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.045, 0.045, 0.05, 16]} />
        <meshStandardMaterial color="#dc2626" roughness={0.35} />
      </mesh>
      <Html position={[0, 2.08, 0]} center distanceFactor={14}>
        <div className="px-2 py-0.5 rounded bg-slate-950/90 border border-sky-500/40 text-[10px] font-mono text-sky-300 whitespace-nowrap pointer-events-none">
          PLC CONTROL CABINET
        </div>
      </Html>
    </group>
  );
}

function ProductPallet({ product }: { product: ProductRecord }) {
  const hasBase = product.baseCompleted.S1;
  const hasF = product.fCompleted;
  const isPackaged = product.baseCompleted.S4;

  const badgeColor =
    product.fAssignedTo === 'S2'
      ? '#f59e0b'
      : product.fAssignedTo === 'S3'
      ? '#06b6d4'
      : '#94a3b8';

  return (
    <group position={[product.x, 0.96, 0]}>
      {/* Carrier Pallet */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.46, 0.07, 0.46]} />
        <meshStandardMaterial color="#475569" metalness={0.75} roughness={0.35} />
      </mesh>
      {/* Assignment Corner Indicator */}
      <mesh position={[0.18, 0.04, 0.18]}>
        <cylinderGeometry args={[0.028, 0.028, 0.02, 10]} />
        <meshStandardMaterial
          color={badgeColor}
          emissive={badgeColor}
          emissiveIntensity={0.8}
        />
      </mesh>
      {/* Raw Baseplate */}
      <mesh position={[0, 0.07, 0]} castShadow>
        <boxGeometry args={[0.32, 0.07, 0.32]} />
        <meshStandardMaterial
          color={hasBase ? '#3b82f6' : '#cbd5e1'}
          metalness={0.7}
          roughness={0.3}
        />
      </mesh>
      {/* Flexible Task F Sub-assembly */}
      {hasF && (
        <mesh position={[0, 0.145, 0]} castShadow>
          <cylinderGeometry args={[0.1, 0.12, 0.09, 16]} />
          <meshStandardMaterial
            color={product.fExecutedAt === 'S2' ? '#f59e0b' : '#06b6d4'}
            metalness={0.75}
            roughness={0.25}
          />
        </mesh>
      )}
      {/* S4 Packaging Cap */}
      {isPackaged && (
        <mesh position={[0, 0.15, 0]} castShadow>
          <boxGeometry args={[0.34, 0.16, 0.34]} />
          <meshStandardMaterial
            color="#10b981"
            transparent
            opacity={0.45}
            metalness={0.2}
            roughness={0.2}
          />
        </mesh>
      )}
    </group>
  );
}

function BufferZone({
  xStart,
  xEnd,
  label,
  count,
  capacity,
}: {
  xStart: number;
  xEnd: number;
  label: string;
  count: number;
  capacity: number;
}) {
  const mid = (xStart + xEnd) / 2;
  const full = count >= capacity;
  return (
    <group position={[mid, 0, 0]}>
      <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[xEnd - xStart + 0.3, 1.2]} />
        <meshBasicMaterial color={full ? '#ef4444' : '#334155'} transparent opacity={full ? 0.22 : 0.14} />
      </mesh>
      <Html position={[0, 1.48, -0.55]} center distanceFactor={14}>
        <div
          className={`px-1.5 py-0.5 rounded border text-[9px] font-mono whitespace-nowrap pointer-events-none ${
            full
              ? 'bg-red-950/90 border-red-500/60 text-red-200'
              : 'bg-slate-950/85 border-slate-700 text-slate-300'
          }`}
        >
          {label}: {count}/{capacity}
        </div>
      </Html>
    </group>
  );
}

function InputAndOutputStations({
  introduced,
  finished,
  finishedSignal,
}: {
  introduced: number;
  finished: number;
  finishedSignal: boolean;
}) {
  return (
    <>
      {/* Input Station */}
      <group position={[TRACK.SOURCE_X, 0, 0]}>
        <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.9, 1.1, 0.9]} />
          <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.4} />
        </mesh>
        <mesh position={[0, 1.32, 0]} castShadow>
          <boxGeometry args={[0.6, 0.45, 0.6]} />
          <meshStandardMaterial color="#475569" metalness={0.8} roughness={0.3} />
        </mesh>
        <Html position={[0, 1.85, 0]} center distanceFactor={14}>
          <div className="px-2 py-0.5 rounded bg-slate-950/90 border border-slate-700 text-[10px] font-mono text-slate-200 whitespace-nowrap pointer-events-none">
            INPUT ({introduced})
          </div>
        </Html>
      </group>

      {/* Finished Collection Area */}
      <group position={[TRACK.OUTPUT_X + 0.3, 0, 0]}>
        <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.3, 0.84, 1.3]} />
          <meshStandardMaterial color="#1e293b" metalness={0.65} roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.86, 0]} receiveShadow>
          <boxGeometry args={[1.2, 0.04, 1.2]} />
          <meshStandardMaterial color="#0f172a" roughness={0.6} />
        </mesh>
        {/* Q0.5 Beacon */}
        <mesh position={[0.5, 1.05, 0.5]}>
          <sphereGeometry args={[0.07, 12, 12]} />
          <meshStandardMaterial
            color={finishedSignal ? '#22c55e' : '#14532d'}
            emissive={finishedSignal ? '#22c55e' : '#000000'}
            emissiveIntensity={2.5}
          />
        </mesh>
        <Html position={[0, 1.45, 0]} center distanceFactor={14}>
          <div className="px-2 py-0.5 rounded bg-emerald-950/90 border border-emerald-500/50 text-[10px] font-mono text-emerald-200 whitespace-nowrap pointer-events-none">
            FINISHED ({finished})
          </div>
        </Html>
      </group>
    </>
  );
}

export const FactoryScene3D: React.FC<FactoryScene3DProps> = ({
  snapshot,
  cameraPreset,
  cameraTrigger,
  onCanvasReady,
}) => {
  const activeProducts = snapshot.products.filter((p) => p.location !== 'FINISHED');

  const pS2 = snapshot.stations.S2.currentProductId
    ? snapshot.products.find((p) => p.id === snapshot.stations.S2.currentProductId)
    : undefined;
  const pS3 = snapshot.stations.S3.currentProductId
    ? snapshot.products.find((p) => p.id === snapshot.stations.S3.currentProductId)
    : undefined;

  return (
    <div className="w-full h-full relative bg-[#090d14]">
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{ preserveDrawingBuffer: true, antialias: true }}
        camera={{ position: [0, 7.5, 14.5], fov: 45, near: 0.1, far: 120 }}
        onCreated={({ gl }) => {
          onCanvasReady?.(gl.domElement);
        }}
      >
        <color attach="background" args={['#090d14']} />
        <fog attach="fog" args={['#090d14', 22, 55]} />

        {/* Industrial High-Bay Lighting */}
        <ambientLight intensity={0.45} />
        <hemisphereLight args={['#cbd5e1', '#0f172a', 0.55]} />
        <directionalLight
          position={[8, 16, 10]}
          intensity={1.6}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-left={-15}
          shadow-camera-right={15}
          shadow-camera-top={12}
          shadow-camera-bottom={-12}
        />
        <pointLight position={[-6, 6, 4]} intensity={0.7} color="#e0f2fe" />
        <pointLight position={[6, 6, -4]} intensity={0.7} color="#e0f2fe" />

        <CameraRig preset={cameraPreset} trigger={cameraTrigger} />

        {/* Factory Concrete Floor & Grid */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
          <planeGeometry args={[60, 40]} />
          <meshStandardMaterial color="#111827" roughness={0.82} metalness={0.15} />
        </mesh>
        <Grid
          position={[0, 0.005, 0]}
          args={[40, 26]}
          cellSize={1}
          cellThickness={0.5}
          cellColor="#1e293b"
          sectionSize={5}
          sectionThickness={1}
          sectionColor="#334155"
          fadeDistance={35}
        />
        <ContactShadows position={[0, 0.008, 0]} opacity={0.45} scale={30} blur={1.8} far={6} />

        {/* Yellow Safety Perimeter Line */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 1.55]}>
          <planeGeometry args={[23.5, 0.07]} />
          <meshBasicMaterial color="#eab308" transparent opacity={0.7} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, -1.55]}>
          <planeGeometry args={[23.5, 0.07]} />
          <meshBasicMaterial color="#eab308" transparent opacity={0.7} />
        </mesh>

        {/* Conveyor System */}
        <ConveyorLine motorRunning={snapshot.plc.outputs.Q0_0} />

        {/* Input & Output */}
        <InputAndOutputStations
          introduced={snapshot.metrics.productsIntroduced}
          finished={snapshot.metrics.finishedProducts}
          finishedSignal={snapshot.plc.outputs.Q0_5}
        />

        {/* Photoelectric Sensors */}
        <PhotoSensor x={-9.2} active={snapshot.plc.inputs.I0_0} label="I0.0" />
        <PhotoSensor x={-5.8} active={snapshot.plc.inputs.I0_1} label="I0.1" />
        <PhotoSensor x={TRACK.S2_X} active={snapshot.plc.inputs.I0_2} label="I0.2" />
        <PhotoSensor x={TRACK.S3_X} active={snapshot.plc.inputs.I0_3} label="I0.3" />
        <PhotoSensor x={TRACK.S4_X} active={snapshot.plc.inputs.I0_4} label="I0.4" />

        {/* Intermediate Buffers */}
        <BufferZone
          xStart={TRACK.B1_START}
          xEnd={TRACK.B1_END}
          label="BUF 1"
          count={snapshot.buffers.B1.productIds.length}
          capacity={snapshot.buffers.B1.capacity}
        />
        <BufferZone
          xStart={TRACK.B2_START}
          xEnd={TRACK.B2_END}
          label="BUF 2"
          count={snapshot.buffers.B2.productIds.length}
          capacity={snapshot.buffers.B2.capacity}
        />
        <BufferZone
          xStart={TRACK.B3_START}
          xEnd={TRACK.B3_END}
          label="BUF 3"
          count={snapshot.buffers.B3.productIds.length}
          capacity={snapshot.buffers.B3.capacity}
        />

        {/* Workstations */}
        <WorkstationAssembly
          station={snapshot.stations.S1}
          x={TRACK.S1_X}
          fActiveAtStation={false}
        />
        <WorkstationAssembly
          station={snapshot.stations.S2}
          x={TRACK.S2_X}
          fActiveAtStation={pS2?.fAssignedTo === 'S2'}
        />
        <WorkstationAssembly
          station={snapshot.stations.S3}
          x={TRACK.S3_X}
          fActiveAtStation={pS3?.fAssignedTo === 'S3'}
        />
        <WorkstationAssembly
          station={snapshot.stations.S4}
          x={TRACK.S4_X}
          fActiveAtStation={false}
        />

        {/* Control Cabinet */}
        <ControlCabinet
          plcRunning={snapshot.plc.tags.SYSTEM_RUNNING}
          plcFault={snapshot.plc.tags.SYSTEM_FAULT}
        />

        {/* Moving Products */}
        {activeProducts.map((p) => (
          <ProductPallet key={p.id} product={p} />
        ))}
      </Canvas>
    </div>
  );
};
