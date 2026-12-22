import { createRoot } from 'react-dom/client';
import App from './App';
import { hasBundledDemo } from './platform';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/manrope';
import './styles.css';

createRoot(document.getElementById('root')!).render(<App />);

if (import.meta.env.PROD && !hasBundledDemo && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}
