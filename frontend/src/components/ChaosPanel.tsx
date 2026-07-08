import React, { useState } from 'react';
import { Skull, RefreshCw, Activity } from 'lucide-react';
import { useStarGridStore } from '../store/starGridStore';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

// Exponential backoff network request wrapper as per 04_chaos_controller.md and requirements
export async function sendChaosRequest(
  path: string,
  payload: any,
  onRetry?: (delaySeconds: number, attempt: number) => void
): Promise<any> {
  const url = `${API_BASE_URL}${path}`;
  const maxAttempts = 5;
  const delays = [1000, 2000, 4000, 8000, 16000];

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const fetchOptions: RequestInit = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      };
      if (payload !== null && payload !== undefined) {
        fetchOptions.body = JSON.stringify(payload);
      }

      const res = await fetch(url, fetchOptions);
      if (!res.ok) {
        throw new Error(`HTTP Error ${res.status}`);
      }
      return await res.json();
    } catch (error) {
      if (attempt === maxAttempts) {
        throw error;
      }

      const delayMs = delays[attempt - 1];
      const delaySeconds = delayMs / 1000;

      if (onRetry) {
        onRetry(delaySeconds, attempt + 1);
      }

      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

export const ChaosPanel: React.FC = () => {
  const {
    selectedEntity,
    setKilledLinks,
    setKilledNodes,
    resetChaos,
    calculateActiveRoute,
    payloadText,
    config,
  } = useStarGridStore();

  const [statusMessage, setStatusMessage] = useState('System nominal');
  const [statusColorClass, setStatusColorClass] = useState('text-slate-400');
  const [isRequesting, setIsRequesting] = useState(false);

  // Check if selectedEntity is a node or link using system config
  const isNodeSelected = !!selectedEntity && config?.nodes.some(n => n.id === selectedEntity);
  const isLinkSelected = !!selectedEntity && selectedEntity.includes('-');

  const handleSaturateLink = async () => {
    if (!selectedEntity || !isLinkSelected) return;

    setIsRequesting(true);
    setStatusMessage('Transmitting anomaly token...');
    setStatusColorClass('text-amber-400');

    try {
      const res = await sendChaosRequest(
        '/api/chaos/saturate',
        { link_id: selectedEntity },
        async (delaySeconds, attempt) => {
          for (let sec = delaySeconds; sec > 0; sec--) {
            setStatusMessage(`Connection failed. Retrying in ${sec} seconds (Attempt ${attempt}/5)...`);
            setStatusColorClass('text-amber-500 animate-pulse');
            await new Promise((r) => setTimeout(r, 1000));
          }
          setStatusMessage('Transmitting anomaly token...');
          setStatusColorClass('text-amber-400');
        }
      );

      // Atomic store updates on success
      const newKilledNodes = new Set<string>(res.killed_nodes || []);
      const newKilledLinks = new Set<string>((res.killed_edges || []).map(([src, dst]: [string, string]) => `${src}-${dst}`));

      setKilledNodes(newKilledNodes);
      setKilledLinks(newKilledLinks);
      await calculateActiveRoute(payloadText);

      // Flash text green on final success, then fade back to nominal
      setStatusMessage('Anomaly injected successfully.');
      setStatusColorClass('text-emerald-400 font-bold');

      setTimeout(() => {
        setStatusMessage('System nominal');
        setStatusColorClass('text-slate-400');
      }, 3000);
    } catch (err: any) {
      // Aborted failure
      setStatusMessage('Error - Network link timeout.');
      setStatusColorClass('text-red-500 font-bold');
    } finally {
      setIsRequesting(false);
    }
  };

  const handleTerminateNode = async () => {
    if (!selectedEntity || !isNodeSelected) return;

    setIsRequesting(true);
    setStatusMessage('Transmitting anomaly token...');
    setStatusColorClass('text-amber-400');

    try {
      const res = await sendChaosRequest(
        '/api/chaos/kill',
        { node_id: selectedEntity },
        async (delaySeconds, attempt) => {
          for (let sec = delaySeconds; sec > 0; sec--) {
            setStatusMessage(`Connection failed. Retrying in ${sec} seconds (Attempt ${attempt}/5)...`);
            setStatusColorClass('text-amber-500 animate-pulse');
            await new Promise((r) => setTimeout(r, 1000));
          }
          setStatusMessage('Transmitting anomaly token...');
          setStatusColorClass('text-amber-400');
        }
      );

      // Atomic store updates on success
      const newKilledNodes = new Set<string>(res.killed_nodes || []);
      const newKilledLinks = new Set<string>((res.killed_edges || []).map(([src, dst]: [string, string]) => `${src}-${dst}`));

      setKilledNodes(newKilledNodes);
      setKilledLinks(newKilledLinks);
      await calculateActiveRoute(payloadText);

      // Flash text green on final success, then fade back to nominal
      setStatusMessage('Anomaly injected successfully.');
      setStatusColorClass('text-emerald-400 font-bold');

      setTimeout(() => {
        setStatusMessage('System nominal');
        setStatusColorClass('text-slate-400');
      }, 3000);
    } catch (err: any) {
      // Aborted failure
      setStatusMessage('Error - Network link timeout.');
      setStatusColorClass('text-red-500 font-bold');
    } finally {
      setIsRequesting(false);
    }
  };

  const handleRestoreBaseline = async () => {
    setIsRequesting(true);
    setStatusMessage('Transmitting anomaly token...');
    setStatusColorClass('text-amber-400');

    try {
      await sendChaosRequest(
        '/api/chaos/restore',
        null,
        async (delaySeconds, attempt) => {
          for (let sec = delaySeconds; sec > 0; sec--) {
            setStatusMessage(`Connection failed. Retrying in ${sec} seconds (Attempt ${attempt}/5)...`);
            setStatusColorClass('text-amber-500 animate-pulse');
            await new Promise((r) => setTimeout(r, 1000));
          }
          setStatusMessage('Transmitting anomaly token...');
          setStatusColorClass('text-amber-400');
        }
      );

      // Reset local store arrays atomically
      await resetChaos();

      // Flash text green on final success, then fade back to nominal
      setStatusMessage('Anomaly injected successfully.');
      setStatusColorClass('text-emerald-400 font-bold');

      setTimeout(() => {
        setStatusMessage('System nominal');
        setStatusColorClass('text-slate-400');
      }, 3000);
    } catch (err: any) {
      // Aborted failure
      setStatusMessage('Error - Network link timeout.');
      setStatusColorClass('text-red-500 font-bold');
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
          onClick={handleSaturateLink}
          disabled={!isLinkSelected || isRequesting}
          className="bg-red-900/40 hover:bg-red-800/60 text-red-300 border border-red-700/30 rounded py-2 text-xs font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          [ SATURATE LINK ]
        </button>

        <button
          onClick={handleTerminateNode}
          disabled={!isNodeSelected || isRequesting}
          className="bg-red-950/60 hover:bg-red-900/80 text-red-400 border border-red-700/50 rounded py-2 text-xs font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          [ TERMINATE NODE ]
        </button>

        <button
          onClick={handleRestoreBaseline}
          disabled={isRequesting}
          className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded py-1.5 text-[10px] font-mono tracking-wider font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRequesting ? 'animate-spin' : ''}`} />
          [ RESTORE SYSTEM BASELINE ]
        </button>
      </div>

      <div className="flex items-center gap-2 border-t border-red-950/40 pt-2.5 text-[10px] text-slate-500">
        <Activity className={`w-3.5 h-3.5 ${isRequesting ? 'text-red-500 animate-pulse' : 'text-emerald-500'}`} />
        <div className={`font-mono text-xs mt-2 ${statusColorClass}`}>
          Status: {statusMessage}
        </div>
      </div>
    </div>
  );
};
