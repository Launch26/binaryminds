import React, { useRef, useMemo, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Line, Html, Circle } from '@react-three/drei';
import * as THREE from 'three';
import { useStarGridStore } from '../store/starGridStore';

const SCALE = 100000; // coordinate_scale_unit_km

function StarGridCanvas() {
  const {
    config,
    selectedOrigin,
    selectedDest,
    killedNodes,
    killedLinks,
    activeRoute,
    packetProgress,
    liveLinkMetrics,
    inspectedPlanetId,
    inspectedLinkId,
    setSelectedOrigin,
    setSelectedDest,
    toggleNodeKilled,
    toggleLinkKilled,
    setInspectedPlanetId,
    setInspectedLinkId,
  } = useStarGridStore();

  const maxVoidHop = config?.universe_metadata?.max_void_hop_distance_km ?? 50000000;

  // Base colors mapping for nodes
  const getPlanetBaseColor = (name: string) => {
    const n = name.toLowerCase();
    if (n === 'aegis') return '#5b9dff';
    if (n === 'boreas') return '#ff5b5b';
    if (n === 'dawn') return '#00e5ff';
    if (n === 'fenix') return '#d885ff';
    if (n === 'elysium') return '#ff9b44';
    if (n === 'caelum') return '#ffd85b';
    return '#8b9dff';
  };

  // Convert map coordinates to True Kilometer Scale positions
  const getPlanetPos = (x: number, y: number): [number, number, number] => {
    return [x * SCALE, y * SCALE, 0];
  };

  // Generate link geometries
  const links = useMemo(() => {
    if (!config) return [];
    const items: any[] = [];
    const len = config.nodes.length;
    for (let i = 0; i < len; i++) {
      const nA = config.nodes[i];
      const posA = getPlanetPos(nA.x, nA.y);
      for (let j = i + 1; j < len; j++) {
        const nB = config.nodes[j];
        const posB = getPlanetPos(nB.x, nB.y);

        const dx = posA[0] - posB[0];
        const dy = posA[1] - posB[1];
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist <= maxVoidHop) {
          const linkId = [nA.id, nB.id].sort().join('-');
          const isKilled = killedNodes.has(nA.id) || killedNodes.has(nB.id);
          const isLinkKilled = killedLinks.has(linkId);
          const isActive = !!(
            activeRoute?.path.includes(nA.id) &&
            activeRoute?.path.includes(nB.id) &&
            Math.abs(activeRoute.path.indexOf(nA.id) - activeRoute.path.indexOf(nB.id)) === 1
          );

          items.push({
            id: linkId,
            from: nA.id,
            to: nB.id,
            points: [new THREE.Vector3(...posA), new THREE.Vector3(...posB)],
            midpoint: new THREE.Vector3((posA[0] + posB[0]) / 2, (posA[1] + posB[1]) / 2, 0),
            isKilled,
            isLinkKilled,
            isActive,
            dist,
          });
        }
      }
    }
    return items;
  }, [config, killedNodes, killedLinks, activeRoute]);

  // Render moving packet dot
  const packetPos = useMemo(() => {
    if (!packetProgress || !activeRoute || !config || activeRoute.path.length < 2) return null;
    const { currentHopIndex, progress } = packetProgress;
    if (currentHopIndex >= activeRoute.path.length - 1) return null;

    const fromNode = config.nodes.find(n => n.id === activeRoute.path[currentHopIndex]);
    const toNode = config.nodes.find(n => n.id === activeRoute.path[currentHopIndex + 1]);

    if (!fromNode || !toNode) return null;
    const fromPos = getPlanetPos(fromNode.x, fromNode.y);
    const toPos = getPlanetPos(toNode.x, toNode.y);

    return new THREE.Vector3(
      fromPos[0] + (toPos[0] - fromPos[0]) * progress,
      fromPos[1] + (toPos[1] - fromPos[1]) * progress,
      20000 // float slightly above Z=0
    );
  }, [packetProgress, activeRoute, config]);

  return (
    <>
      <ambientLight intensity={0.4} />
      <pointLight position={[100000000, 100000000, 100000000]} intensity={1.5} />
      
      {/* Background Visual Grid Helper */}
      <gridHelper
        args={[150000000, 30, '#1e293b', '#0f172a']}
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, -100000]}
      />

      {/* Render Interplanetary Links */}
      {links.map((link) => {
        const metrics = liveLinkMetrics[link.id];
        const isSaturated = metrics?.status === 'saturated' || metrics?.load_ratio >= 0.90;
        const isSpoofed = metrics?.trust_score !== undefined && metrics.trust_score < 0.40;
        const isJammedTarget = metrics?.targeting_risk !== undefined && metrics.targeting_risk > 0.60;

        // Visual Treatment
        let color = 'rgba(255, 255, 255, 0.05)';
        let lineWidth = 0.4;
        let isDashed = true;

        if (link.isLinkKilled) {
          color = 'rgba(255, 51, 102, 0.6)';
          lineWidth = 0.8;
          isDashed = true;
        } else if (link.isActive) {
          color = link.isKilled ? 'rgba(255, 51, 102, 0.9)' : 'rgba(0, 242, 254, 0.9)';
          lineWidth = 1.0;
          isDashed = false;
        } else if (isSaturated) {
          color = 'rgba(239, 68, 68, 0.5)';
          lineWidth = 0.6;
          isDashed = true;
        } else if (isSpoofed) {
          color = 'rgba(245, 158, 11, 0.6)';
          lineWidth = 0.8;
          isDashed = false;
        } else if (isJammedTarget) {
          color = 'rgba(234, 88, 12, 0.6)';
          lineWidth = 0.8;
          isDashed = false;
        }

        const isInspected = inspectedLinkId === link.id;

        return (
          <group key={link.id}>
            {/* Hover / Click hit-box */}
            <Line
              points={link.points}
              lineWidth={15}
              color="transparent"
              userData={{ linkId: link.id }}
              onClick={(e) => {
                e.stopPropagation();
                if (e.delta < 2) { // ensure single click not drag
                  setInspectedLinkId(link.id);
                }
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                toggleLinkKilled(link.from, link.to);
              }}
            />
            {/* Actual visual laser line */}
            <Line
              points={link.points}
              lineWidth={isInspected ? lineWidth + 0.8 : lineWidth}
              color={color}
              dashed={isDashed}
              dashScale={100000}
              gapSize={300000}
              dashSize={500000}
              transparent
              opacity={0.65}
            />

            {/* Tactical Badges on Links */}
            {link.isLinkKilled && (
              <Html position={[link.midpoint.x, link.midpoint.y, 100000]} center>
                <div className="bg-red-950/90 text-red-400 border border-red-500 rounded px-1.5 py-0.5 text-[9px] font-mono font-bold animate-pulse">
                  SEVERED
                </div>
              </Html>
            )}
            {!link.isLinkKilled && isSpoofed && (
              <Html position={[link.midpoint.x, link.midpoint.y, 100000]} center>
                <div className="bg-amber-950/90 text-amber-400 border border-amber-500 rounded px-1.5 py-0.5 text-[9px] font-mono font-bold">
                  ⚠️ TELEMETRY VARIANCE
                </div>
              </Html>
            )}
            {!link.isLinkKilled && isJammedTarget && (
              <Html position={[link.midpoint.x, link.midpoint.y, 100000]} center>
                <div className="border border-orange-500 rounded-full w-4 h-4 flex items-center justify-center animate-spin">
                  <div className="w-1 h-1 bg-orange-500 rounded-full"></div>
                </div>
              </Html>
            )}
          </group>
        );
      })}

      {/* Render Planetary Node Meshes */}
      {config?.nodes.map((planet) => {
        const pos = getPlanetPos(planet.x, planet.y);
        const baseColor = getPlanetBaseColor(planet.id);
        const isOrigin = selectedOrigin === planet.id;
        const isDest = selectedDest === planet.id;
        const isKilled = killedNodes.has(planet.id);
        const isInspected = inspectedPlanetId === planet.id;

        // Visual radius scaling
        const visualRadius = planet.radius_km * 250;

        let strokeColor = 'rgba(255,255,255,0.2)';
        if (isOrigin) strokeColor = '#00f2fe';
        else if (isDest) strokeColor = '#05ffb0';
        else if (isKilled) strokeColor = '#ef4444';
        else if (isInspected) strokeColor = '#a855f7';

        return (
          <group key={planet.id} position={pos}>
            {/* Visual Planet Sphere */}
            <mesh
              onClick={(e) => {
                e.stopPropagation();
                setInspectedPlanetId(planet.id);
                // Cycle selection logic
                if (selectedOrigin === planet.id) setSelectedOrigin(null);
                else if (selectedDest === planet.id) setSelectedDest(null);
                else if (!selectedOrigin) setSelectedOrigin(planet.id);
                else if (!selectedDest) setSelectedDest(planet.id);
                else {
                  setSelectedOrigin(planet.id);
                  setSelectedDest(null);
                }
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                toggleNodeKilled(planet.id);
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

            {/* Perimeter Glow Ring */}
            <Circle args={[visualRadius * 1.3, 64]}>
              <meshBasicMaterial
                color={strokeColor}
                wireframe
                transparent
                opacity={0.3}
              />
            </Circle>

            {/* Procedural Perimeter Tower Rings */}
            {Array.from({ length: planet.active_towers }).map((_, tIdx) => {
              const theta = Math.PI / 2 - (2 * Math.PI * tIdx) / planet.active_towers;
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
                  {planet.id}
                </span>
                {isOrigin && <span className="text-[9px] text-cyan-400 font-mono font-bold mt-0.5">ORIGIN</span>}
                {isDest && <span className="text-[9px] text-emerald-400 font-mono font-bold mt-0.5">DEST</span>}
                {isKilled && <span className="text-[9px] text-red-500 font-mono font-bold mt-0.5">OFFLINE</span>}
              </div>
            </Html>
          </group>
        );
      })}

      {/* Render Laser Packet Animation */}
      {packetPos && (
        <mesh position={packetPos}>
          <sphereGeometry args={[800000, 16, 16]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      )}

      <OrbitControls
        enableRotate={true}
        enablePan={true}
        maxPolarAngle={Math.PI / 2}
        minDistance={5000000}
        maxDistance={120000000}
        target={[32500000, 12500000, 0]}
      />
    </>
  );
}

export function StarMap() {
  const { config } = useStarGridStore();

  if (!config) {
    return (
      <div className="glass-panel w-full h-[400px] flex flex-col items-center justify-center text-center p-8">
        <div className="w-12 h-12 text-slate-500 animate-pulse mb-4 border border-solid border-slate-600 rounded-full flex items-center justify-center">
          ⚡
        </div>
        <h3 className="text-xl text-slate-400 font-medium font-display">Star Map Offline</h3>
        <p className="text-sm text-slate-500 max-w-sm mt-2">
          Initialize the universe config to scan and map the star system.
        </p>
      </div>
    );
  }

  return (
    <div className="glass-panel flex flex-col relative w-full border border-solid p-6 overflow-hidden map-container flex-grow h-full">
      <div className="bg-[#030509] rounded-lg border border-solid border-[#00f2fe]/10 overflow-hidden relative flex-grow h-[75vh]">
        <Canvas
          camera={{
            position: [32500000, 12500000, 55000000],
            far: 200000000,
            near: 10000,
          }}
        >
          <StarGridCanvas />
        </Canvas>
      </div>
    </div>
  );
}
