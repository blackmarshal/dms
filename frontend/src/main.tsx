import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './index.css';

// ─── Startup: Attempt token refresh on load (§10.2) ──────────────────────────
// This silently tries to restore auth state using the httpOnly cookie.
// Failure is handled gracefully — user sees login page.

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
