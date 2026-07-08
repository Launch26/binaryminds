import React from 'react';
import { Line } from '@react-three/drei';
import * as THREE from 'three';

interface LinkFilamentProps {
  points: THREE.Vector3[];
  status: 'ok' | 'saturated' | 'spoofed' | 'jammed' | string;
  isActivePath: boolean;
  isKilled: boolean;
}

export const LinkFilament: React.FC<LinkFilamentProps> = ({
  points,
  status,
  isActivePath,
  isKilled,
}) => {
  let color = 'rgba(255, 255, 255, 0.05)';
  let lineWidth = 0.4;
  let isDashed = true;

  if (isKilled) {
    color = 'rgba(255, 51, 102, 0.6)';
    lineWidth = 0.8;
    isDashed = true;
  } else if (isActivePath) {
    color = '#00f2fe';
    lineWidth = 1.0;
    isDashed = false;
  } else if (status === 'saturated') {
    color = '#ef4444';
    lineWidth = 0.6;
    isDashed = true;
  } else if (status === 'spoofed') {
    color = '#f59e0b';
    lineWidth = 0.8;
    isDashed = false;
  } else if (status === 'jammed') {
    color = '#ea580c';
    lineWidth = 0.8;
    isDashed = false;
  }

  // Convert THREE.Vector3 array to flat coordinate tuple array for @react-three/drei Line
  const ptTuples = points.map(p => [p.x, p.y, p.z] as [number, number, number]);

  return (
    <Line
      points={ptTuples}
      color={color}
      lineWidth={lineWidth}
      dashed={isDashed}
      dashScale={100000}
      gapSize={300000}
      dashSize={500000}
      transparent
      opacity={0.65}
    />
  );
};
