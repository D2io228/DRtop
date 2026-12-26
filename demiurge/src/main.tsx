import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import './ui/theme.css';
import './ui/controls.css';
import './ui/shell.css';
import './ui/panels.css';
import './ui/map.css';
import './ui/population.css';
import './ui/kingdoms.css';
import './ui/powers.css';
import './ui/houses.css';
import './ui/chronicle.css';
import './ui/legends.css';
import './ui/stats.css';
import './ui/responsive.css';
import './ui/creator.css';

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root element');

// Errors caught by a panel's boundary are reported to the Dev Console by the boundary itself.
createRoot(container, { onCaughtError: () => {} }).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
