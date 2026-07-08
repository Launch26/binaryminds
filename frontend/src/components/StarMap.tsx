import React, { useRef, useMemo, useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Html, Circle } from '@react-three/drei';
import * as THREE from 'three';
import { useStarGridStore } from '../store/starGridStore';
import { PlanetMesh } from './PlanetMesh';
import { LinkFilament } from './LinkFilament';
import { PacketOctahedron } from './PacketOctahedron';
import { getSystemBarycenter } from '../utils/math';

const SCALE = 100000;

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
    isOrbiting,
    manualSelectMode,
  } = useStarGridStore();

  const maxVoidHop = config?.universe_metadata?.max_void_hop_distance_km ?? 50000000;

  // Deterministic color derived from planet id string (no hardcoded planet names)
  const getPlanetBaseColor = (name: string): string => {
    const palette = [
      '#5b9dff', // blue
      '#ff5b5b', // red
      '#00e5ff', // cyan
      '#d885ff', // lavender
      '#ff9b44', // orange
      '#ffd85b', // gold
      '#05ffb0', // mint
      '#ff6bdf', // pink
      '#a3e635', // lime
      '#818cf8', // indigo
    ];
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = (hash * 31 + name.charCodeAt(i)) & 0xffff;
    }
    return palette[hash % palette.length];
  };

  const getPlanetPos = (x: number, y: number): [number, number, number] => {
    return [x * SCALE, y * SCALE, 0];
  };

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

      {/* Central Glowing Sun Node */}
      {config && (() => {
        const center = getSystemBarycenter(config.nodes);
        return (
          <mesh position={[center.x * SCALE, center.y * SCALE, 0]}>
            <sphereGeometry args={[2000000, 32, 32]} />
            <meshBasicMaterial color="#ffd000" />
            <mesh>
              <sphereGeometry args={[2800000, 32, 32]} />
              <meshBasicMaterial color="#ff7700" transparent opacity={0.25} wireframe />
            </mesh>
            <pointLight distance={100000000} intensity={2.0} color="#ffd000" />
          </mesh>
        );
      })()}

      {/* Orbit guides around central Sun */}
      {isOrbiting && config?.nodes.map((node) => {
        const center = getSystemBarycenter(config.nodes);
        const dx = node.x - center.x;
        const dy = node.y - center.y;
        const r = Math.sqrt(dx * dx + dy * dy);
        if (r === 0) return null;
        return (
          <Circle
            key={`orbit-${node.id}`}
            args={[r * SCALE, 128]}
            position={[center.x * SCALE, center.y * SCALE, -50000]}
          >
            <meshBasicMaterial
              color="#00f2fe"
              wireframe
              transparent
              opacity={0.08}
            />
          </Circle>
        );
      })}

      {/* Render Interplanetary Links */}
      {links.map((link) => {
        const metrics = liveLinkMetrics[link.id];
        const isSpoofed = metrics?.trust_score !== undefined && metrics.trust_score < 0.40;
        const isJammedTarget = metrics?.targeting_risk !== undefined && metrics.targeting_risk > 0.60;

        return (
          <group key={link.id}>
            <LinkFilament
              fromNodeId={link.from}
              toNodeId={link.to}
              status={metrics?.status || 'ok'}
              isActivePath={link.isActive}
              isKilled={link.isLinkKilled}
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
        const baseColor = getPlanetBaseColor(planet.id);
        const isOrigin = selectedOrigin === planet.id;
        const isDest = selectedDest === planet.id;
        const isKilled = killedNodes.has(planet.id);
        const isInspected = inspectedPlanetId === planet.id;

        return (
          <PlanetMesh
            key={planet.id}
            planetId={planet.id}
            x={planet.x}
            y={planet.y}
            radiusKm={planet.radius_km}
            activeTowers={planet.active_towers}
            atmosphereThicknessKm={planet.atmosphere_thickness_km}
            baseColor={baseColor}
            isOrigin={isOrigin}
            isDest={isDest}
            isKilled={isKilled}
            isInspected={isInspected}
            onSelect={() => {
              setInspectedPlanetId(planet.id);
              if (manualSelectMode) {
                if (selectedOrigin === planet.id) setSelectedOrigin(null);
                else if (selectedDest === planet.id) setSelectedDest(null);
                else if (!selectedOrigin) setSelectedOrigin(planet.id);
                else if (!selectedDest) setSelectedDest(planet.id);
                else {
                  setSelectedOrigin(planet.id);
                  setSelectedDest(null);
                }
              }
            }}
            onToggleKilled={() => {
              toggleNodeKilled(planet.id);
            }}
          />
        );
      })}

      {/* Active simulation packet */}
      {packetProgress && activeRoute && config && (() => {
        const { currentHopIndex, progress } = packetProgress;
        const fromId = activeRoute.path[currentHopIndex];
        const toId = activeRoute.path[currentHopIndex + 1];
        if (!fromId || !toId) return null;
        return (
          <PacketOctahedron
            fromNodeId={fromId}
            toNodeId={toId}
            cipher="AES-256"
            progressOverride={progress}
          />
        );
      })()}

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
  const {
    config,
    isOrbiting,
    setIsOrbiting,
    transmissionLogs,
    inspectedPlanetId,
    selectedOrigin,
    selectedDest,
    killedNodes,
  } = useStarGridStore();

  // Scroll bottom-right logs container to bottom on new log additions
  const logContainerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [transmissionLogs]);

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
      {/* Absolute HUD toggle for Orbit vs Tactical */}
      <div className="absolute top-8 left-8 z-10 flex gap-2">
        <button
          onClick={() => setIsOrbiting(!isOrbiting)}
          className={`font-mono text-[9px] uppercase font-bold tracking-wider px-2.5 py-1.5 rounded border transition-all ${
            isOrbiting
              ? 'bg-cyan-500/20 border-cyan-500 text-cyan-300 shadow-[0_0_10px_rgba(0,242,254,0.3)]'
              : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
          }`}
        >
          {isOrbiting ? '● Orbit in Motion' : '○ Tactical Alignment'}
        </button>
      </div>

      {/* Absolute HUD Top-Left Card: Selected planet info card */}
      {inspectedPlanetId && config && (() => {
        const planet = config.nodes.find(n => n.id === inspectedPlanetId);
        if (!planet) return null;
        const isOrigin = selectedOrigin === planet.id;
        const isDest = selectedDest === planet.id;
        const isKilled = killedNodes.has(planet.id);

        let statusText = 'NOMINAL';
        let statusColor = 'text-emerald-400';
        if (isKilled) {
          statusText = 'OFFLINE';
          statusColor = 'text-red-500 animate-pulse';
        } else if (isOrigin) {
          statusText = 'ORIGIN';
          statusColor = 'text-cyan-400';
        } else if (isDest) {
          statusText = 'DESTINATION';
          statusColor = 'text-emerald-400';
        }

        return (
          <div className="absolute top-20 left-8 z-10 w-64 bg-slate-950/85 border border-[#00f2fe]/20 rounded-lg p-3 font-mono text-xs text-slate-300 shadow-[0_0_15px_rgba(0,242,254,0.15)]">
            <h4 className="font-bold text-white text-sm uppercase tracking-wider mb-2 border-b border-slate-800 pb-1 flex justify-between">
              <span>{planet.id}</span>
              <span className={`text-xs ${statusColor}`}>{statusText}</span>
            </h4>
            <div className="flex flex-col gap-1 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-500">Towers:</span>
                <span className="text-white font-bold">{planet.active_towers} / 16</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Radius:</span>
                <span className="text-white">{planet.radius_km.toLocaleString()} km</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Atmosphere:</span>
                <span className="text-slate-300">{planet.atmosphere_thickness_km} km</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Codex:</span>
                <span className="text-purple-400 font-bold">Base {planet.codex}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Refraction Index:</span>
                <span className="text-slate-300">{planet.refraction_index.toFixed(4)}</span>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Absolute HUD Bottom-Right Card: Live transmission log */}
      <div className="absolute bottom-8 right-8 z-10 w-96 bg-slate-950/85 border border-[#00f2fe]/20 rounded-lg p-3 font-mono text-[9px] text-cyan-400 shadow-[0_0_15px_rgba(0,242,254,0.1)] flex flex-col gap-1.5">
        <div className="flex justify-between items-center border-b border-slate-800 pb-1 flex-shrink-0">
          <span className="uppercase font-bold tracking-wider text-white">Routing Telemetry</span>
          <span className={`text-[8px] uppercase ${transmissionLogs.length > 0 ? 'text-cyan-500 animate-pulse' : 'text-slate-600'}`}>● {transmissionLogs.length > 0 ? 'LIVE' : 'IDLE'}</span>
        </div>
        <div ref={logContainerRef} className="h-28 overflow-y-auto flex flex-col gap-1 scroll-smooth">
          {transmissionLogs.length === 0 ? (
            <span className="text-slate-600 italic">Awaiting packet dispatch...</span>
          ) : (
            transmissionLogs.map((log, idx) => (
              <div key={idx} className="border-b border-slate-900 pb-0.5 whitespace-nowrap overflow-x-hidden text-ellipsis">
                {log}
              </div>
            ))
          )}
        </div>
      </div>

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
