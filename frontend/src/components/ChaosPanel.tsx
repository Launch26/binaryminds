import React, { useState } from 'react';
import { Skull, RefreshCw, Activity } from 'lucide-react';
import { useStarGridStore } from '../store/starGridStore';

// Exponential backoff network request wrapper as per 04_chaos_controller.md
export async function sendChaosRequest(url: string, payload: any, retries = 5, delay = 1000): Promise<any> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(`HTTP Error ${res.status}`);
    return await res.json();
  } catch (error) {
    if (retries <= 1) throw error;
    console.warn(`Chaos Inject Failed. Retrying in ${delay}ms...`, error);
    await new Promise((r) => setTimeout(r, delay));
    return sendChaosRequest(url, payload, retries - 1, delay * 2);
  }
}

export const ChaosPanel: React.FC = () => {
  const {
    inspectedPlanetId,
    inspectedLinkId,
    toggleNodeKilled,
    toggleLinkKilled,
    repairAll,
    killedNodes,
    killedLinks,
    addLog,
  } = useStarGridStore();

  const [statusMessage, setStatusMessage] = useState('System nominal');
  const [isRequesting, setIsRequesting] = useState(false);

  const handleSeverLink = async () => {
    if (!inspectedLinkId) {
      alert('Select a link vector inside the viewport to saturate/sever.');
      return;
    }
    const [from, to] = inspectedLinkId.split('-');
    setIsRequesting(true);
    setStatusMessage('INJECTING LATENCY CONGESTION...');
    try {
      // In production, we send payload to backend via exponential backoff
      await sendChaosRequest('/api/kill', { type: 'link', from_node: from, to_node: to }, 3, 500);
      await toggleLinkKilled(from, to);
      setStatusMessage('LINK SEVERED SUCCESSFUL');
    } catch (err: any) {
      // Fallback directly to local store mutations if backend is offline or returned error
      await toggleLinkKilled(from, to);
      setStatusMessage('LINK SEVERED (LOCAL OVERRIDE)');
    } finally {
      setIsRequesting(false);
    }
  };

  const handleTerminateNode = async () => {
    if (!inspectedPlanetId) {
      alert('Select a planet node inside the viewport to terminate.');
      return;
    }
    setIsRequesting(true);
    setStatusMessage('NODE TERMINATION COMMENCING...');
    try {
      await sendChaosRequest('/api/kill', { type: 'node', node_id: inspectedPlanetId }, 3, 500);
      await toggleNodeKilled(inspectedPlanetId);
      setStatusMessage('NODE OFFLINE SUCCESSFUL');
    } catch (err: any) {
      await toggleNodeKilled(inspectedPlanetId);
      setStatusMessage('NODE OFFLINE (LOCAL OVERRIDE)');
    } finally {
      setIsRequesting(false);
    }
  };

  const handleRestoreGrid = async () => {
    setIsRequesting(true);
    setStatusMessage('RESTORING ZETA GRID CORES...');
    try {
      await sendChaosRequest('/api/reset', {}, 3, 500);
      await repairAll();
      setStatusMessage('System nominal');
    } catch (err: any) {
      await repairAll();
      setStatusMessage('System nominal (Local repair)');
    } finally {
      setIsRequesting(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 font-mono">
      <h3 className="panel-title-red text-red-400 font-bold text-xs flex items-center gap-1.5 border-b border-red-500/20 pb-2 mb-1">
        <Skull className="w-4 h-4" /> CHAOS INJECTION PANEL
      </h3>

      <div className="flex flex-col gap-2.5">
        <button
          onClick={handleSeverLink}
          disabled={isRequesting}
          className="bg-red-900/40 hover:bg-red-800/60 text-red-300 border border-red-700/30 rounded py-2 text-xs font-bold transition-all disabled:opacity-50"
        >
          [ SATURATE / SEVER SELECTED LINK ]
        </button>

        <button
          onClick={handleTerminateNode}
          disabled={isRequesting}
          className="bg-red-950/60 hover:bg-red-900/80 text-red-400 border border-red-700/50 rounded py-2 text-xs font-bold transition-all disabled:opacity-50"
        >
          [ TERMINATE SELECTED NODE ]
        </button>

        <button
          onClick={handleRestoreGrid}
          disabled={isRequesting}
          className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded py-1.5 text-[10px] tracking-wider font-bold transition-all flex items-center justify-center gap-1 disabled:opacity-50"
        >
          <RefreshCw className="w-3 h-3" /> RESTORE GRID BASELINE
        </button>
      </div>

      <div className="flex items-center gap-2 border-t border-red-950/40 pt-2.5 text-[10px] text-slate-500">
        <Activity className={`w-3.5 h-3.5 ${isRequesting ? 'text-red-500 animate-pulse' : 'text-emerald-500'}`} />
        <span>Status: <span className={isRequesting ? 'text-red-400' : 'text-slate-400'}>{statusMessage}</span></span>
      </div>
    </div>
  );
};
