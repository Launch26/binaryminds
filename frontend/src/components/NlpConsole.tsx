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
    setPayloadText,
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

      // Extract payload (e.g. text inside quotes, or everything before/after from/to)
      let detectedPayload = "ZETA_BEACON";
      const quotesMatch = nlpQuery.match(/["\'](.*?)["\']/);
      if (quotesMatch) {
        detectedPayload = quotesMatch[1];
      } else {
        // Fallback: extract the payload by removing "send", "from <planet>", "to <planet>", "immediately", etc.
        let cleaned = nlpQuery
          .replace(/send/i, '')
          .replace(/route/i, '')
          .replace(/transmit/i, '')
          .replace(/immediately/i, '')
          .replace(/as fast as possible/i, '')
          .replace(new RegExp(`from\\s+${detectedOrigin}`, 'i'), '')
          .replace(new RegExp(`to\\s+${detectedDest}`, 'i'), '')
          .replace(/payload:/i, '')
          .replace(/,/g, '')
          .trim();
        if (cleaned) {
          detectedPayload = cleaned;
        }
      }

      if (detectedOrigin) setSelectedOrigin(detectedOrigin);
      if (detectedDest) setSelectedDest(detectedDest);
      setPayloadText(detectedPayload);

      addLog(`[NLP Dispatcher] Command verified. Route Origin=[${detectedOrigin || 'Unchanged'}], Destination=[${detectedDest || 'Unchanged'}], Payload=[${detectedPayload}]`, 'success');
      
      if (detectedOrigin && detectedDest) {
        await runSimulation(detectedPayload);
      }
    } catch (err: any) {
      setErrorFeedback(err.message);
      addLog(`[NLP Dispatcher] Parsing Error: ${err.message}`, 'error');
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={`backdrop-blur-md bg-slate-950/85 p-3 flex gap-3 items-center border transition-all duration-300 rounded-xl shadow-[0_4px_30px_rgba(0,0,0,0.5)] ${
        errorFeedback
          ? 'border-red-500 shadow-[0_0_15px_rgba(239,68,68,0.3)]'
          : 'border-cyan-500/30 focus-within:border-cyan-400 focus-within:shadow-[0_0_15px_rgba(0,242,254,0.25)]'
      }`}
    >
      <div className={`p-2 rounded ${isSimulating ? 'text-cyan-400 animate-spin' : 'text-cyan-500'}`}>
        {isSimulating ? <Loader2 className="w-5 h-5" /> : <span className="font-mono font-bold text-xs">&gt;_</span>}
      </div>
      <div className="flex-grow">
        <label className="block text-[8px] uppercase tracking-widest text-slate-500 font-bold font-mono">
          Co-Pilot Dispatcher Console
        </label>
        <input
          type="text"
          value={nlpQuery}
          onChange={(e) => setNlpQuery(e.target.value)}
          disabled={isSimulating}
          className="w-full bg-transparent text-xs text-slate-100 font-mono tracking-wider border-none outline-none focus:ring-0 mt-0.5"
          placeholder="Enter natural language routing prompt..."
        />
      </div>
      <button
        type="submit"
        disabled={isSimulating || !nlpQuery.trim()}
        className="bg-cyan-950/40 hover:bg-cyan-500 hover:text-white text-cyan-300 border border-cyan-500/40 shadow-[0_0_8px_rgba(0,242,254,0.1)] rounded-lg px-4 py-2 text-xs font-mono font-bold flex items-center gap-1.5 transition-all duration-300 disabled:opacity-30 disabled:hover:bg-cyan-950/40 disabled:hover:text-cyan-300"
      >
        <Send className="w-3.5 h-3.5" /> DISPATCH SIGNAL
      </button>
    </form>
  );
};
