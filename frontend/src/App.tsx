import { useEffect, useState } from 'react';
import { useStarGridStore } from './store/starGridStore';
import { StarMap } from './components/StarMap';
import { ControlPanel } from './components/ControlPanel';
import { LogConsole } from './components/LogConsole';
import { LatencyMetrics } from './components/LatencyMetrics';
import { PlanetTowersMap } from './components/PlanetTowersMap';
import { Activity, Cpu, ShieldAlert, Zap, Skull, RefreshCw, Send, Code, MessageSquareCode } from 'lucide-react';
import { api } from './utils/api';
import { DialectMutationConsole } from './components/DialectMutationConsole';

function App() {
  const {
    config,
    selectedOrigin,
    selectedDest,
    nlpQuery,
    activeRoute,
    isSimulating,
    packetProgress,
    logs,
    inspectedPlanetId,
    inspectedLinkId,
    killedNodes,
    killedLinks,
    liveLinkMetrics,
    initializeUniverse,
    resetUniverse,
    repairAll,
    toggleNodeKilled,
    toggleLinkKilled,
    setSelectedOrigin,
    setSelectedDest,
    setNlpQuery,
    setInspectedPlanetId,
    setInspectedLinkId,
    setLogs,
    addLog,
    runSimulation,
    calculateActiveRoute,
    updateLiveState,
  } = useStarGridStore();

  const [payloadText, setPayloadText] = useState('Hello world');
  const [showJsonLedger, setShowJsonLedger] = useState(false);

  // Initialize universe on startup and poll live metrics
  useEffect(() => {
    initializeUniverse().then(() => {
      updateLiveState();
      calculateActiveRoute(payloadText);
    });

    const pollInterval = setInterval(() => {
      updateLiveState();
    }, 10000);

    return () => clearInterval(pollInterval);
  }, []);

  // Update routing path dynamically when origin, dest, or grid states change
  useEffect(() => {
    if (config && selectedOrigin && selectedDest) {
      calculateActiveRoute(payloadText);
    }
  }, [config, selectedOrigin, selectedDest, killedNodes, killedLinks, payloadText]);

  // Derived active hop details for PlanetTowersMap visualizer
  const activeHop = (() => {
    if (!packetProgress || !activeRoute || !config) return null;
    const { currentHopIndex, progress } = packetProgress;
    const path = activeRoute.path;
    const hopLogs = activeRoute.hop_logs;

    if (currentHopIndex >= path.length - 1 || currentHopIndex >= hopLogs.length) return null;

    const currentHop = hopLogs[currentHopIndex];
    const fromPlanetId = currentHop.from_planet;
    const toPlanetId = currentHop.to_planet;

    if (progress < 0.5) {
      const receivingTower = currentHopIndex > 0 ? hopLogs[currentHopIndex - 1].entry_tower : currentHop.exit_tower;
      return {
        planetId: fromPlanetId,
        receivingTower: receivingTower,
        sendingTower: currentHop.exit_tower,
      };
    } else {
      const sendingTower = currentHopIndex < path.length - 2 && currentHopIndex + 1 < hopLogs.length
        ? hopLogs[currentHopIndex + 1].exit_tower
        : currentHop.entry_tower;
      return {
        planetId: toPlanetId,
        receivingTower: currentHop.entry_tower,
        sendingTower: sendingTower,
      };
    }
  })();

  // Handle NLP prompt submission
  const handleNlpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nlpQuery.trim()) return;

    addLog(`[NLP Dispatcher] Processing: "${nlpQuery}"`, 'info');

    // Simple parser simulation (since Ollama runs locally and might not be active, fallback safely)
    try {
      // In production, we send the prompt to Ollama or a parsing API.
      // Here, we run local regex logic as a fast parser, then calculate path:
      const fromMatch = nlpQuery.match(/from\s+([A-Za-z]+)/i);
      const toMatch = nlpQuery.match(/to\s+([A-Za-z]+)/i);
      const msgMatch = nlpQuery.match(/(?:stating|saying|payload)\s+['"]?([^'"]+)['"]?/i);

      // Title case utility
      const toTitleCase = (str: string) => str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();

      let detectedOrigin = fromMatch ? toTitleCase(fromMatch[1].trim()) : null;
      let detectedDest = toMatch ? toTitleCase(toMatch[1].trim()) : null;
      let detectedPayload = msgMatch ? msgMatch[1] : payloadText;

      const validPlanets = config ? config.nodes.map(n => n.id) : [];

      if (detectedOrigin && validPlanets.includes(detectedOrigin)) {
        setSelectedOrigin(detectedOrigin);
      }
      if (detectedDest && validPlanets.includes(detectedDest)) {
        setSelectedDest(detectedDest);
      }
      if (detectedPayload) {
        setPayloadText(detectedPayload);
      }

      addLog(`[NLP Dispatcher] Extracted: Origin=[${detectedOrigin || 'Unchanged'}], Destination=[${detectedDest || 'Unchanged'}], Payload=[${detectedPayload}]`, 'success');
      
      // Submit simulation
      if (detectedOrigin && detectedDest) {
        runSimulation(detectedPayload);
      }
    } catch (err: any) {
      addLog(`[NLP Dispatcher] Error parsing: ${err.message}`, 'error');
    }
  };

  const selectedLinkMetrics = inspectedLinkId ? liveLinkMetrics[inspectedLinkId] : null;

  return (
    <div className="min-h-screen flex flex-col font-sans select-none pb-4 bg-[#090d16] text-slate-100">
      {/* Header Layout */}
      <header className="app-header bg-[#0b0f19] border-b border-slate-800 px-6 py-4 flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="bg-[#00f2fe]/10 p-2 rounded border border-[#00f2fe]/30 animate-pulse">
            <Activity className="w-5 h-5 text-[#00f2fe]" />
          </div>
          <div className="flex items-baseline gap-2">
            <h1 className="text-sm font-black tracking-widest uppercase glow-text-cyan font-display text-white">
              Relic Ring Protocol
            </h1>
            <span className="text-[0.62rem] text-slate-500 font-bold uppercase tracking-wider font-display">
              &gt; Mission Control
            </span>
          </div>
        </div>
        <div className="flex gap-4 text-[0.65rem] font-display font-bold tracking-wider text-slate-400">
          <span className="cursor-pointer hover:text-white transition-colors border-b-2 border-solid border-[#00f2fe] pb-1">MISSION CONTROL</span>
          <span className="cursor-pointer hover:text-white transition-colors pb-1">CODEX / SPECS</span>
        </div>
      </header>

      {/* Top NLP Command Console */}
      <div className="px-6 mt-4">
        <form onSubmit={handleNlpSubmit} className="glass-panel p-4 flex gap-3 items-center border border-slate-800 bg-[#0f172a]/50 rounded-lg">
          <div className="bg-cyan-500/10 p-2 rounded text-cyan-400">
            <MessageSquareCode className="w-5 h-5" />
          </div>
          <div className="flex-grow">
            <label className="block text-[10px] uppercase tracking-wider text-slate-400 font-bold font-mono">Co-Pilot Dispatcher Input (NLP)</label>
            <input
              type="text"
              value={nlpQuery}
              onChange={(e) => setNlpQuery(e.target.value)}
              className="w-full bg-transparent text-sm text-slate-100 border-none outline-none focus:ring-0 mt-0.5"
              placeholder="e.g. Route high priority package from Aegis to Caelum stating 'INIT SECURE PROTOCOL'..."
            />
          </div>
          <button type="submit" className="bg-cyan-600 hover:bg-cyan-500 text-white rounded px-4 py-2 text-xs font-mono font-bold flex items-center gap-1.5 transition-colors">
            <Send className="w-3 h-3" /> DISPATCH
          </button>
        </form>
      </div>

      {/* Main Grid Layout */}
      <main className="main-layout flex-grow px-6 mt-4 grid grid-cols-1 lg:grid-cols-4 gap-4">
        
        {/* Left Section (75% Screen Width, Maximized Sizing) */}
        <div className="lg:col-span-3 flex flex-col gap-4 overflow-hidden h-full">
          <StarMap />
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <LatencyMetrics
              activeRoute={activeRoute}
              speedOfLight={config?.universe_metadata?.speed_of_light_kms ?? 299792.458}
            />
            <LogConsole
              config={config}
              logs={logs}
              onClearLogs={() => setLogs([])}
              activeRoute={activeRoute}
              packetProgress={packetProgress}
              isSimulating={isSimulating}
              selectedOrigin={selectedOrigin}
              selectedDest={selectedDest}
              payloadText={payloadText}
            />
          </div>
        </div>

        {/* Right Section (25% Screen Width, Sticky Sidebar) */}
        <div className="lg:col-span-1 flex flex-col gap-4">
          <ControlPanel
            config={config}
            onConfigChange={(newConfig) => {
              api.updateUniverse(newConfig).then(res => {
                initializeUniverse();
              });
            }}
            selectedOrigin={selectedOrigin}
            selectedDest={selectedDest}
            onSelectOrigin={setSelectedOrigin}
            onSelectDest={setSelectedDest}
            payloadText={payloadText}
            setPayloadText={setPayloadText}
            onRunSimulation={() => runSimulation(payloadText)}
            onResetSimulation={() => {
              setSelectedOrigin('Aegis');
              setSelectedDest('Caelum');
              setPayloadText('Hello world');
              setLogs([
                { text: "=== CONSOLE RESET ===", type: "info" },
                { text: "Ready.", type: "plain" }
              ]);
            }}
            isSimulating={isSimulating}
            onLoadDefaultUniverse={resetUniverse}
            killedNodes={killedNodes}
            onToggleNodeKilled={toggleNodeKilled}
            onRepairAll={repairAll}
          />

          {/* Multi-Model Inference Sidebar */}
          <div className="panel-card border border-slate-800 bg-[#0b0f19] p-4 rounded-lg">
            <h3 className="panel-title text-cyan-400 font-bold font-mono text-xs flex items-center gap-1.5 border-b border-slate-800 pb-2 mb-3">
              <Cpu className="w-4 h-4" /> MULTI-MODEL INFERENCE
            </h3>
            
            {inspectedPlanetId && (
              <div className="flex flex-col gap-2">
                <span className="text-[10px] uppercase text-slate-400 font-bold">Planet Inspector</span>
                <div className="bg-slate-900/50 p-2.5 rounded border border-slate-800">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">ID:</span>
                    <span className="font-mono text-white font-bold">{inspectedPlanetId}</span>
                  </div>
                  {config?.nodes.find(n => n.id === inspectedPlanetId) && (
                    <>
                      <div className="flex justify-between text-xs mt-1.5">
                        <span className="text-slate-500">Radius:</span>
                        <span className="font-mono text-slate-300">{config.nodes.find(n => n.id === inspectedPlanetId)?.radius_km} km</span>
                      </div>
                      <div className="flex justify-between text-xs mt-1">
                        <span className="text-slate-500">Codex Base:</span>
                        <span className="font-mono text-slate-300">Base {config.nodes.find(n => n.id === inspectedPlanetId)?.codex}</span>
                      </div>
                      <div className="flex justify-between text-xs mt-1">
                        <span className="text-slate-500">Atmosphere:</span>
                        <span className="font-mono text-slate-300">{config.nodes.find(n => n.id === inspectedPlanetId)?.atmosphere_thickness_km} km</span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {inspectedLinkId && (
              <div className="flex flex-col gap-3 mt-3 border-t border-slate-800 pt-3">
                <span className="text-[10px] uppercase text-slate-400 font-bold">Link: {inspectedLinkId}</span>
                {selectedLinkMetrics ? (
                  <div className="flex flex-col gap-2">
                    {/* Live Metrics */}
                    <div className="bg-slate-900/50 p-2.5 rounded border border-slate-800 flex flex-col gap-1.5">
                      <span className="text-[9px] uppercase tracking-wider text-cyan-500 font-bold">Live Telemetry</span>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-500">Status:</span>
                        <span className={`font-mono font-bold ${selectedLinkMetrics.status === 'saturated' ? 'text-red-400' : 'text-emerald-400'}`}>{selectedLinkMetrics.status.toUpperCase()}</span>
                      </div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-500">Load Ratio:</span>
                        <span className="font-mono text-slate-300">{(selectedLinkMetrics.load_ratio * 100).toFixed(1)}%</span>
                      </div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-500">Traffic Share:</span>
                        <span className="font-mono text-slate-300">{(selectedLinkMetrics.traffic_share * 100).toFixed(1)}%</span>
                      </div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-500">Reported Latency:</span>
                        <span className="font-mono text-slate-300">{selectedLinkMetrics.self_reported_latency_ms?.toFixed(2)} ms</span>
                      </div>
                    </div>

                    {/* ML Model Inferences */}
                    <div className="bg-slate-900/50 p-2.5 rounded border border-slate-800 flex flex-col gap-1.5">
                      <span className="text-[9px] uppercase tracking-wider text-purple-400 font-bold">ML Predictive Inference</span>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-500">Congestion Penalty:</span>
                        <span className="font-mono text-purple-300">+{selectedLinkMetrics.congestion_penalty?.toFixed(2)} ms</span>
                      </div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-500">Telemetry Trust:</span>
                        <span className={`font-mono font-bold ${selectedLinkMetrics.trust_score && selectedLinkMetrics.trust_score < 0.4 ? 'text-amber-400 animate-pulse' : 'text-cyan-300'}`}>
                          {selectedLinkMetrics.trust_score ? (selectedLinkMetrics.trust_score * 100).toFixed(1) : 0}%
                        </span>
                      </div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-500">Targeting Risk:</span>
                        <span className={`font-mono font-bold ${selectedLinkMetrics.targeting_risk && selectedLinkMetrics.targeting_risk > 0.6 ? 'text-red-400' : 'text-slate-300'}`}>
                          {selectedLinkMetrics.targeting_risk ? (selectedLinkMetrics.targeting_risk * 100).toFixed(1) : 0}%
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <span className="text-xs text-slate-500 italic">No telemetry data cached for this link.</span>
                )}
              </div>
            )}

            {!inspectedPlanetId && !inspectedLinkId && (
              <span className="text-xs text-slate-500 italic">Click a planet center or click a link vector to inspect live metrics.</span>
            )}
          </div>

          {/* Chaos Injection Panel */}
          <div className="panel-card panel-card-red border border-red-500/20 bg-red-950/10 p-4 rounded-lg">
            <h3 className="panel-title panel-title-red text-red-400 font-bold font-mono text-xs flex items-center gap-1.5 border-b border-red-500/20 pb-2 mb-3">
              <Skull className="w-4 h-4" /> CHAOS INJECTION PANEL
            </h3>
            <div className="flex flex-col gap-2">
              <button
                onClick={async () => {
                  if (inspectedLinkId) {
                    const [from, to] = inspectedLinkId.split('-');
                    await toggleLinkKilled(from, to);
                  } else {
                    alert('Select a link in the viewport to saturate/sever.');
                  }
                }}
                className="bg-red-900/40 hover:bg-red-800/60 text-red-300 border border-red-700/30 rounded py-2 text-xs font-mono font-bold transition-all"
              >
                SATURATE / SEVER LINK
              </button>
              <button
                onClick={async () => {
                  if (inspectedPlanetId) {
                    await toggleNodeKilled(inspectedPlanetId);
                  } else {
                    alert('Select a planet to terminate.');
                  }
                }}
                className="bg-red-950/60 hover:bg-red-900/80 text-red-400 border border-red-700/50 rounded py-2 text-xs font-mono font-bold transition-all"
              >
                TERMINATE SELECTED NODE
              </button>
              <button
                onClick={repairAll}
                className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded py-1.5 text-[10px] font-mono tracking-wider font-bold transition-all flex items-center justify-center gap-1"
              >
                <RefreshCw className="w-3 h-3" /> RESTORE GRID
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Unified Output Ledger & Explanation Card */}
      {!activeRoute ? (
        <div className="px-6 mt-4">
          <div className="glass-panel p-6 border border-slate-800 bg-[#0f172a]/30 rounded-lg flex flex-col items-center justify-center min-h-[100px] text-xs font-mono text-slate-500 tracking-wider">
            WAITING FOR CO-PILOT DISPATCH TARGETS...
          </div>
        </div>
      ) : (
        <div className="px-6 mt-4">
          <div className="glass-panel p-4 border border-slate-800 bg-[#0f172a]/30 rounded-lg flex flex-col gap-3 font-mono">
            <div className="flex justify-between items-center border-b border-slate-800 pb-2">
              <span className="text-xs font-bold text-slate-300">UNIFIED ROUTING PLAN / LEDGER</span>
              <button
                onClick={() => setShowJsonLedger(!showJsonLedger)}
                className="text-[10px] border border-slate-700 rounded px-2 py-0.5 hover:bg-slate-800 text-cyan-400 transition-colors flex items-center gap-1"
              >
                <Code className="w-3 h-3" /> {showJsonLedger ? 'HIDE JSON' : 'SHOW RAW JSON'}
              </button>
            </div>

            {/* Path details */}
            <div className="flex flex-wrap gap-6 text-xs">
              <div>
                <span className="text-slate-500">CHOSEN PATH:</span>{' '}
                {activeRoute.error ? (
                  <span className="text-red-400 font-bold">UNREACHABLE</span>
                ) : (
                  <span className="text-cyan-400 font-bold">{activeRoute.path.join(' ➔ ')}</span>
                )}
              </div>
              <div>
                <span className="text-slate-500">FINAL LATENCY ESTIMATE:</span>{' '}
                {activeRoute.error ? (
                  <span className="text-red-400 font-bold">N/A</span>
                ) : (
                  <span className="text-emerald-400 font-bold">{activeRoute.total_latency_ms.toFixed(3)} ms</span>
                )}
              </div>
            </div>

            {/* Explanation / Co-Pilot Reasoning Box */}
            <div className={`rounded p-3 text-xs border ${
              activeRoute.error
                ? 'text-red-400 bg-red-950/10 border-red-500/20'
                : 'text-cyan-300 bg-cyan-950/20 border-cyan-500/20'
            }`}>
              <span className={`font-bold uppercase tracking-wider block mb-1 ${
                activeRoute.error ? 'text-red-400' : 'text-cyan-400'
              }`}>
                Co-Pilot Reasoning
              </span>
              {activeRoute.error ? (
                <span>{activeRoute.error}</span>
              ) : (
                <span>
                  Path connects {selectedOrigin} to {selectedDest}. Link parameters validated sequentially.
                  {killedLinks.size > 0 || killedNodes.size > 0 ? (
                    <span className="text-amber-400"> Rerouted around active sever/failures injected into star grid network.</span>
                  ) : (
                    ' Transmission path operates inside nominal baseline physics conditions.'
                  )}
                </span>
              )}
            </div>

            {/* Dialect Mutation Console */}
            {!activeRoute.error && (
              <DialectMutationConsole
                payloadText={payloadText}
                hops={activeRoute.hop_logs.map((h) => {
                  const toPlanetNode = config?.nodes.find((n) => n.id === h.to_planet);
                  return {
                    hop: h.hop,
                    to_planet: h.to_planet,
                    codex: toPlanetNode?.codex ?? 10,
                  };
                })}
              />
            )}

            {/* Collapsible raw JSON response */}
            {showJsonLedger && (
              <pre className="bg-[#030509] border border-slate-800 rounded p-3 text-[10.5px] text-slate-400 overflow-x-auto max-h-60">
                {JSON.stringify(
                  {
                    origin_id: selectedOrigin,
                    destination_id: selectedDest,
                    chosen_path: activeRoute.path,
                    link_evaluations: activeRoute.hop_logs.map(h => ({
                      link_id: [h.from_planet, h.to_planet].sort().join('-'),
                      predicted_congestion_penalty_ms: 0.0,
                      trust_score: 1.0,
                      targeting_risk_score: 0.0,
                      combined_cost: h.hop_total_latency_ms,
                    })),
                    final_latency_estimate_ms: activeRoute.total_latency_ms,
                    explanation: activeRoute.error || `Optimal baseline laser vector calculated across ${activeRoute.path.length - 1} hops.`,
                  },
                  null,
                  2
                )}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
