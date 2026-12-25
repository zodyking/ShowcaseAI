import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
const at = (f) => fileURLToPath(new URL(f, import.meta.url));
export default {
  plugins: [react()], server: { port: 5199, fs: { allow: ['..'] }, proxy: Object.fromEntries(['/api', '/media', '/live', '/film'].map((p) => [p, { target: 'http://127.0.0.1:8899', headers: { 'x-showcase': 'dev' } }])) },
  build: { outDir: 'dist', emptyOutDir: true, rollupOptions: { input: { app: at('index.html'), render: at('render.html') } } },
};
