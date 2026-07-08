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
    selectedOrigin,
    selectedDest,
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
      const toTitleCase = (str: string) => str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
      const validPlanets = config ? config.nodes.map(n => n.id) : [];

      let detectedOrigin: string | null = null;
      let detectedDest: string | null = null;

      // 1. Locate mentioned active planets (case-insensitive)
      const mentionedPlanets: { id: string; index: number }[] = [];
      validPlanets.forEach(p => {
        const regex = new RegExp(`\\b${p}\\b`, 'i');
        const match = nlpQuery.match(regex);
        if (match && match.index !== undefined) {
          mentionedPlanets.push({ id: p, index: match.index });
        }
      });
      mentionedPlanets.sort((a, b) => a.index - b.index);

      // 2. Parse explicitly defined "from <Planet>"
      const fromMatch = nlpQuery.match(/from\s+([A-Za-z]+)/i);
      if (fromMatch) {
        const candidate = toTitleCase(fromMatch[1].trim());
        if (validPlanets.includes(candidate)) {
          detectedOrigin = candidate;
        }
      }

      // 3. Parse explicitly defined "to <Planet>"
      const toMatch = nlpQuery.match(/to\s+([A-Za-z]+)/i);
      if (toMatch) {
        const candidate = toTitleCase(toMatch[1].trim());
        if (validPlanets.includes(candidate)) {
          detectedDest = candidate;
        }
      }

      // 4. Handle "Needs / Wants" syntax (e.g. "Caelum needs payload from Fenix")
      const needsMatch = nlpQuery.match(/([A-Za-z]+)\s+(?:needs|wants|requests|requires)/i);
      if (needsMatch) {
        const candidate = toTitleCase(needsMatch[1].trim());
        if (validPlanets.includes(candidate)) {
          detectedDest = candidate;
        }
      }

      // 5. Fallback heuristics for mentioned planets
      if (!detectedOrigin && !detectedDest) {
        if (mentionedPlanets.length >= 2) {
          detectedOrigin = mentionedPlanets[0].id;
          detectedDest = mentionedPlanets[1].id;
        } else if (mentionedPlanets.length === 1) {
          detectedOrigin = mentionedPlanets[0].id;
        }
      } else if (detectedOrigin && !detectedDest) {
        const remaining = mentionedPlanets.find(p => p.id !== detectedOrigin);
        if (remaining) detectedDest = remaining.id;
      } else if (!detectedOrigin && detectedDest) {
        const remaining = mentionedPlanets.find(p => p.id !== detectedDest);
        if (remaining) detectedOrigin = remaining.id;
      }

      // Fallback to current selections if not specified in text
      const finalOrigin = detectedOrigin || selectedOrigin;
      const finalDest = detectedDest || selectedDest;

      if (!finalOrigin) {
        throw new Error("Origin planet not specified in text and no planet selected on map.");
      }
      if (!finalDest) {
        throw new Error("Destination planet not specified in text and no planet selected on map.");
      }
      if (finalOrigin === finalDest) {
        throw new Error("Origin and destination planets cannot be the same.");
      }

      // Extract payload (look for text in quotes first)
      let detectedPayload = "ZETA_BEACON";
      const quotesMatch = nlpQuery.match(/["\'](.*?)["\']/);
      if (quotesMatch) {
        detectedPayload = quotesMatch[1];
      } else {
        // Fallback: clean the query string of helper verbs and identifiers
        let cleaned = nlpQuery
          .replace(/send/i, '')
          .replace(/route/i, '')
          .replace(/transmit/i, '')
          .replace(/immediately/i, '')
          .replace(/as fast as possible/i, '')
          .replace(/payload:/i, '')
          .replace(/,/g, '');
        
        if (finalOrigin) {
          cleaned = cleaned.replace(new RegExp(`from\\s+${finalOrigin}`, 'i'), '')
                           .replace(new RegExp(`\\b${finalOrigin}\\b`, 'i'), '');
        }
        if (finalDest) {
          cleaned = cleaned.replace(new RegExp(`to\\s+${finalDest}`, 'i'), '')
                           .replace(new RegExp(`\\b${finalDest}\\b`, 'i'), '');
        }
        cleaned = cleaned.replace(/\b(?:needs|wants|requests|requires|stating|saying|packet|package|payload)\b/gi, '').trim();
        if (cleaned) {
          detectedPayload = cleaned;
        }
      }

      // Apply changes to store
      setSelectedOrigin(finalOrigin);
      setSelectedDest(finalDest);
      setPayloadText(detectedPayload);

      addLog(`[NLP Dispatcher] Command verified. Route Origin=[${finalOrigin}], Destination=[${finalDest}], Payload=[${detectedPayload}]`, 'success');
      
      await runSimulation(detectedPayload);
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
