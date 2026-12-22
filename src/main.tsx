// Polyfills MUST be the very first import so they execute before React, App, or pdf.js
import './polyfills';
import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from './components/ErrorBoundary';
import { installDeployRecoveryListeners } from './utils/chunkRecovery';
import App from './App.tsx';
import './index.css';

installDeployRecoveryListeners();

const rootElement = document.getElementById('root');

if (rootElement) {
  try {
    createRoot(rootElement).render(
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? `${err.name}: ${err.message}`
        : 'Erro ao iniciar o Shino Stories neste dispositivo.';
    rootElement.textContent = `Não foi possível abrir o Shino Stories. Detalhes: ${message}`;
  }
}
