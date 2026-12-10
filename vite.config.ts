import legacy from '@vitejs/plugin-legacy';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      legacy({
        targets: ['firefox 48'],
      }),
      // Exclude public/assets/aistudio screenshots from dist/ and copy src/assets if present
      {
        name: 'kaios-dist-cleanup',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(__dirname, 'dist');
          const aistudioDir = path.resolve(distDir, 'assets', 'aistudio');
          if (fs.existsSync(aistudioDir)) {
            fs.rmSync(aistudioDir, { recursive: true, force: true });
          }
          const distAssetsDir = path.resolve(distDir, 'assets');
          if (fs.existsSync(distAssetsDir) && fs.readdirSync(distAssetsDir).length === 0) {
            fs.rmdirSync(distAssetsDir);
          }

          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distSrcAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distSrcAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
