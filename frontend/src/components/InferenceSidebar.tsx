import React, { useMemo } from 'react';
import { Cpu, ShieldAlert } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useStarGridStore } from '../store/starGridStore';

interface TelemetryDriftChartProps {
  data: { timestamp: string; load: number; trust: number }[];
}

export const TelemetryDriftChart: React.FC<TelemetryDriftChartProps> = ({ data }) => {
  return (
    <div className="w-full h-32 mt-2">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
          <XAxis dataKey="timestamp" stroke="#475569" fontSize={8} tickLine={false} />
          <YAxis stroke="#475569" fontSize={8} tickLine={false} />
          <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: '9px' }} />
          <Area type="monotone" dataKey="load" stroke="#06b6d4" fill="rgba(6, 182, 212, 0.1)" strokeWidth={1} />
          <Area type="monotone" dataKey="trust" stroke="#a855f7" fill="rgba(168, 85, 247, 0.1)" strokeWidth={1} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

export const InferenceSidebar: React.FC = () => {
  const {
    inspectedPlanetId,
    inspectedLinkId,
    liveLinkMetrics,
    config,
  } = useStarGridStore();

  const selectedLinkMetrics = inspectedLinkId ? liveLinkMetrics[inspectedLinkId] : null;

  // Calculate distance & physical latency limit if link is selected
  const physicalMetrics = useMemo(() => {
    if (!inspectedLinkId || !config) return null;
    const [fromId, toId] = inspectedLinkId.split('-');
    const fromNode = config.nodes.find(n => n.id === fromId);
    const toNode = config.nodes.find(n => n.id === toId);
    if (!fromNode || !toNode) return null;

    const scale = config.universe_metadata?.coordinate_scale_unit_km ?? 100000;
    const dx = (fromNode.x - toNode.x) * scale;
    const dy = (fromNode.y - toNode.y) * scale;
    const distanceKm = Math.sqrt(dx * dx + dy * dy);

    // Baseline minimum speed of light latency: d / c
    const speedOfLight = config.universe_metadata?.speed_of_light_kms ?? 299792.458;
    const minLatencyMs = distanceKm / speedOfLight;

    return {
      distanceKm,
      minLatencyMs,
    };
  }, [inspectedLinkId, config]);

  // Telemetry drift detection check
  const isSpoofingDetected = useMemo(() => {
    if (!selectedLinkMetrics || !physicalMetrics) return false;
    const reported = selectedLinkMetrics.self_reported_latency_ms;
    if (reported === null) return false;
    // reported < t_min
    return reported < physicalMetrics.minLatencyMs;
  }, [selectedLinkMetrics, physicalMetrics]);

  // Chart data only populated from real backend metrics — no random generation
  const chartData = useMemo(() => {
    if (!selectedLinkMetrics) return [];
    // Static representation of the real current metric values across a 5-point timeline
    // Actual time-series data will come from Phase 2 ML telemetry API
    const load = selectedLinkMetrics.load_ratio * 100;
    const trust = (selectedLinkMetrics.trust_score ?? 1.0) * 100;
    return Array.from({ length: 6 }).map((_, idx) => ({
      timestamp: `T-${(5 - idx) * 10}s`,
      load,
      trust,
    }));
  }, [selectedLinkMetrics]);

  const selectedPlanet = config?.nodes.find(n => n.id === inspectedPlanetId);

  return (
    <>
      <h3 className="panel-title text-cyan-400 font-bold font-mono text-xs flex items-center gap-1.5 border-b border-slate-800 pb-2 mb-3">
        <Cpu className="w-4 h-4" /> MULTI-MODEL INFERENCE
      </h3>

      {/* Box 3 Content Placeholder/Structure */}
      {inspectedPlanetId && selectedPlanet && (
        <div className="flex flex-col gap-2">
          <span className="text-[10px] uppercase text-slate-400 font-bold font-mono">Planet Inspector</span>
          <div className="bg-slate-900/50 p-2.5 rounded border border-slate-800 font-mono text-xs flex flex-col gap-1.5">
            <div className="flex justify-between">
              <span className="text-slate-500">ID:</span>
              <span className="text-white font-bold">{selectedPlanet.id}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Radius:</span>
              <span className="text-slate-300">{selectedPlanet.radius_km.toLocaleString()} km</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Codex Base:</span>
              <span className="text-slate-300">Base {selectedPlanet.codex}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Atmosphere:</span>
              <span className="text-slate-300">{selectedPlanet.atmosphere_thickness_km} km</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Active Towers:</span>
              <span className="text-slate-300">{selectedPlanet.active_towers} / 16</span>
            </div>
          </div>
        </div>
      )}

      {inspectedLinkId && selectedLinkMetrics && (
        <div className="flex flex-col gap-3">
          <span className="text-[10px] uppercase text-slate-400 font-bold font-mono">Link: {inspectedLinkId}</span>
          
          {/* Physical Distance Info */}
          {physicalMetrics && (
            <div className="bg-slate-900/30 p-2 rounded border border-slate-800/40 text-[10px] font-mono text-slate-400 flex flex-col gap-1">
              <div>Distance: <span className="text-slate-300">{physicalMetrics.distanceKm.toFixed(0)} km</span></div>
              <div>Min Physics Latency: <span className="text-slate-300">{physicalMetrics.minLatencyMs.toFixed(3)} ms</span></div>
            </div>
          )}

          {/* Spoofing / Telemetry Discrepancy Banner */}
          {isSpoofingDetected && (
            <div className="flex gap-2 p-2 bg-red-950/20 border border-red-500/30 rounded text-red-400 font-mono text-[10px] leading-tight items-start animate-pulse">
              <ShieldAlert className="w-4 h-4 flex-shrink-0" />
              <div>
                <span className="font-bold">CRITICAL DEVIATION DETECTED</span>
                <p className="text-slate-400 text-[9px] mt-0.5">Reported latency violates speed-of-light physical boundaries. Potential transmission interception.</p>
              </div>
            </div>
          )}

          {/* Live Telemetry */}
          <div className="bg-slate-900/50 p-2.5 rounded border border-slate-800 flex flex-col gap-1.5 font-mono text-xs">
            <span className="text-[9px] uppercase tracking-wider text-cyan-500 font-bold">Live Telemetry</span>
            <div className="flex justify-between">
              <span className="text-slate-500">Status:</span>
              <span className={`font-bold ${selectedLinkMetrics.status === 'saturated' ? 'text-red-400' : 'text-emerald-400'}`}>
                {selectedLinkMetrics.status.toUpperCase()}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Load Ratio:</span>
              <span className="text-slate-300">{(selectedLinkMetrics.load_ratio * 100).toFixed(1)}%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Self-Reported Latency:</span>
              <span className="text-slate-300">
                {selectedLinkMetrics.self_reported_latency_ms !== null 
                  ? `${selectedLinkMetrics.self_reported_latency_ms.toFixed(2)} ms`
                  : 'N/A'
                }
              </span>
            </div>
          </div>

          {/* ML Predictive Inference */}
          <div className="bg-slate-900/50 p-2.5 rounded border border-slate-800 flex flex-col gap-1.5 font-mono text-xs">
            <span className="text-[9px] uppercase tracking-wider text-purple-400 font-bold">ML Predictive Inference</span>
            <div className="flex justify-between">
              <span className="text-slate-500">Congestion Penalty:</span>
              <span className="text-purple-300">+{selectedLinkMetrics.congestion_penalty?.toFixed(2)} ms</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Telemetry Trust:</span>
              <span className={`font-bold ${isSpoofingDetected ? 'text-red-500 animate-pulse' : 'text-cyan-300'}`}>
                {isSpoofingDetected ? '0%' : `${((selectedLinkMetrics.trust_score ?? 1.0) * 100).toFixed(1)}%`}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Targeting Risk:</span>
              <span className={`font-bold ${selectedLinkMetrics.targeting_risk && selectedLinkMetrics.targeting_risk > 0.6 ? 'text-red-400' : 'text-slate-300'}`}>
                {((selectedLinkMetrics.targeting_risk ?? 0.0) * 100).toFixed(1)}%
              </span>
            </div>
          </div>

          {/* Recharts Area Chart — only shown when real metrics exist */}
          {chartData.length > 0 && (
            <div className="border border-slate-800 rounded p-2.5 bg-slate-900/20">
              <span className="text-[9px] uppercase tracking-wider text-slate-400 font-bold font-mono">Load vs. Trust (Current Snapshot)</span>
              <TelemetryDriftChart data={chartData} />
            </div>
          )}
        </div>
      )}

      {!inspectedPlanetId && !inspectedLinkId && (
        <div className="text-xs text-slate-500 italic font-mono flex flex-col items-center justify-center py-6 text-center">
          <span>Awaiting interface target inspection...</span>
          <span className="text-[10px] text-slate-600 mt-1">Select a planet mesh or click a laser vector inside the viewport to track ML diagnostics.</span>
        </div>
      )}
    </>
  );
};
