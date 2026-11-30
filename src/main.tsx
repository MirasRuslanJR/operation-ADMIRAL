import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/manrope';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/oswald';
import '@fontsource-variable/roboto-condensed';
import '@fontsource-variable/roboto-condensed/wght-italic.css';
import './index.css';
import './arena.css';
import App from './App';
import { bootstrap } from './sync/session';

void bootstrap();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
