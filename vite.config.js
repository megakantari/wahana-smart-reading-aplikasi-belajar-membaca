import { defineConfig } from 'vite'; import react from '@vitejs/plugin-react';
export default defineConfig({ root:'client', plugins:[react()], publicDir:'public', build:{ outDir:'../dist', emptyOutDir:true, copyPublicDir:true, assetsInlineLimit:0 }, server:{ fs:{ allow:['..'] }, proxy:{ '/api':'http://localhost:3000' } } });
