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
    initializeUniverse,
    updateLiveState,
    calculateActiveRoute,
  } = useStarGridStore();

  // Initialize universe on startup and poll live metrics
  useEffect(() => {
    initializeUniverse().then(() => {
      updateLiveState();
      calculateActiveRoute(payloadText);
    });

    const pollInterval = setInterval(() => {
      updateLiveState();
    }, 10000);

    return () => clearInterval(pollInterval);
  }, []);

  // Update routing path dynamically when origin, dest, or grid states change
  useEffect(() => {
    if (config && selectedOrigin && selectedDest) {
      calculateActiveRoute(payloadText);
    }
  }, [config, selectedOrigin, selectedDest, killedNodes, killedLinks, payloadText]);

  return <Layout />;
}

export default App;
