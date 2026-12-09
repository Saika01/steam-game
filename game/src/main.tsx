import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { record, watchClicks } from './journal';
import './styles.css';

watchClicks();
record('page-open', { width: innerWidth, height: innerHeight });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
