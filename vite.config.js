import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function serviceWorker() {
  return {
    name: 'service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const publicFiles = readdirSync('public')
      const built = Object.keys(bundle).filter((file) => file !== 'index.html')
      const files = JSON.stringify(['./', ...publicFiles, ...built])
      const template = readFileSync('pwa/sw.js', 'utf8')
      const hash = createHash('sha256').update(files).update(template).update(readFileSync('index.html'))
      publicFiles.forEach((file) => hash.update(readFileSync(`public/${file}`)))
      const source = template.replace('__VERSION__', hash.digest('hex').slice(0, 10)).replace('__FILES__', files)
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorker()],
  base: './',
})
