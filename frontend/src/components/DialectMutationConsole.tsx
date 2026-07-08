import React from 'react';

interface DialectMutationProps {
  payloadText: string;
  hops: { hop: number; to_planet: string; codex: number }[];
}

export const DialectMutationConsole: React.FC<DialectMutationProps> = ({ payloadText, hops }) => {
  return (
    <div className="bg-[#030509] border border-slate-800 rounded p-3 font-mono text-xs flex flex-col gap-2">
      <span className="text-[10px] text-purple-400 font-bold uppercase">Numerical Base Dialect Stream</span>
      <div className="flex flex-col gap-1.5">
        <div>Input: <span className="text-slate-200">"{payloadText}"</span> (ASCII)</div>
        {hops.map((hop) => (
          <div key={hop.hop} className="text-[11px] text-slate-400">
            Hop {hop.hop} ➔ {hop.to_planet} (Base {hop.codex}):{' '}
            <span className="text-purple-300 font-bold">
              [ {Array.from(payloadText).map(char => char.charCodeAt(0).toString(hop.codex)).join(', ')} ]
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
