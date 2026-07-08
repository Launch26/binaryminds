import React, { useState } from 'react';
import { Code, Terminal } from 'lucide-react';
import { useStarGridStore } from '../store/starGridStore';
import { encodeToBaseX } from '../utils/math';

export const DialectMutationConsole: React.FC<{ payloadText: string; hops: any[]; config: any }> = ({
  payloadText,
  hops,
  config,
}) => {
  return (
    <div className="bg-[#030509]/80 border border-slate-800/80 rounded p-3 font-mono text-[11px] flex flex-col gap-2 max-h-[14vh] overflow-y-auto">
      <span className="text-[10px] text-purple-400 font-bold uppercase flex items-center gap-1">
        <Terminal className="w-3.5 h-3.5 text-purple-400" /> Numerical Base Dialect Stream
      </span>
      <div className="flex flex-col gap-1.5">
        <div>ASCII Input: <span className="text-slate-200">"{payloadText}"</span></div>
        {hops.map((hop) => {
          const toPlanetNode = config?.nodes.find((n: any) => n.id === hop.to_planet);
          const codex = toPlanetNode?.codex ?? 2;
          const converted = encodeToBaseX(payloadText, codex);

          return (
            <div key={hop.hop} className="text-[10px] text-slate-400">
              Hop {hop.hop} ➔ {hop.to_planet} (Base {codex}):{' '}
              <span className="text-purple-300 font-bold">
                [{converted.join(', ')}]
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const OutputLedger: React.FC = () => {
  const {
    activeRoute,
    payloadText,
    config,
    selectedOrigin,
    selectedDest,
    killedNodes,
    killedLinks,
  } = useStarGridStore();

  const [showJsonLedger, setShowJsonLedger] = useState(false);

  if (!activeRoute) {
    return (
      <div className="w-full h-full flex items-center justify-center font-mono text-xs text-slate-500 italic">
        WAITING FOR CO-PILOT DISPATCH TARGETS...
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col gap-3 font-mono">
      {/* Tab Header / Toolbar */}
      <div className="flex justify-between items-center border-b border-slate-800 pb-2 flex-shrink-0">
        <span className="text-xs font-bold text-slate-300">UNIFIED ROUTING PLAN / LEDGER</span>
        <button
          onClick={() => setShowJsonLedger(!showJsonLedger)}
          className="text-[10px] border border-slate-700 rounded px-2 py-0.5 hover:bg-slate-800 text-cyan-400 transition-colors flex items-center gap-1"
        >
          <Code className="w-3 h-3" /> {showJsonLedger ? 'HIDE JSON' : 'SHOW RAW JSON'}
        </button>
      </div>

      {/* Main Bottom Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-4 overflow-y-auto">
        {/* Left Column: Latency / Path details */}
        <div className="flex flex-col gap-2 text-xs">
          <div>
            <span className="text-slate-500">CHOSEN PATH:</span>{' '}
            <span className="text-cyan-400 font-bold">
              {activeRoute.path.length > 0 ? activeRoute.path.join(' ➔ ') : 'None'}
            </span>
          </div>
          <div>
            <span className="text-slate-500">LATENCY ESTIMATE:</span>{' '}
            <span className="text-emerald-400 font-bold">
              {activeRoute.total_latency_ms.toFixed(3)} ms
            </span>
          </div>

          {/* Collapsible raw JSON response */}
          {showJsonLedger && (
            <pre className="bg-[#030509] border border-slate-800 rounded p-2 text-[9px] text-slate-400 overflow-x-auto max-h-[12vh]">
              {JSON.stringify(
                {
                  origin_id: selectedOrigin,
                  destination_id: selectedDest,
                  chosen_path: activeRoute.path,
                  link_evaluations: activeRoute.hop_logs.map(h => ({
                    link_id: [h.from_planet, h.to_planet].sort().join('-'),
                    combined_cost: h.hop_total_latency_ms,
                  })),
                  final_latency_estimate_ms: activeRoute.total_latency_ms,
                },
                null,
                2
              )}
            </pre>
          )}
        </div>

        {/* Center Column: Dialect Mutation Console */}
        <div className="flex flex-col">
          <DialectMutationConsole
            payloadText={payloadText}
            hops={activeRoute.hop_logs}
            config={config}
          />
        </div>

        {/* Right Column: Explanation box */}
        <div className={`p-3 rounded text-xs border ${
          activeRoute.error 
            ? 'bg-red-950/10 border-red-500/20 text-red-400' 
            : 'bg-cyan-950/20 border-cyan-500/20 text-cyan-300'
        }`}>
          <span className="font-bold uppercase tracking-wider block mb-1">Co-Pilot Reasoning</span>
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
      </div>
    </div>
  );
};
