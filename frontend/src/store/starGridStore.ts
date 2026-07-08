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
  pendingConfig: UniverseConfig | null; // imported via JSON but not yet activated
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
  isOrbiting: boolean;
  transmissionLogs: string[];
  manualSelectMode: boolean; // when false, planet clicks only inspect; when true, clicks set origin/dest

  // Actions
  setConfig: (config: UniverseConfig | null) => void;
  setPendingConfig: (config: UniverseConfig | null) => void;
  activatePendingConfig: () => Promise<void>;
  setSelectedOrigin: (id: string | null) => void;
  setSelectedDest: (id: string | null) => void;
  setNlpQuery: (query: string) => void;
  setPayloadText: (text: string) => void;
  setInspectedPlanetId: (id: string | null) => void;
  setInspectedLinkId: (id: string | null) => void;
  setManualSelectMode: (val: boolean) => void;
  addLog: (text: string, type?: LogMessage['type']) => void;
  setLogs: (logs: LogMessage[]) => void;
  setIsOrbiting: (val: boolean) => void;
  addTransmissionLog: (log: string) => void;
  toggleNodeKilled: (id: string) => Promise<void>;
  toggleLinkKilled: (from: string, to: string) => Promise<void>;
  initializeUniverse: () => Promise<void>;
  resetUniverse: () => Promise<void>;
  repairAll: () => Promise<void>;
  runSimulation: (payloadText: string) => Promise<void>;
  calculateActiveRoute: (payloadText: string) => Promise<void>;
  updateLiveState: () => Promise<void>;
}

export const useStarGridStore = create<StarGridState>((set, get) => ({
  config: null,
  pendingConfig: null,
  selectedOrigin: null,
  selectedDest: null,
  nlpQuery: '',
  payloadText: '',
  activeRoute: null,
  isSimulating: false,
  packetProgress: null,
  logs: [
    { text: "=== RELIC RING CORE PROTOCOL CONSOLE ===", type: "info" },
    { text: "Initialize the universe to begin routing.", type: "plain" },
  ],
  inspectedPlanetId: null,
  inspectedLinkId: null,
  killedNodes: new Set<string>(),
  killedLinks: new Set<string>(),
  liveLinkMetrics: {},
  isOrbiting: true,
  transmissionLogs: [],
  manualSelectMode: false,

  setConfig: (config) => set({ config }),

  setPendingConfig: (pendingConfig) => {
    set({ pendingConfig });
    get().addLog('[IMPORT] Universe config loaded. Press ▶ Activate to apply.', 'info');
  },

  activatePendingConfig: async () => {
    const { pendingConfig } = get();
    if (!pendingConfig) {
      get().addLog('[IMPORT ERROR] No pending config to activate.', 'error');
      return;
    }
    try {
      get().addLog('[IMPORT] Pushing universe config to backend...', 'plain');
      const res = await api.updateUniverse(pendingConfig);
      const newConfig: UniverseConfig = {
        universe_metadata: res.metadata,
        nodes: res.nodes,
      };
      set({
        config: newConfig,
        pendingConfig: null,
        killedNodes: new Set(),
        killedLinks: new Set(),
        selectedOrigin: null,
        selectedDest: null,
        activeRoute: null,
        inspectedPlanetId: res.nodes[0]?.id || null,
      });
      get().addLog('[IMPORT] Universe config activated successfully.', 'success');
    } catch (err: any) {
      // If backend update endpoint unavailable, apply locally
      set({
        config: pendingConfig,
        pendingConfig: null,
        killedNodes: new Set(),
        killedLinks: new Set(),
        selectedOrigin: null,
        selectedDest: null,
        activeRoute: null,
        inspectedPlanetId: pendingConfig.nodes[0]?.id || null,
      });
      get().addLog('[IMPORT] Config activated locally (backend sync unavailable).', 'warning');
    }
  },
  setSelectedOrigin: (id) => set({ selectedOrigin: id, inspectedPlanetId: id }),
  setSelectedDest: (id) => set({ selectedDest: id }),
  setNlpQuery: (query) => set({ nlpQuery: query }),
  setPayloadText: (text) => set({ payloadText: text }),
  setInspectedPlanetId: (id) => set({ inspectedPlanetId: id, inspectedLinkId: null }),
  setInspectedLinkId: (id) => set({ inspectedLinkId: id, inspectedPlanetId: null }),
  setManualSelectMode: (val) => set({ manualSelectMode: val }),
  addLog: (text, type = 'plain') => set((state) => ({ logs: [...state.logs, { text, type }] })),
  setLogs: (logs) => set({ logs }),
  setIsOrbiting: (val) => set({ isOrbiting: val }),
  addTransmissionLog: (log) => set((state) => {
    const next = [...state.transmissionLogs, log];
    if (next.length > 20) next.shift(); // keep last 20 entries
    return { transmissionLogs: next };
  }),
  initializeUniverse: async () => {
    try {
      get().addLog('Connecting to tactical star grid backend...', 'plain');
      const res = await api.initializeUniverse();
      
      const newConfig: UniverseConfig = {
        universe_metadata: res.metadata,
        nodes: res.nodes,
      };

      set({
        config: newConfig,
        killedNodes: new Set(),
        killedLinks: new Set(),
        selectedOrigin: null,
        selectedDest: null,
        activeRoute: null,
        inspectedPlanetId: res.nodes[0]?.id || null,
      });
      get().addLog('System initialized. Core Zeta-26 configuration loaded.', 'success');
      get().addLog('Ready to route laser packets across star system legacy grid.', 'plain');
    } catch (err: any) {
      get().addLog('[INIT ERROR] FAILED TO INITIALIZE UNIVERSE: ' + err.message, 'error');
    }
  },

  resetUniverse: async () => {
    // Per docs: Reset only clears the simulation state (killed nodes/links).
    // It does NOT reload or change the universe config.
    try {
      await api.resetSimulation();
      set({
        killedNodes: new Set(),
        killedLinks: new Set(),
        selectedOrigin: null,
        selectedDest: null,
        inspectedPlanetId: null,
        inspectedLinkId: null,
        activeRoute: null,
        packetProgress: null,
        isSimulating: false,
      });
      set({
        logs: [
          { text: "=== RELIC RING CORE PROTOCOL CONSOLE ===", type: "info" },
          { text: "Simulation state cleared. Universe config unchanged.", type: "success" },
          { text: !get().config ? "No universe loaded. Import a config to begin." : `Universe active: ${get().config!.nodes.length} nodes ready.`, type: "plain" },
        ]
      });
    } catch (err: any) {
      // Even if backend reset fails, clear frontend state
      set({
        killedNodes: new Set(),
        killedLinks: new Set(),
        selectedOrigin: null,
        selectedDest: null,
        activeRoute: null,
        packetProgress: null,
        isSimulating: false,
      });
      get().addLog(`[RESET] Simulation state cleared locally. (${err.message})`, 'warning');
    }
  },

  repairAll: async () => {
    const { payloadText } = get();
    try {
      await api.resetSimulation();
      set({ killedNodes: new Set(), killedLinks: new Set() });
      get().addLog('[CHAOS ENG] All systems repaired. Entire grid is nominal.', 'success');
      await get().calculateActiveRoute(payloadText);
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
      await get().calculateActiveRoute(get().payloadText);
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
        get().addLog(`[CHAOS ENG] Link ${from} â†” ${to} restored. Signal path online.`, 'info');
      } else {
        get().addLog(`[CHAOS ENG] ALERT: Link ${from} â†” ${to} SEVERED. Rerouting...`, 'error');
      }
      await get().calculateActiveRoute(get().payloadText);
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
    // Real backend polling will populate link metrics when Phase 2 ML API is available.
    // No random/mock metric generation — metrics remain empty until backend provides them.
    set({ liveLinkMetrics: {} });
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
          get().addLog(`  â–¶ [DEC] Received in Base ${destNode.codex}: [${encodedArray.join(', ')}]`, 'purple');
          get().addLog(`  â–¶ [DEC] Decoded successfully to ASCII: "${payloadText}"`, 'success');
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
          get().addLog(`[PLANET ${currentPlanetId}] Internal Transit: Local Ingress â†’ Egress Tower ${towerA}`, 'plain');
          get().addLog(`  â–¶ Subsurface fiber propagation: (+${originFiber.toFixed(3)} ms)`, 'plain');
          get().addLog(`  â–¶ Tower switching delay: (+${originTower.toFixed(3)} ms)`, 'plain');
          get().addLog(`  âœ“ Node transit latency (Tp): ${originTotal.toFixed(3)} ms`, 'warning');
        } else {
          const relayFiber = lb.fiber_exit_ms;
          const relayTower = lb.src_tower_delay_ms || 0.0;
          const relayTotal = relayFiber + relayTower;
          get().addLog(`[PLANET ${currentPlanetId}] Internal Transit: ${srcIngressLabel} â†’ Egress Tower ${towerA}`, 'plain');
          get().addLog(`  â–¶ Subsurface fiber ring transit: (+${relayFiber.toFixed(3)} ms)`, 'plain');
          get().addLog(`  â–¶ Tower switching delay: (+${relayTower.toFixed(3)} ms)`, 'plain');
          get().addLog(`  âœ“ Node transit latency (Tp): ${relayTotal.toFixed(3)} ms`, 'warning');
        }

        const encodedPayload = encodeToBaseX(payloadText, nextPlanet.codex);
        const binStream      = serializeToBinaryStream(payloadText, nextPlanet.codex);
        const binPreview     = binStream.length > 40 ? binStream.slice(0, 40) + '...' : binStream;

        get().addLog(`\n[HOP ${hopIdx + 1}] ${currentPlanetId} (Tower ${towerA}) â†’ ${nextPlanetId} (Tower ${towerB})`, 'plain');
        get().addLog(`  â–¶ [ENC] Translate payload (ASCII â†’ Base ${nextPlanet.codex}): [${encodedPayload.join(', ')}]`, 'purple');
        get().addLog(`  â–¶ [BIN] Serialized binary stream for laser TX: ${binPreview}`, 'info');
        get().addLog(`  â–¶ [SPACE] Egress atmosphere at ${currentPlanetId}  (+${lb.atmosphere_exit_ms.toFixed(3)} ms)`, 'info');
        get().addLog(`  â–¶ [SPACE] Void laser transit: ${hopInfo.void_distance_km.toLocaleString()} km  (+${lb.void_ms.toFixed(3)} ms)`, 'info');

        let p = 0;
        const duration    = 1000;
        const intervalTime = 30;
        const steps = duration / intervalTime;
        const delta = 1 / steps;

        const progressInterval = setInterval(() => {
          p += delta;
          if (p >= 1) {
            clearInterval(progressInterval);
            get().addLog(`  â–¶ [SPACE] Ingress atmosphere at ${nextPlanetId} (+${lb.atmosphere_entry_ms.toFixed(3)} ms)`, 'info');
            get().addLog(`  âœ“ Void hop latency (Tv): ${(lb.void_ms + lb.atmosphere_exit_ms + lb.atmosphere_entry_ms).toFixed(3)} ms`, 'warning');
            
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

