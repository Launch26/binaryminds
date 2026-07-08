import React from 'react';
import { NlpConsole } from './NlpConsole';
import { StarMap } from './StarMap';
import { InferenceSidebar } from './InferenceSidebar';
import { ChaosPanel } from './ChaosPanel';
import { OutputLedger } from './OutputLedger';

export const Layout: React.FC = () => {
  return (
    <div className="w-screen h-screen overflow-hidden bg-slate-950 text-slate-100 p-4 flex flex-col select-none">
      {/* Box 1: Header NLP Console Slot */}
      <header className="w-full h-auto mb-4 flex-shrink-0">
        <NlpConsole />
      </header>

      {/* Central Operating Workspace */}
      <main className="grid grid-cols-1 lg:grid-cols-4 gap-4 flex-1 min-h-0">
        {/* Box 2: R3F Viewport Canvas (75% Width) */}
        <section className="lg:col-span-3 h-full min-h-0 bg-slate-950/40 border border-slate-800 rounded-lg relative overflow-hidden">
          <StarMap />
        </section>

        {/* Right Command Sidebar Stack (25% Width) */}
        <aside className="lg:col-span-1 h-full flex flex-col gap-4 min-h-0">
          {/* Box 3: Multi-Model Inference Sidebar (Grows to fill remaining space) */}
          <div className="flex-1 min-h-0 overflow-y-auto bg-[#0b0f19] border border-slate-800 rounded-lg p-4 flex flex-col gap-4">
            <InferenceSidebar />
          </div>

          {/* Box 4: Chaos Engineering Panel (Fixed Height Anchor) */}
          <div className="flex-shrink-0 bg-red-950/10 border border-red-900/20 rounded-lg p-4">
            <ChaosPanel />
          </div>
        </aside>
      </main>

      {/* Box 5: Footer Unified Output Ledger */}
      <footer className="w-full h-[22vh] mt-4 flex min-h-0 bg-[#070b13]/60 border border-slate-800 rounded-lg p-4 overflow-hidden">
        <OutputLedger />
      </footer>
    </div>
  );
};
