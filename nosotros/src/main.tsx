import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/inter';
import i18n from './i18n';
import './styles.css';
import App from './App';
import { AuthProvider } from './lib/auth';
import { initTheme } from './lib/theme';
import { registerSW } from './lib/push';

initTheme();
registerSW();
document.title = i18n.t('app.name');

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
