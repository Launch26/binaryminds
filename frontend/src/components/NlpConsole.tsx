import React, { useState } from 'react';
import { Send, Loader2 } from 'lucide-react';
import { useStarGridStore } from '../store/starGridStore';

export const NlpConsole: React.FC = () => {
  const {
    nlpQuery,
    isSimulating,
    setNlpQuery,
    runSimulation,
    addLog,
    config,
    setSelectedOrigin,
    setSelectedDest,
  } = useStarGridStore();

  const [errorFeedback, setErrorFeedback] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nlpQuery.trim() || isSimulating) return;

    setErrorFeedback(null);
    addLog(`[NLP Dispatcher] Processing: "${nlpQuery}"`, 'info');

    try {
      // In production, this ships raw text to Python backend /api/packet
      // For now, extract origin/destination node names matching backend requirements
      const fromMatch = nlpQuery.match(/from\s+([A-Za-z]+)/i);
      const toMatch = nlpQuery.match(/to\s+([A-Za-z]+)/i);
      
      const toTitleCase = (str: string) => str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
      
      let detectedOrigin = fromMatch ? toTitleCase(fromMatch[1].trim()) : null;
      let detectedDest = toMatch ? toTitleCase(toMatch[1].trim()) : null;

      const validPlanets = config ? config.nodes.map(n => n.id) : [];

      if (detectedOrigin && !validPlanets.includes(detectedOrigin)) {
        throw new Error(`Invalid origin location: "${detectedOrigin}"`);
      }
      if (detectedDest && !validPlanets.includes(detectedDest)) {
        throw new Error(`Invalid destination location: "${detectedDest}"`);
      }

      if (detectedOrigin) setSelectedOrigin(detectedOrigin);
      if (detectedDest) setSelectedDest(detectedDest);

      addLog(`[NLP Dispatcher] Command verified. Route Origin=[${detectedOrigin || 'Unchanged'}], Destination=[${detectedDest || 'Unchanged'}]`, 'success');
      
      if (detectedOrigin && detectedDest) {
        await runSimulation('NLP System Packet');
      }
    } catch (err: any) {
      setErrorFeedback(err.message);
      addLog(`[NLP Dispatcher] Parsing Error: ${err.message}`, 'error');
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={`glass-panel p-4 flex gap-3 items-center border transition-all duration-300 rounded-lg ${
        errorFeedback ? 'border-red-500 shadow-[0_0_10px_rgba(239,68,68,0.2)]' : 'border-emerald-500/30 bg-slate-950/80'
      }`}
    >
      <div className={`p-2 rounded ${isSimulating ? 'text-emerald-400 animate-spin' : 'text-emerald-500'}`}>
        {isSimulating ? <Loader2 className="w-5 h-5" /> : <span className="font-mono font-bold">&gt;_</span>}
      </div>
      <div className="flex-grow">
        <label className="block text-[9px] uppercase tracking-wider text-slate-400 font-bold font-mono">
          Co-Pilot Dispatcher Console
        </label>
        <input
          type="text"
          value={nlpQuery}
          onChange={(e) => setNlpQuery(e.target.value)}
          disabled={isSimulating}
          className="w-full bg-transparent text-sm text-slate-100 font-mono tracking-wider border-none outline-none focus:ring-0 mt-0.5"
          placeholder="Enter natural language routing prompt..."
        />
      </div>
      <button
        type="submit"
        disabled={isSimulating || !nlpQuery.trim()}
        className="bg-emerald-600 hover:bg-emerald-500 text-white rounded px-4 py-2 text-xs font-mono font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
      >
        <Send className="w-3 h-3" /> DISPATCH
      </button>
    </form>
  );
};
