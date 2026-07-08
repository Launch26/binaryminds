import React, { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { useStarGridStore } from '../store/starGridStore';
import { getPlanetOrbitalPosition, getSystemBarycenter } from '../utils/math';

interface PacketOctahedronProps {
  fromNodeId: string;
  toNodeId: string;
  cipher: string;
  speed?: number;
  progressOverride?: number;
}

const SCALE = 100000;

export const PacketOctahedron: React.FC<PacketOctahedronProps> = ({
  fromNodeId,
  toNodeId,
  cipher,
  speed = 0.3,
  progressOverride,
}) => {
  const meshRef = useRef<THREE.Mesh>(null);
  const [progress, setProgress] = useState(Math.random());
  const [scrambledPayload, setScrambledPayload] = useState('0x');

  const { config, isOrbiting } = useStarGridStore();

  useFrame((state, delta) => {
    if (!config) return;

    let nextProg = progress;
    if (progressOverride !== undefined) {
      nextProg = progressOverride;
    } else {
      nextProg = progress + delta * speed;
      if (nextProg > 1) {
        nextProg = 0;
      }
    }
    setProgress(nextProg);

    // Periodically update scrambled payload
    if (Math.random() < 0.1) {
      const hexChars = '0123456789ABCDEF';
      let res = '0x';
      for (let i = 0; i < 8; i++) {
        res += hexChars[Math.floor(Math.random() * 16)];
      }
      setScrambledPayload(res);
    }

    if (meshRef.current) {
      const fromPlanet = config.nodes.find(n => n.id === fromNodeId);
      const toPlanet = config.nodes.find(n => n.id === toNodeId);

      if (fromPlanet && toPlanet) {
        const center = getSystemBarycenter(config.nodes);
        const t = state.clock.getElapsedTime();

        const fromPos = getPlanetOrbitalPosition(fromPlanet, center, t, SCALE, isOrbiting);
        const toPos = getPlanetOrbitalPosition(toPlanet, center, t, SCALE, isOrbiting);

        const startVec = new THREE.Vector3(fromPos.x, fromPos.y, fromPos.z);
        const endVec = new THREE.Vector3(toPos.x, toPos.y, toPos.z);

        // Linear interpolation along the link
        meshRef.current.position.lerpVectors(startVec, endVec, nextProg);
        // Spin the packet
        meshRef.current.rotation.x += 0.02;
        meshRef.current.rotation.y += 0.03;
      }
    }
  });

  return (
    <mesh ref={meshRef}>
      <octahedronGeometry args={[600000, 0]} />
      <meshBasicMaterial color="#ff00ff" wireframe />
      <Html distanceFactor={100000000}>
        <div className="bg-slate-950/90 border border-pink-500/50 rounded px-1.5 py-0.5 text-[8px] font-mono text-pink-400 select-none pointer-events-none whitespace-nowrap shadow-[0_0_8px_rgba(255,0,255,0.2)]">
          <span className="font-bold">{cipher}</span> <span className="text-slate-400">({scrambledPayload})</span>
        </div>
      </Html>
    </mesh>
  );
};
