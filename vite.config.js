import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true
  },
  preview: {
    host: '0.0.0.0',
    allowedHosts: ['ekhaya-k53-live-pilot.onrender.com', 'ekhaya-k53-staging.onrender.com']
  }
});
