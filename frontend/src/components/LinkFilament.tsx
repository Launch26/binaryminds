import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import { useStarGridStore } from '../store/starGridStore';
import { getPlanetOrbitalPosition, getSystemBarycenter } from '../utils/math';

interface LinkFilamentProps {
  fromNodeId: string;
  toNodeId: string;
  status: 'ok' | 'saturated' | 'spoofed' | 'jammed' | string;
  isActivePath: boolean;
  isKilled: boolean;
  onSelect?: () => void;
}

const SCALE = 100000;

export const LinkFilament: React.FC<LinkFilamentProps> = ({
  fromNodeId,
  toNodeId,
  status,
  isActivePath,
  isKilled,
  onSelect,
}) => {
  const lineRef = useRef<any>(null);
  const { config, isOrbiting } = useStarGridStore();

  let color = '#ffffff';
  let opacity = 0.22;
  let lineWidth = 0.65;
  let isDashed = true;

  if (isKilled) {
    color = '#ff3366';
    opacity = 0.75;
    lineWidth = 1.2;
    isDashed = true;
  } else if (isActivePath) {
    color = '#00f2fe';
    opacity = 1.0;
    lineWidth = 2.2;
    isDashed = false;
  } else if (status === 'saturated') {
    color = '#ef4444';
    opacity = 0.65;
    lineWidth = 1.0;
    isDashed = true;
  } else if (status === 'spoofed') {
    color = '#f59e0b';
    opacity = 0.9;
    lineWidth = 1.4;
    isDashed = false;
  } else if (status === 'jammed') {
    color = '#ea580c';
    opacity = 0.9;
    lineWidth = 1.4;
    isDashed = false;
  }

  useFrame((state) => {
    if (!config || !lineRef.current) return;
    const center = getSystemBarycenter(config.nodes);
    const t = state.clock.getElapsedTime();

    const fromPlanet = config.nodes.find(n => n.id === fromNodeId);
    const toPlanet = config.nodes.find(n => n.id === toNodeId);

    if (fromPlanet && toPlanet) {
      const fromPos = getPlanetOrbitalPosition(fromPlanet, center, t, SCALE, isOrbiting);
      const toPos = getPlanetOrbitalPosition(toPlanet, center, t, SCALE, isOrbiting);

      const positionsArray = [fromPos.x, fromPos.y, fromPos.z, toPos.x, toPos.y, toPos.z];
      if (lineRef.current.geometry && typeof lineRef.current.geometry.setPositions === 'function') {
        lineRef.current.geometry.setPositions(positionsArray);
      }
    }
  });

  // Provide initial dummy points for first-frame rendering
  const dummyPoints: [number, number, number][] = [
    [0, 0, 0],
    [0, 0, 0],
  ];

  return (
    <Line
      ref={lineRef}
      points={dummyPoints}
      color={color}
      lineWidth={lineWidth}
      dashed={isDashed}
      dashScale={100000}
      gapSize={300000}
      dashSize={500000}
      transparent
      opacity={opacity}
      onClick={(e) => {
        e.stopPropagation();
        if (onSelect) onSelect();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={(e) => {
        document.body.style.cursor = 'auto';
      }}
    />
  );
};
