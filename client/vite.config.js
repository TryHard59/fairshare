import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));

export default defineConfig(({ mode }) => {
  const { PORT = '4000' } = loadEnv(mode, repositoryRoot, '');
  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      strictPort: true,
      // Proxying the API through the dev server keeps the session cookie first-party, which is
      // how the app is meant to be deployed: client and API behind one origin.
      proxy: { '/api': `http://localhost:${PORT}` },
    },
  };
});
