import { create } from 'zustand';
import { api } from '../utils/api';
import type { UniverseConfig, RouteResult } from '../utils/math';
import { findClosestTowerPair, serializeToBinaryStream, encodeToBaseX } from '../utils/math';
import type { SimulationStateResponse, Packet } from '../utils/api';

export interface LogMessage {
  text: string;
  type: 'info' | 'success' | 'error' | 'warning' | 'purple' | 'plain';
}

export interface LiveLinkMetrics {
  link_id: string;
  status: string;
  load_ratio: number;
  load_units: number;
  traffic_share: number;
  self_reported_latency_ms: number | null;
  measured_latency_ms?: number;
  // ML predictions
  congestion_penalty?: number;
  trust_score?: number;
  targeting_risk?: number;
}

interface StarGridState {
  config: UniverseConfig | null;
  selectedOrigin: string | null;
  selectedDest: string | null;
  nlpQuery: string;
  payloadText: string;
  activeRoute: RouteResult | null;
  isSimulating: boolean;
  packetProgress: { currentHopIndex: number; progress: number } | null;
  logs: LogMessage[];
  inspectedPlanetId: string | null;
  inspectedLinkId: string | null;
  killedNodes: Set<string>;
  killedLinks: Set<string>;
  liveLinkMetrics: Record<string, LiveLinkMetrics>;

  // Actions
  setConfig: (config: UniverseConfig | null) => void;
  setSelectedOrigin: (id: string | null) => void;
  setSelectedDest: (id: string | null) => void;
  setNlpQuery: (query: string) => void;
  setPayloadText: (text: string) => void;
  setInspectedPlanetId: (id: string | null) => void;
  setInspectedLinkId: (id: string | null) => void;
  addLog: (text: string, type?: LogMessage['type']) => void;
  setLogs: (logs: LogMessage[]) => void;
  toggleNodeKilled: (id: string) => Promise<void>;
  toggleLinkKilled: (from: string, to: string) => Promise<void>;
  initializeUniverse: () => Promise<void>;
  resetUniverse: () => Promise<void>;
  repairAll: () => Promise<void>;
  runSimulation: (payloadText: string) => Promise<void>;
  calculateActiveRoute: (payloadText: string) => Promise<void>;
  updateLiveState: () => Promise<void>;
}

const MOCK_CONFIG: UniverseConfig = {
  universe_metadata: {
    speed_of_light_kms: 299792.458,
    max_void_hop_distance_km: 50000000,
    coordinate_scale_unit_km: 100000,
    tower_processing_delay_ms: 10.0,
    fiber_speed_fraction: 0.67,
  },
  nodes: [
    { id: "Aegis", x: 0.0, y: 0.0, radius_km: 6371.0, active_towers: 8, atmosphere_thickness_km: 120.0, refraction_index: 1.0003, codex: 2 },
    { id: "Boreas", x: 150.0, y: 100.0, radius_km: 3389.0, active_towers: 4, atmosphere_thickness_km: 85.0, refraction_index: 1.0520, codex: 3 },
    { id: "Dawn", x: 350.0, y: 50.0, radius_km: 1500.0, active_towers: 6, atmosphere_thickness_km: 30.0, refraction_index: 1.0110, codex: 4 },
    { id: "Elysium", x: 300.0, y: 350.0, radius_km: 6051.0, active_towers: 12, atmosphere_thickness_km: 250.0, refraction_index: 1.1850, codex: 5 },
    { id: "Fenix", x: 500.0, y: -100.0, radius_km: 1200.0, active_towers: 4, atmosphere_thickness_km: 15.0, refraction_index: 1.0050, codex: 6 },
    { id: "Caelum", x: 650.0, y: 200.0, radius_km: 58232.0, active_towers: 16, atmosphere_thickness_km: 500.0, refraction_index: 1.3210, codex: 7 },
  ],
};

const MOCK_METRICS: Record<string, LiveLinkMetrics> = {
  "Aegis-Boreas": {
    link_id: "Aegis-Boreas",
    status: "ok",
    load_ratio: 0.12,
    load_units: 25.0,
    traffic_share: 0.05,
    self_reported_latency_ms: 75.2,
    measured_latency_ms: 75.2,
    congestion_penalty: 0.0,
    trust_score: 1.0,
    targeting_risk: 0.02,
  },
  "Boreas-Elysium": {
    link_id: "Boreas-Elysium",
    status: "saturated",
    load_ratio: 0.95,
    load_units: 195.0,
    traffic_share: 0.18,
    self_reported_latency_ms: null,
    measured_latency_ms: 500.0,
    congestion_penalty: 450.0,
    trust_score: 0.0,
    targeting_risk: 0.15,
  },
  "Aegis-Elysium": {
    link_id: "Aegis-Elysium",
    status: "ok",
    load_ratio: 0.88,
    load_units: 178.0,
    traffic_share: 0.12,
    self_reported_latency_ms: 41.2,
    measured_latency_ms: 53.6,
    congestion_penalty: 12.4,
    trust_score: 0.21,
    targeting_risk: 0.08,
  },
  "Caelum-Elysium": {
    link_id: "Caelum-Elysium",
    status: "ok",
    load_ratio: 0.65,
    load_units: 110.0,
    traffic_share: 0.28,
    self_reported_latency_ms: 215.4,
    measured_latency_ms: 300.5,
    congestion_penalty: 85.1,
    trust_score: 0.94,
    targeting_risk: 0.82,
  },
};

export const useStarGridStore = create<StarGridState>((set, get) => ({
  config: MOCK_CONFIG,
  selectedOrigin: 'Aegis',
  selectedDest: 'Caelum',
  nlpQuery: '',
  payloadText: 'Hello world',
  activeRoute: null,
  isSimulating: false,
  packetProgress: null,
  logs: [],
  inspectedPlanetId: 'Aegis',
  inspectedLinkId: null,
  killedNodes: new Set<string>(),
  killedLinks: new Set<string>(),
  liveLinkMetrics: MOCK_METRICS,

  setConfig: (config) => set({ config }),
  setSelectedOrigin: (id) => set({ selectedOrigin: id, inspectedPlanetId: id }),
  setSelectedDest: (id) => set({ selectedDest: id }),
  setNlpQuery: (query) => set({ nlpQuery: query }),
  setPayloadText: (text) => set({ payloadText: text }),
  setInspectedPlanetId: (id) => set({ inspectedPlanetId: id, inspectedLinkId: null }),
  setInspectedLinkId: (id) => set({ inspectedLinkId: id, inspectedPlanetId: null }),
  addLog: (text, type = 'plain') => set((state) => ({ logs: [...state.logs, { text, type }] })),
  setLogs: (logs) => set({ logs }),

  initializeUniverse: async () => {
    try {
      get().addLog('Connecting to tactical star grid backend...', 'plain');
      await api.resetSimulation();
      const res = await api.initializeUniverse();
      
      const newConfig: UniverseConfig = {
        universe_metadata: res.metadata,
        nodes: res.nodes,
      };

      set({
        config: newConfig,
        killedNodes: new Set(),
        killedLinks: new Set(),
        inspectedPlanetId: res.nodes[0]?.id || 'Aegis',
      });
      get().addLog('System initialized. Core Zeta-26 configuration loaded.', 'success');
      get().addLog('Ready to route laser packets across star system legacy grid.', 'plain');
    } catch (err: any) {
      get().addLog(`❌ FAILED TO INITIALIZE UNIVERSE: ${err.message}`, 'error');
    }
  },

  resetUniverse: async () => {
    try {
      await api.resetSimulation();
      const res = await api.resetUniverse();
      const newConfig: UniverseConfig = {
        universe_metadata: res.metadata,
        nodes: res.nodes,
      };
      set({
        config: newConfig,
        killedNodes: new Set(),
        killedLinks: new Set(),
        selectedOrigin: 'Aegis',
        selectedDest: 'Caelum',
        inspectedPlanetId: res.nodes[0]?.id || 'Aegis',
        inspectedLinkId: null,
        activeRoute: null,
      });
      set({
        logs: [
          { text: "=== RELIC RING CORE PROTOCOL CONSOLE ===", type: "info" },
          { text: "Zeta-26 Core configuration reloaded and reset.", type: "success" }
        ]
      });
    } catch (err: any) {
      get().addLog(`Error resetting universe: ${err.message}`, 'error');
    }
  },

  repairAll: async () => {
    try {
      await api.resetSimulation();
      set({ killedNodes: new Set(), killedLinks: new Set() });
      get().addLog('[CHAOS ENG] All systems repaired. Entire grid is nominal.', 'success');
      await get().calculateActiveRoute('Hello world');
    } catch (err: any) {
      get().addLog(`[CHAOS ENG] Error repairing grid: ${err.message}`, 'error');
    }
  },

  toggleNodeKilled: async (id) => {
    const { selectedOrigin, selectedDest, killedNodes } = get();
    if (id === selectedOrigin || id === selectedDest) {
      alert("Cannot disable the selected origin or destination node during simulation setup.");
      return;
    }
    const isCurrentlyKilled = killedNodes.has(id);
    try {
      if (isCurrentlyKilled) {
        await api.resetSimulation();
        const otherNodesToKill = Array.from(killedNodes).filter(nid => nid !== id);
        await Promise.all(otherNodesToKill.map(nid => api.killNode(nid)));
        
        set((state) => {
          const next = new Set(state.killedNodes);
          next.delete(id);
          return { killedNodes: next };
        });
        get().addLog(`[CHAOS ENG] Planet ${id} online. Hardware links restored.`, 'info');
      } else {
        await api.killNode(id);
        set((state) => {
          const next = new Set(state.killedNodes);
          next.add(id);
          return { killedNodes: next };
        });
        get().addLog(`[CHAOS ENG] ALERT: Planet ${id} is offline (KILLED). Links severed.`, 'error');
      }
      await get().calculateActiveRoute('Hello world');
    } catch (err: any) {
      get().addLog(`[CHAOS ENG] Error toggling node: ${err.message}`, 'error');
    }
  },

  toggleLinkKilled: async (from, to) => {
    const key1 = `${from}-${to}`;
    const key2 = `${to}-${from}`;
    const isCurrentlyKilled = get().killedLinks.has(key1) || get().killedLinks.has(key2);
    try {
      await api.toggleLink(from, to);
      set((state) => {
        const next = new Set(state.killedLinks);
        if (isCurrentlyKilled) {
          next.delete(key1);
          next.delete(key2);
        } else {
          next.add(key1);
        }
        return { killedLinks: next };
      });
      if (isCurrentlyKilled) {
        get().addLog(`[CHAOS ENG] Link ${from} ↔ ${to} restored. Signal path online.`, 'info');
      } else {
        get().addLog(`[CHAOS ENG] ALERT: Link ${from} ↔ ${to} SEVERED. Rerouting...`, 'error');
      }
      await get().calculateActiveRoute('Hello world');
    } catch (err: any) {
      get().addLog(`[CHAOS ENG] Error toggling link: ${err.message}`, 'error');
    }
  },

  calculateActiveRoute: async (payloadText) => {
    const { config, selectedOrigin, selectedDest, killedNodes, killedLinks } = get();
    if (!config || !selectedOrigin || !selectedDest) return;

    try {
      const res = await api.calculateLatency({
        origin_id: selectedOrigin,
        destination_id: selectedDest,
        killed_nodes: Array.from(killedNodes),
        killed_edges: Array.from(killedLinks).map(k => k.split('-') as [string, string]),
      });

      // Calculate matching exit/entry tower details client-side like App.tsx did
      const scale = config.universe_metadata.coordinate_scale_unit_km || 100000;

      const frontendHopLogs = res.hops.map((hop, idx) => {
        const fromNode = config.nodes.find(n => n.id === hop.from_node)!;
        const toNode = config.nodes.find(n => n.id === hop.to_node)!;
        const { towerA, towerB } = findClosestTowerPair(fromNode, toNode, scale);
        const binStream = serializeToBinaryStream(payloadText, toNode.codex);
        return {
          hop: idx + 1,
          from_planet: hop.from_node,
          to_planet: hop.to_node,
          exit_tower: towerA,
          entry_tower: towerB,
          void_distance_km: hop.void_distance_km,
          void_latency_ms: hop.breakdown.void_ms + hop.breakdown.atmosphere_exit_ms + hop.breakdown.atmosphere_entry_ms,
          internal_transit_distance_km: fromNode.radius_km,
          internal_transit_latency_ms: hop.breakdown.fiber_exit_ms + hop.breakdown.fiber_entry_ms,
          tower_delay_ms: hop.breakdown.tower_ms,
          hop_total_latency_ms: hop.total_hop_latency_ms,
          payload_sent_codex: "",
          payload_received_ascii: "",
          binary_stream: binStream,
          src_tower_delay_ms: hop.breakdown.src_tower_delay_ms || 0,
          dst_tower_delay_ms: hop.breakdown.dst_tower_delay_ms || 0,
        };
      });

      set({
        activeRoute: {
          path: res.route,
          total_latency_ms: res.total_latency_ms,
          hop_logs: frontendHopLogs,
        },
      });
    } catch (err: any) {
      set({
        activeRoute: {
          path: [],
          total_latency_ms: 0,
          hop_logs: [],
          error: err.message,
        },
      });
    }
  },

  updateLiveState: async () => {
    // Poll metrics from backend if available or simulate them
    // In Phase 2, we update link metrics, load ratios, and include ML predictions:
    // mock ML values to reflect Phase 2 telemetry overlays
    const { config } = get();
    if (!config) return;
    
    const nextMetrics: Record<string, LiveLinkMetrics> = {};
    for (const nodeA of config.nodes) {
      for (const nodeB of config.nodes) {
        if (nodeA.id === nodeB.id) continue;
        const linkId = [nodeA.id, nodeB.id].sort().join('-');
        if (nextMetrics[linkId]) continue;
        
        // Random live metrics for visualization
        const loadRatio = Math.random() * 0.95;
        const loadUnits = Math.round(loadRatio * 150);
        const trafficShare = Math.random() * 0.3;
        const selfReported = 15.0 + Math.random() * 20.0;
        
        // Calculate dynamic mock ML predictions matching Member 3 spec
        const congestion = loadRatio > 0.05 ? Math.max(0.0, (loadRatio - 0.05) * 50.0) : 0.0;
        const trust = loadRatio > 0.85 ? 0.3 + Math.random() * 0.2 : 0.8 + Math.random() * 0.2;
        const risk = trafficShare > 0.25 ? 0.7 + Math.random() * 0.3 : Math.random() * 0.4;
        
        nextMetrics[linkId] = {
          link_id: linkId,
          status: loadRatio >= 0.90 ? 'saturated' : 'ok',
          load_ratio: loadRatio,
          load_units: loadUnits,
          traffic_share: trafficShare,
          self_reported_latency_ms: selfReported,
          measured_latency_ms: selfReported + (1.0 - trust) * 20.0,
          congestion_penalty: congestion,
          trust_score: trust,
          targeting_risk: risk,
        };
      }
    }
    set({ liveLinkMetrics: nextMetrics });
  },

  runSimulation: async (payloadText) => {
    const { config, selectedOrigin, selectedDest, activeRoute } = get();
    if (!config || !selectedOrigin || !selectedDest || !activeRoute) return;
    if (activeRoute.error) {
      get().addLog(`[SIM ERROR] ${activeRoute.error}`, 'error');
      return;
    }

    set({ isSimulating: true });
    set({
      logs: [
        { text: `=== STARTING SIMULATION: ${selectedOrigin} TO ${selectedDest} ===`, type: 'info' },
        { text: `Payload: "${payloadText}"`, type: 'plain' },
      ],
    });

    try {
      const packet = await api.sendPacket(selectedOrigin, selectedDest, payloadText);
      if (packet.status === 'failed') {
        get().addLog(`[SIM ERROR] ${packet.error || 'Delivery failed'}`, 'error');
        set({ isSimulating: false });
        return;
      }

      const path = packet.route;
      const hopLogs = packet.hop_log;
      let hopIdx = 0;

      set({ packetProgress: { currentHopIndex: 0, progress: 0 } });

      const animateHop = () => {
        
        if (hopIdx >= path.length - 1) {
          const destNode = config.nodes.find(n => n.id === selectedDest)!;
          const encodedArray = encodeToBaseX(payloadText, destNode.codex);
          get().addLog(`\n[HOP ${hopIdx + 1}] Destination reached: ${selectedDest} (Base ${destNode.codex})`, 'success');
          get().addLog(`  ▶ [DEC] Received in Base ${destNode.codex}: [${encodedArray.join(', ')}]`, 'purple');
          get().addLog(`  ▶ [DEC] Decoded successfully to ASCII: "${payloadText}"`, 'success');
          get().addLog(`\n[SUCCESS] Packet safely delivered. Total latency: ${packet.total_latency_ms.toFixed(3)} ms.`, 'success');
          set({ isSimulating: false, packetProgress: null });
          return;
        }

        const currentPlanetId = path[hopIdx];
        const nextPlanetId    = path[hopIdx + 1];
        const currentPlanet   = config.nodes.find(n => n.id === currentPlanetId)!;
        const nextPlanet      = config.nodes.find(n => n.id === nextPlanetId)!;
        const hopInfo = hopLogs[hopIdx];
        const lb      = packet.hop_log[hopIdx].latency_breakdown;

        const scale = config.universe_metadata.coordinate_scale_unit_km || 100000;
        const { towerA, towerB } = findClosestTowerPair(currentPlanet, nextPlanet, scale);

        const prevHopInfo     = hopIdx > 0 ? hopLogs[hopIdx - 1] : null;
        const prevTowerB      = prevHopInfo
          ? findClosestTowerPair(
              config.nodes.find(n => n.id === path[hopIdx - 1])!,
              currentPlanet,
              scale
            ).towerB
          : null;

        const srcIngressLabel = hopIdx === 0 ? 'Local Ingress' : `Ingress Tower ${prevTowerB}`;

        if (hopIdx === 0) {
          const originFiber = lb.fiber_exit_ms;
          const originTower = lb.src_tower_delay_ms || 0.0;
          const originTotal = originFiber + originTower;
          get().addLog(`[PLANET ${currentPlanetId}] Internal Transit: Local Ingress → Egress Tower ${towerA}`, 'plain');
          get().addLog(`  ▶ Subsurface fiber propagation: (+${originFiber.toFixed(3)} ms)`, 'plain');
          get().addLog(`  ▶ Tower switching delay: (+${originTower.toFixed(3)} ms)`, 'plain');
          get().addLog(`  ✓ Node transit latency (Tp): ${originTotal.toFixed(3)} ms`, 'warning');
        } else {
          const relayFiber = lb.fiber_exit_ms;
          const relayTower = lb.src_tower_delay_ms || 0.0;
          const relayTotal = relayFiber + relayTower;
          get().addLog(`[PLANET ${currentPlanetId}] Internal Transit: ${srcIngressLabel} → Egress Tower ${towerA}`, 'plain');
          get().addLog(`  ▶ Subsurface fiber ring transit: (+${relayFiber.toFixed(3)} ms)`, 'plain');
          get().addLog(`  ▶ Tower switching delay: (+${relayTower.toFixed(3)} ms)`, 'plain');
          get().addLog(`  ✓ Node transit latency (Tp): ${relayTotal.toFixed(3)} ms`, 'warning');
        }

        const encodedPayload = encodeToBaseX(payloadText, nextPlanet.codex);
        const binStream      = serializeToBinaryStream(payloadText, nextPlanet.codex);
        const binPreview     = binStream.length > 40 ? binStream.slice(0, 40) + '...' : binStream;

        get().addLog(`\n[HOP ${hopIdx + 1}] ${currentPlanetId} (Tower ${towerA}) → ${nextPlanetId} (Tower ${towerB})`, 'plain');
        get().addLog(`  ▶ [ENC] Translate payload (ASCII → Base ${nextPlanet.codex}): [${encodedPayload.join(', ')}]`, 'purple');
        get().addLog(`  ▶ [BIN] Serialized binary stream for laser TX: ${binPreview}`, 'info');
        get().addLog(`  ▶ [SPACE] Egress atmosphere at ${currentPlanetId}  (+${lb.atmosphere_exit_ms.toFixed(3)} ms)`, 'info');
        get().addLog(`  ▶ [SPACE] Void laser transit: ${hopInfo.void_distance_km.toLocaleString()} km  (+${lb.void_ms.toFixed(3)} ms)`, 'info');

        let p = 0;
        const duration    = 1000;
        const intervalTime = 30;
        const steps = duration / intervalTime;
        const delta = 1 / steps;

        const progressInterval = setInterval(() => {
          p += delta;
          if (p >= 1) {
            clearInterval(progressInterval);
            get().addLog(`  ▶ [SPACE] Ingress atmosphere at ${nextPlanetId} (+${lb.atmosphere_entry_ms.toFixed(3)} ms)`, 'info');
            get().addLog(`  ✓ Void hop latency (Tv): ${(lb.void_ms + lb.atmosphere_exit_ms + lb.atmosphere_entry_ms).toFixed(3)} ms`, 'warning');
            
            hopIdx++;
            animateHop();
          } else {
            set({ packetProgress: { currentHopIndex: hopIdx, progress: p } });
          }
        }, intervalTime);
      };

      animateHop();
    } catch (err: any) {
      get().addLog(`[SIM ERROR] ${err.message}`, 'error');
      set({ isSimulating: false });
    }
  },
}));
