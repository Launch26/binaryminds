import React from 'react';
import { Circle, Html } from '@react-three/drei';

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
  const SCALE = 100000;
  const pos: [number, number, number] = [x * SCALE, y * SCALE, 0];
  const visualRadius = radiusKm * 250;

  let strokeColor = 'rgba(255,255,255,0.2)';
  if (isOrigin) strokeColor = '#00f2fe';
  else if (isDest) strokeColor = '#05ffb0';
  else if (isKilled) strokeColor = '#ef4444';
  else if (isInspected) strokeColor = '#a855f7';

  return (
    <group position={pos}>
      {/* Visual Planet Sphere */}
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
        <sphereGeometry args={[visualRadius, 32, 32]} />
        <meshStandardMaterial
          color={isKilled ? '#ef4444' : baseColor}
          emissive={isKilled ? '#4b0c0c' : baseColor}
          emissiveIntensity={isInspected ? 0.8 : 0.3}
          roughness={0.2}
          metalness={0.1}
        />
      </mesh>

      {/* Atmosphere / Perimeter Glow Ring */}
      <Circle args={[visualRadius * (1.1 + (atmosphereThicknessKm * 0.001)), 64]}>
        <meshBasicMaterial
          color={strokeColor}
          wireframe
          transparent
          opacity={0.3}
        />
      </Circle>

      {/* Procedural Perimeter Tower Rings */}
      {Array.from({ length: activeTowers }).map((_, tIdx) => {
        const theta = Math.PI / 2 - (2 * Math.PI * tIdx) / activeTowers;
        const tX = (visualRadius * 1.1) * Math.cos(theta);
        const tY = (visualRadius * 1.1) * Math.sin(theta);

        return (
          <mesh key={tIdx} position={[tX, tY, 0]}>
            <boxGeometry args={[visualRadius * 0.1, visualRadius * 0.1, visualRadius * 0.2]} />
            <meshBasicMaterial color="#00f2fe" />
          </mesh>
        );
      })}

      {/* Floating Planet Label */}
      <Html position={[0, -visualRadius * 1.8, 0]} center>
        <div className="select-none flex flex-col items-center">
          <span
            className="font-mono text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded border bg-slate-950/80"
            style={{
              color: baseColor,
              borderColor: isInspected ? baseColor : 'transparent',
            }}
          >
            {planetId}
          </span>
          {isOrigin && <span className="text-[9px] text-cyan-400 font-mono font-bold mt-0.5">ORIGIN</span>}
          {isDest && <span className="text-[9px] text-emerald-400 font-mono font-bold mt-0.5">DEST</span>}
          {isKilled && <span className="text-[9px] text-red-500 font-mono font-bold mt-0.5">OFFLINE</span>}
        </div>
      </Html>
    </group>
  );
};
