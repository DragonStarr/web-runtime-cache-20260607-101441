import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from 'sonner';

// @ts-expect-error -- generated auth module, no type declarations available
import { SessionProvider } from '@auth/create/react';
import RyadomApp from '../components/RyadomApp';
import './global.css';

declare global {
  interface Window {
    __reactRouterDataRouter?: {
      createRoutesForHMR: (...args: unknown[]) => unknown[];
      _internalSetRoutes: (...args: unknown[]) => void;
      _updateRoutesForHMR: (...args: unknown[]) => void;
      revalidate: () => Promise<void>;
    };
  }
}

if (import.meta.hot && !window.__reactRouterDataRouter) {
  window.__reactRouterDataRouter = {
    createRoutesForHMR: () => [],
    _internalSetRoutes: () => {},
    _updateRoutesForHMR: () => {},
    revalidate: async () => {},
  };
}

const root = document.createElement('div');
root.id = 'ryadom-root';
document.body.replaceChildren(root);

createRoot(root).render(
  <StrictMode>
    <SessionProvider>
      <RyadomApp />
      <Toaster position={window.innerWidth < 768 ? 'top-center' : 'bottom-right'} />
    </SessionProvider>
  </StrictMode>,
);
