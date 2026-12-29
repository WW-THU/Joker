import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  const isPages = mode === 'pages';
  const deployMode = process.env.VITE_DEPLOY_MODE || (isPages ? 'p2p' : 'socket');
  const rawBase = process.env.VITE_BASE_PATH || (isPages ? '/cookie/' : '/');
  const normalizedBase = rawBase.replace(/\/+/g, '/');
  const basePath = normalizedBase.endsWith('/') ? normalizedBase : `${normalizedBase}/`;

  return {
    root: path.resolve(__dirname, 'client'),
    base: basePath,
    define: {
      'import.meta.env.VITE_DEPLOY_MODE': JSON.stringify(deployMode),
    },
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@shared': path.resolve(__dirname, 'shared'),
        '@engine': path.resolve(__dirname, 'server/engine'),
      },
    },
    server: {
      port: 5173,
      host: true,
      proxy: {
        '/socket.io': {
          target: 'http://localhost:3000',
          ws: true,
          changeOrigin: true,
        },
        '/api': {
          target: 'http://localhost:3000',
          changeOrigin: true,
        },
      },
    },
    build: {
      outDir: path.resolve(__dirname, 'dist/client'),
      emptyOutDir: true,
    },
  };
});
