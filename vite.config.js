// Dua hasil dari tampilan yang sama:
//   npm run build        -> dist/ untuk server Node
//   npm run build:gas    -> docs/ untuk GitHub Pages + Google Apps Script
import { defineConfig } from 'vite'; import react from '@vitejs/plugin-react'; import path from 'node:path';
const at = p => path.resolve(import.meta.dirname, p), halaman = ['index', 'siswa', 'tutor', 'orangtua', 'admin', 'proyektor', 'laporan', 'sertifikat'];
export default defineConfig(({ mode }) => mode === 'gas'
  ? { root:at('pages'), base:'./', plugins:[react()], publicDir:at('client/public'), resolve:{ alias:{ '#transport':at('client/src/transport/gas.js') } }, build:{ outDir:at('docs'), emptyOutDir:false, assetsInlineLimit:0, modulePreload:{ polyfill:false }, chunkSizeWarningLimit:1200, rollupOptions:{ input:Object.fromEntries(halaman.map(h => [h, at(`pages/${h}.html`)])) } }, server:{ fs:{ allow:[at('.')] } } }
  : { root:'client', plugins:[react()], publicDir:'public', resolve:{ alias:{ '#transport':at('client/src/transport/node.js') } }, build:{ outDir:'../dist', emptyOutDir:true, copyPublicDir:true, assetsInlineLimit:0 }, server:{ fs:{ allow:['..'] }, proxy:{ '/api':'http://localhost:3000' } } });
