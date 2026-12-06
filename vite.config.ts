import fs from 'node:fs'
import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

function scanPublicModels(rootDir: string): string[] {
  const modelsDir = path.resolve(rootDir, 'public/models')
  if (!fs.existsSync(modelsDir)) return []
  return fs
    .readdirSync(modelsDir)
    .filter((name) => name.toLowerCase().endsWith('.glb'))
    .map((name) => `/models/${name}`)
}

function modelsManifestPlugin(): Plugin {
  let rootDir = process.cwd()
  return {
    name: 'home-decor-models-manifest',
    configResolved(config) {
      rootDir = config.root
    },
    configureServer(server) {
      server.middlewares.use('/models-manifest.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
        res.end(JSON.stringify({ models: scanPublicModels(rootDir) }))
      })
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'models-manifest.json',
        source: JSON.stringify({ models: scanPublicModels(rootDir) }),
      })
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), modelsManifestPlugin()],
  server: {
    port: 5173,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          r3f: ['@react-three/fiber', '@react-three/drei'],
        },
      },
    },
  },
})
