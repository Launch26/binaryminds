import { useEffect } from 'react';
import { useStarGridStore } from './store/starGridStore';
import { Layout } from './components/Layout';

function App() {
  const {
    config,
    selectedOrigin,
    selectedDest,
    payloadText,
    killedNodes,
    killedLinks,
    calculateActiveRoute,
    initializeUniverse,
    updateLiveState,
  } = useStarGridStore();

  // Initialize universe on mount
  useEffect(() => {
    initializeUniverse();
  }, [initializeUniverse]);

  // Start live state sync polling
  useEffect(() => {
    const interval = setInterval(() => {
      updateLiveState();
    }, 1000);
    return () => clearInterval(interval);
  }, [updateLiveState]);

  // Recalculate route dynamically whenever origin, dest, or grid state changes.
  // Only runs when all required inputs are present and a universe is loaded.
  useEffect(() => {
    if (config && selectedOrigin && selectedDest) {
      calculateActiveRoute(payloadText);
    }
  }, [config, selectedOrigin, selectedDest, killedNodes, killedLinks]);

  return <Layout />;
}

export default App;
