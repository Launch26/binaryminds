import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Circle, Html } from '@react-three/drei';
import * as THREE from 'three';
import { useStarGridStore } from '../store/starGridStore';
import { getPlanetOrbitalPosition, getSystemBarycenter } from '../utils/math';

interface PlanetMeshProps {
  planetId: string;
  x: number;
  y: number;
  radiusKm: number;
  activeTowers: number;
  atmosphereThicknessKm: number;
  baseColor: string;
  isOrigin: boolean;
  isDest: boolean;
  isKilled: boolean;
  isInspected: boolean;
  onSelect: () => void;
  onToggleKilled: () => void;
}

const SCALE = 100000;

// Fibonacci sphere point generator for 3D tower distribution
const getFibonacciSpherePoints = (samples: number, radius: number): THREE.Vector3[] => {
  const points: THREE.Vector3[] = [];
  const phi = Math.PI * (3 - Math.sqrt(5)); // golden angle in radians
  for (let i = 0; i < samples; i++) {
    const y = 1 - (i / (samples - 1)) * 2; // y goes from 1 to -1
    const radiusAtY = Math.sqrt(1 - y * y); // radius at y
    const theta = phi * i; // golden angle increment
    const x = Math.cos(theta) * radiusAtY;
    const z = Math.sin(theta) * radiusAtY;
    points.push(new THREE.Vector3(x * radius, y * radius, z * radius));
  }
  return points;
};

export const PlanetMesh: React.FC<PlanetMeshProps> = ({
  planetId,
  x,
  y,
  radiusKm,
  activeTowers,
  atmosphereThicknessKm,
  baseColor,
  isOrigin,
  isDest,
  isKilled,
  isInspected,
  onSelect,
  onToggleKilled,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const coreMeshRef = useRef<THREE.Mesh>(null);

  const { config, isOrbiting } = useStarGridStore();

  const visualRadius = radiusKm * 250;

  // Orbit rotation and self rotation
  useFrame((state) => {
    if (!config) return;

    const center = getSystemBarycenter(config.nodes);
    const t = state.clock.getElapsedTime();
    const pos = getPlanetOrbitalPosition(
      config.nodes.find(n => n.id === planetId)!,
      center,
      t,
      SCALE,
      isOrbiting
    );

    if (groupRef.current) {
      groupRef.current.position.set(pos.x, pos.y, pos.z);
    }

    if (coreMeshRef.current) {
      coreMeshRef.current.rotation.y += 0.01;
    }
  });

  let strokeColor = '#334155';
  if (isOrigin) strokeColor = '#00f2fe';
  else if (isDest) strokeColor = '#05ffb0';
  else if (isKilled) strokeColor = '#ef4444';
  else if (isInspected) strokeColor = '#c084fc';

  // Generate procedural towers on the surface
  const towerPoints = React.useMemo(() => {
    return getFibonacciSpherePoints(activeTowers, visualRadius);
  }, [activeTowers, visualRadius]);

  return (
    <group ref={groupRef}>
      <group>
        {/* Core Solid Planet sphere */}
        <mesh
          ref={coreMeshRef}
          onClick={(e) => {
            e.stopPropagation();
            onSelect();
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            onToggleKilled();
          }}
        >
          <sphereGeometry args={[visualRadius, 32, 32]} />
          <meshStandardMaterial
            color={isKilled ? '#4b0c0c' : baseColor}
            emissive={isKilled ? '#ef4444' : baseColor}
            emissiveIntensity={isInspected ? 1.0 : 0.4}
            roughness={0.4}
            metalness={0.6}
          />
        </mesh>

        {/* Invisible larger click target helper for easy selection of small planets */}
        <mesh
          onClick={(e) => {
            e.stopPropagation();
            onSelect();
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            onToggleKilled();
          }}
        >
          <sphereGeometry args={[Math.max(visualRadius * 2.8, 1600000), 16, 16]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>

        {/* Glow / Atmosphere outer shell */}
        <mesh>
          <sphereGeometry args={[visualRadius * (1.15 + atmosphereThicknessKm * 0.0005), 32, 32]} />
          <meshBasicMaterial
            color={isKilled ? '#ef4444' : baseColor}
            transparent
            opacity={isInspected ? 0.25 : 0.1}
            wireframe={isInspected}
          />
        </mesh>

        {/* Fibonacci Towers */}
        {towerPoints.map((point, idx) => {
          const normal = point.clone().normalize();
          const quaternion = new THREE.Quaternion().setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            normal
          );
          const towerPos = normal.clone().multiplyScalar(visualRadius * 1.05);

          return (
            <group key={idx} position={[towerPos.x, towerPos.y, towerPos.z]} quaternion={quaternion}>
              <mesh>
                <coneGeometry args={[visualRadius * 0.04, visualRadius * 0.25, 8]} />
                <meshBasicMaterial color={strokeColor} />
              </mesh>
              <mesh position={[0, visualRadius * 0.125, 0]}>
                <sphereGeometry args={[visualRadius * 0.02, 8, 8]} />
                <meshBasicMaterial color="#ffffff" />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* Inspected Highlight Pulse Guide */}
      {isInspected && (
        <Circle args={[visualRadius * 1.4, 64]}>
          <meshBasicMaterial
            color={strokeColor}
            wireframe
            transparent
            opacity={0.3}
          />
        </Circle>
      )}

      {/* Floating Planet Label */}
      <Html position={[0, -visualRadius * 1.8, 0]} center distanceFactor={120000000} style={{ pointerEvents: 'none' }}>
        <div className="select-none pointer-events-none flex flex-col items-center">
          <span
            className={`font-mono text-[9px] uppercase font-bold tracking-wider px-2 py-0.5 rounded border transition-all ${
              isInspected
                ? 'bg-slate-900 border-purple-500 text-purple-300'
                : 'bg-slate-950/80 border-slate-800 text-slate-300'
            }`}
            style={{
              borderColor: isOrigin ? '#00f2fe' : isDest ? '#05ffb0' : isKilled ? '#ef4444' : undefined,
              boxShadow: isInspected ? '0 0 10px rgba(168, 85, 247, 0.4)' : undefined,
            }}
          >
            {planetId}
          </span>
          {isOrigin && <span className="text-[8px] text-cyan-400 font-mono font-bold mt-0.5 tracking-wide">ORIGIN</span>}
          {isDest && <span className="text-[8px] text-emerald-400 font-mono font-bold mt-0.5 tracking-wide">DESTINATION</span>}
          {isKilled && <span className="text-[8px] text-red-500 font-mono font-bold mt-0.5 tracking-wide animate-pulse">OFFLINE</span>}
        </div>
      </Html>
    </group>
  );
};
