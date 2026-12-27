import { createRoot } from 'react-dom/client';
import { AppProvider } from './store.jsx';
import App from './App.jsx';
import Safe from '../shared/Safe.jsx';
import { startMotion } from '../shared/motion.js';

startMotion();

// The earlier version of the site registered a service worker; make sure none is left behind.
if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});

createRoot(document.getElementById('root')).render(<Safe><AppProvider><App /></AppProvider></Safe>);
