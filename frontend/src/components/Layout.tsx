import React from 'react';
import { NlpConsole } from './NlpConsole';
import { StarMap } from './StarMap';
import { InferenceSidebar } from './InferenceSidebar';
import { ChaosPanel } from './ChaosPanel';
import { OutputLedger } from './OutputLedger';
import { LogConsole } from './LogConsole';
import { useStarGridStore } from '../store/starGridStore';
import { Play, ShieldCheck, RefreshCw, Upload } from 'lucide-react';

export const Layout: React.FC = () => {
  const {
    config,
    pendingConfig,
    logs,
    activeRoute,
    packetProgress,
    isSimulating,
    selectedOrigin,
    selectedDest,
    payloadText,
    setPayloadText,
    runSimulation,
    resetUniverse,
    repairAll,
    setLogs,
    setPendingConfig,
    activatePendingConfig,
    addLog,
    manualSelectMode,
    setManualSelectMode,
    setSelectedOrigin,
    setSelectedDest,
  } = useStarGridStore();

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // Manual Mode Auto-complete State
  const [originSearch, setOriginSearch] = React.useState('');
  const [destSearch, setDestSearch] = React.useState('');
  const [showOriginSug, setShowOriginSug] = React.useState(false);
  const [showDestSug, setShowDestSug] = React.useState(false);

  // Synchronization with Store (NLP parsing, map selection, etc.)
  React.useEffect(() => {
    setOriginSearch(selectedOrigin || '');
  }, [selectedOrigin]);

  React.useEffect(() => {
    setDestSearch(selectedDest || '');
  }, [selectedDest]);

  const validPlanets = config ? config.nodes.map(n => n.id) : [];

  const filteredOriginPlanets = validPlanets.filter(id => 
    id.toLowerCase().includes(originSearch.toLowerCase()) && id !== selectedDest
  );

  const filteredDestPlanets = validPlanets.filter(id => 
    id.toLowerCase().includes(destSearch.toLowerCase()) && id !== selectedOrigin
  );

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset input value so the same file can be selected again
    e.target.value = '';

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (parsed.nodes && Array.isArray(parsed.nodes)) {
          setPendingConfig(parsed);
        } else {
          addLog('[IMPORT ERROR] Invalid configuration file: missing nodes array', 'error');
        }
      } catch (err) {
        addLog('[IMPORT ERROR] Failed to parse JSON configuration file', 'error');
      }
    };
    reader.readAsText(file);
  };

  const handleClearLogs = () => {
    setLogs([]);
  };

  return (
    <div className="w-screen h-screen overflow-hidden bg-[#020408] text-slate-100 relative select-none font-mono">
      {/* 1. Full-screen 3D StarMap background */}
      <div className="absolute inset-0 z-0">
        <StarMap />
      </div>

      {/* 2. Top-Center Floating NLP Commander Header */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 w-[42%] z-10 flex flex-col gap-1.5 pointer-events-auto">
        <div className="text-center">
          <span className="font-display font-black text-[10px] tracking-[0.25em] uppercase text-cyan-400 drop-shadow-[0_0_8px_rgba(0,242,254,0.4)]">
            ZETA-26 QUANTUM RELAY CONSOLE
          </span>
          <span className="text-[7.5px] text-slate-500 uppercase tracking-widest block mt-0.5">
            // SUB-ATMOSPHERIC SECURE ROUTING GATEWAY //
          </span>
        </div>
        <NlpConsole />
      </div>

      {/* 3. Left-Side HUD Column */}
      <div className="absolute top-4 left-4 bottom-4 w-80 z-10 flex flex-col gap-4 pointer-events-auto overflow-hidden">
        {/* System Overview & Control Panel Card */}
        <div className="backdrop-blur-md bg-slate-950/80 border border-slate-800/80 hover:border-cyan-500/30 rounded-lg p-4 flex flex-col gap-3 transition-all duration-300 shadow-[0_4px_30px_rgba(0,0,0,0.5)]">
          <div className="border-b border-slate-800 pb-1.5 flex justify-between items-center flex-shrink-0">
            <span className="text-[10px] font-bold text-cyan-400 tracking-wider uppercase">
              Mission Directives
            </span>
            <span className="text-[8px] text-slate-500">SYS_V1.4.2</span>
          </div>

          <div className="flex flex-col gap-2">
            {/* Run / Reset / Repair Actions */}
            <div className="flex gap-2">
              <button
                onClick={() => runSimulation(payloadText || 'ZETA_BEACON')}
                disabled={isSimulating || !manualSelectMode || !selectedOrigin || !selectedDest}
                title={!manualSelectMode ? 'Enable Manual Mode to transmit manually' : ''}
                className="flex-1 px-3 py-2 text-[10px] font-bold uppercase tracking-wider border rounded transition-all duration-300 bg-cyan-950/40 border-cyan-500/40 text-cyan-300 hover:bg-cyan-500 hover:text-white disabled:opacity-30 disabled:hover:bg-cyan-950/40 disabled:hover:text-cyan-300 flex items-center justify-center gap-1 shadow-[0_0_8px_rgba(0,242,254,0.1)] cursor-pointer"
              >
                <Play className="w-3 h-3" /> Transmit
              </button>
              <button
                onClick={repairAll}
                disabled={isSimulating}
                className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider border rounded transition-all duration-300 bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-30 flex items-center justify-center gap-1 cursor-pointer"
              >
                <ShieldCheck className="w-3 h-3" /> Restore
              </button>
              <button
                onClick={resetUniverse}
                disabled={isSimulating}
                className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider border rounded transition-all duration-300 bg-red-950/20 border-red-900/30 text-red-400 hover:bg-red-900/30 hover:text-white disabled:opacity-30 flex items-center justify-center cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
              </button>
            </div>

            {/* Import Config JSON File Action */}
            <div className="flex gap-2">
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={isSimulating}
                className="flex-1 px-3 py-2 text-[10px] font-bold uppercase tracking-wider border border-dashed rounded transition-all duration-300 bg-slate-900/60 border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-30 flex items-center justify-center gap-1 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" /> Import Universe Config
              </button>
              <button
                onClick={activatePendingConfig}
                disabled={isSimulating || !pendingConfig}
                title={pendingConfig ? `Activate: ${pendingConfig.nodes.length} nodes loaded` : 'No config loaded yet'}
                className={`px-3 py-2 text-[10px] font-bold uppercase tracking-wider border rounded transition-all duration-300 flex items-center justify-center gap-1 cursor-pointer ${
                  pendingConfig
                    ? 'bg-emerald-950/40 border-emerald-500/60 text-emerald-300 hover:bg-emerald-500 hover:text-white shadow-[0_0_8px_rgba(5,255,176,0.2)] animate-pulse'
                    : 'bg-slate-900 border-slate-700 text-slate-600 disabled:opacity-30'
                }`}
              >
                <Play className="w-3 h-3" />
              </button>
            </div>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept=".json"
              className="hidden"
            />

            {/* Static Payload Input fields (highly polished) */}
            <div className="flex flex-col gap-1 mt-1">
              <label className="text-[8px] uppercase tracking-wider text-slate-400 font-bold">
                Laser Transmit Payload
              </label>
              <input
                type="text"
                value={payloadText}
                onChange={(e) => setPayloadText(e.target.value)}
                disabled={isSimulating || !manualSelectMode}
                title={!manualSelectMode ? 'Enable Manual Mode to enter payload manually' : ''}
                className={`border rounded px-2.5 py-1.5 text-xs font-mono placeholder-slate-750 focus:outline-none transition-all ${
                  manualSelectMode
                    ? 'bg-slate-950/90 border-slate-800 text-white focus:border-cyan-500/60'
                    : 'bg-slate-950/20 border-slate-900/60 text-slate-500 cursor-not-allowed select-none'
                }`}
                placeholder={manualSelectMode ? "Enter ASCII signal payload..." : "(Parsed from Co-Pilot query)"}
              />
            </div>

            {/* Origin & Destination Display / Input Section */}
            <div className="grid grid-cols-2 gap-2 border-t border-slate-800/85 pt-2 relative">
              {/* Origin Section */}
              <div className="flex flex-col gap-0.5 relative">
                <span className="text-[8px] uppercase tracking-wider text-slate-500 font-bold">Origin Node</span>
                {manualSelectMode ? (
                  <div className="relative">
                    <input
                      type="text"
                      value={originSearch}
                      onChange={(e) => {
                        setOriginSearch(e.target.value);
                        setShowOriginSug(true);
                      }}
                      onFocus={() => setShowOriginSug(true)}
                      onBlur={() => setTimeout(() => setShowOriginSug(false), 200)}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-xs font-mono font-bold text-cyan-400 focus:outline-none focus:border-cyan-500"
                      placeholder="Type name..."
                    />
                    {showOriginSug && filteredOriginPlanets.length > 0 && (
                      <div className="absolute left-0 right-0 mt-1 bg-slate-950 border border-slate-800 rounded shadow-[0_4px_12px_rgba(0,0,0,0.6)] z-50 max-h-24 overflow-y-auto font-mono text-[10px]">
                        {filteredOriginPlanets.map(id => (
                          <div
                            key={id}
                            onMouseDown={() => {
                              setSelectedOrigin(id);
                              setOriginSearch(id);
                              setShowOriginSug(false);
                            }}
                            className="px-2 py-1 hover:bg-cyan-950/60 hover:text-cyan-300 cursor-pointer text-slate-300"
                          >
                            {id}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="bg-slate-950/25 border border-slate-900/60 rounded px-2 py-1.5 text-xs font-mono font-bold text-slate-500 select-none min-h-[26px]">
                    {selectedOrigin || 'None'}
                  </div>
                )}
              </div>

              {/* Destination Section */}
              <div className="flex flex-col gap-0.5 relative">
                <span className="text-[8px] uppercase tracking-wider text-slate-500 font-bold">Destination Node</span>
                {manualSelectMode ? (
                  <div className="relative">
                    <input
                      type="text"
                      value={destSearch}
                      onChange={(e) => {
                        setDestSearch(e.target.value);
                        setShowDestSug(true);
                      }}
                      onFocus={() => setShowDestSug(true)}
                      onBlur={() => setTimeout(() => setShowDestSug(false), 200)}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-xs font-mono font-bold text-emerald-400 focus:outline-none focus:border-emerald-500"
                      placeholder="Type name..."
                    />
                    {showDestSug && filteredDestPlanets.length > 0 && (
                      <div className="absolute left-0 right-0 mt-1 bg-slate-950 border border-slate-800 rounded shadow-[0_4px_12px_rgba(0,0,0,0.6)] z-50 max-h-24 overflow-y-auto font-mono text-[10px]">
                        {filteredDestPlanets.map(id => (
                          <div
                            key={id}
                            onMouseDown={() => {
                              setSelectedDest(id);
                              setDestSearch(id);
                              setShowDestSug(false);
                            }}
                            className="px-2 py-1 hover:bg-emerald-950/60 hover:text-emerald-300 cursor-pointer text-slate-300"
                          >
                            {id}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="bg-slate-950/25 border border-slate-900/60 rounded px-2 py-1.5 text-xs font-mono font-bold text-slate-500 select-none min-h-[26px]">
                    {selectedDest || 'None'}
                  </div>
                )}
              </div>
            </div>

            {/* Checkbox: Manual Mode */}
            <div className="flex items-center gap-2 border-t border-slate-800/60 pt-2.5">
              <input
                id="manual-select-checkbox"
                type="checkbox"
                checked={manualSelectMode}
                onChange={(e) => setManualSelectMode(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-slate-800 bg-slate-950 text-cyan-500 focus:ring-0 focus:ring-offset-0 cursor-pointer"
              />
              <label htmlFor="manual-select-checkbox" className="text-[9px] uppercase tracking-wider text-slate-300 font-bold select-none cursor-pointer hover:text-white flex items-center gap-1">
                Manual Mode
              </label>
            </div>
          </div>
        </div>

        {/* Multi-Model Inference Inspector */}
        <div className="h-[38vh] backdrop-blur-md bg-[#0b0f19]/80 border border-slate-800/80 hover:border-cyan-500/30 rounded-lg p-4 flex flex-col transition-all duration-300 shadow-[0_4px_30px_rgba(0,0,0,0.5)] overflow-y-auto flex-shrink-0">
          <InferenceSidebar />
        </div>
      </div>

      {/* 4. Right-Side HUD Column */}
      <div className="absolute top-4 right-4 bottom-4 w-96 z-10 flex flex-col gap-4 pointer-events-auto overflow-hidden">
        {/* Chaos Engineering Panel Card */}
        <div className="backdrop-blur-md bg-slate-950/80 border border-slate-800/80 hover:border-red-500/30 rounded-lg p-4 flex flex-col transition-all duration-300 shadow-[0_4px_30px_rgba(0,0,0,0.5)] flex-shrink-0">
          <ChaosPanel />
        </div>

        {/* Detailed System Logs Console Card */}
        <div className="flex-grow min-h-0 backdrop-blur-md bg-[#070b13]/80 border border-slate-800/80 hover:border-cyan-500/30 rounded-lg p-4 flex flex-col transition-all duration-300 shadow-[0_4px_30px_rgba(0,0,0,0.5)]">
          <div className="border-b border-slate-800 pb-1.5 mb-2 flex justify-between items-center flex-shrink-0">
            <span className="text-[10px] font-bold text-cyan-400 tracking-wider uppercase">
              System Telemetry Logs
            </span>
            <button
              onClick={handleClearLogs}
              className="text-[8px] border border-slate-700 rounded px-1.5 py-0.5 hover:bg-slate-800 text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              Clear
            </button>
          </div>
          <div className="flex-1 overflow-y-auto pr-1">
            <LogConsole
              config={config}
              logs={logs}
              onClearLogs={handleClearLogs}
              activeRoute={activeRoute}
              packetProgress={packetProgress}
              isSimulating={isSimulating}
              selectedOrigin={selectedOrigin}
              selectedDest={selectedDest}
              payloadText={payloadText}
            />
          </div>
        </div>
      </div>

      {/* 5. Bottom HUD Bar (Chosen Route Ledger) */}
      <div className="absolute bottom-4 left-[21.5rem] right-[25.5rem] h-[21vh] z-10 backdrop-blur-md bg-slate-950/85 border border-slate-800/80 hover:border-cyan-500/30 rounded-lg p-4 flex flex-col transition-all duration-300 shadow-[0_4px_30px_rgba(0,0,0,0.55)] pointer-events-auto overflow-hidden">
        <OutputLedger />
      </div>
    </div>
  );
};
