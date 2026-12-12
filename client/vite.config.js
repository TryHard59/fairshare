import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const apiEnvFile = fileURLToPath(new URL('../.env', import.meta.url));

// Only the API's port is read from the server's .env. Loading the whole file into Vite would
// also hand it NODE_ENV=development, which switches production builds to React's development
// bundle.
function apiPort() {
  const values = existsSync(apiEnvFile) ? parseEnv(readFileSync(apiEnvFile, 'utf8')) : {};
  return values.PORT ?? '4000';
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    // Proxying the API through the dev server keeps the session cookie first-party, which is
    // how the app is meant to be deployed: client and API behind one origin.
    proxy: { '/api': `http://localhost:${apiPort()}` },
  },
});
