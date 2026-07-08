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
  } = useStarGridStore();

  // Initialize the universe config from the backend on mount
  useEffect(() => {
    initializeUniverse();
  }, [initializeUniverse]);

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
