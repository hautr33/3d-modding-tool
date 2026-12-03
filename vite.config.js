import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  base: '/3d-modding-tool/',
  plugins: [react()],
  assetsInclude: ['**/*.wasm', '**/*.x', '**/*.tga'],
});