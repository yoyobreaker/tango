import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function pwaPrecachePlugin(): Plugin {
  return {
    name: 'pwa-precache-plugin',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      const swPath = path.join(distDir, 'sw.js');
      if (!fs.existsSync(swPath)) return;

      const precacheUrls = new Set<string>([
        '/',
        '/index.html',
        '/manifest.json',
        '/icons/apple-touch-icon.png',
        '/icons/icon-192.png',
        '/icons/icon-512.png',
        '/icons/icon.svg',
      ]);

      const assetsDir = path.join(distDir, 'assets');
      if (fs.existsSync(assetsDir)) {
        for (const file of fs.readdirSync(assetsDir)) {
          precacheUrls.add(`/assets/${file}`);
        }
      }

      const version = `trilingo-se3-${Date.now().toString(36)}`;
      let swContent = fs.readFileSync(swPath, 'utf8');
      swContent = swContent
        .replace(/'__CACHE_VERSION__'/g, JSON.stringify(version))
        .replace(/'__PRECACHE_URLS__'/g, JSON.stringify([...precacheUrls]));

      fs.writeFileSync(swPath, swContent, 'utf8');
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), pwaPrecachePlugin()],
});
