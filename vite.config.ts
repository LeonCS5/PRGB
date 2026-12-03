import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), {
    name: 'prgb-offline',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const publicFiles = [
        'favicon.svg', 'manifest.webmanifest', 'appearance-boot.js', 'boot-fallback.js', 'boot-fallback.css', 'recorder-worklet.js', 'icons/icon-192.png', 'icons/icon-512.png',
        'icons/icon-maskable-512.png',
        'fonts/inter-latin-wght-normal.woff2', 'fonts/space-grotesk-latin-wght-normal.woff2',
        'fonts/jetbrains-mono-latin-wght-normal.woff2', 'fonts/anton-latin-400-normal.woff2',
        // Typography "technical" (IBM Plex): a saved choice must still render offline
        'fonts/ibm-plex-sans-latin-wght-normal.woff2', 'fonts/ibm-plex-mono-latin-400-normal.woff2',
        'fonts/ibm-plex-mono-latin-600-normal.woff2', 'fonts/ibm-plex-mono-latin-700-normal.woff2'
      ]
      // Lazy chunks (the Supabase client) and the neural engine stay out of the precache: visitors who never
      // open them shouldn't download them, and the game doesn't need them offline. The exception is our own lazy
      // content: the screens, the game and the modals (split off the entry to shorten the first load, but needed offline) and the pieces (src/content/songs). They are
      // recognised by source path, so a new piece or a renamed chunk is covered without touching this list.
      const ownLazyContent = /[\\/]src[\\/](content[\\/]songs[\\/]|components[\\/](RepertoireLibrary|AppearanceScreen|ProgressScreen|TrailScreen|ChordTrainer|ChordDiagram|SessionScreen|SessionStrip|PracticeGame|FreePlay|OnlinePracticeGame|RoomModal|SongSearchModal|AudioSettingsModal|AmpRack|LatencyTest|TestRecorderPanel|DuoSetupModal|FeedbackModal|WelcomeTour|RankingModals|appearance[\\/]|progress[\\/]))/
      const assets = Object.values(bundle).filter((file) => (
        file.fileName.startsWith('assets/') && !file.fileName.startsWith('assets/nam-')
        && !(file.type === 'chunk' && file.name === 'supabase')
        && !(file.type === 'chunk' && file.isDynamicEntry && !(file.facadeModuleId && ownLazyContent.test(file.facadeModuleId)))
      ))
      // The list above is written by hand: a new lazy screen or modal that nobody added to it would work online and
      // open blank offline, so fail the build instead of finding out in the field.
      const missing = Object.values(bundle).flatMap((file) => (
        file.type === 'chunk' && file.isDynamicEntry && file.facadeModuleId
          && /[\\/]src[\\/](components|content)[\\/]/.test(file.facadeModuleId) && !assets.includes(file)
          ? [file.facadeModuleId] : []
      ))
      if (missing.length > 0) {
        this.error(`Lazy chunk(s) of src/components or src/content missing from the offline precache: ${missing.join(', ')}. Add them to ownLazyContent in vite.config.ts.`)
      }
      const shellFiles = ['index.html', ...assets.map((file) => file.fileName), ...publicFiles]
      const template = readFileSync(new URL('./public/sw.js', import.meta.url), 'utf8')
      const hash = createHash('sha256').update(template)
      for (const file of Object.values(bundle)) {
        hash.update(file.type === 'chunk' ? file.code : file.source)
      }
      for (const file of publicFiles) {
        hash.update(readFileSync(new URL(`./public/${file}`, import.meta.url)))
      }
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: template
          .replace('__BUILD_VERSION__', hash.digest('hex').slice(0, 16))
          .replace('__SHELL_FILES__', JSON.stringify(shellFiles)),
      })
    },
  }],
  build: {
    license: { fileName: 'licencas-terceiros.md' },
    rolldownOptions: {
      output: {
        // React changes far less often than the app, so a new release doesn't download it again
        // The Supabase client gets a stable name so the bundle budget doesn't depend on a generated one
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[/\\](react|react-dom|scheduler)[/\\]/ },
            { name: 'supabase', test: /node_modules[/\\]@supabase[/\\]/ },
          ],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api/tabs': {
        target: 'https://www.songsterr.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/tabs/, '/api'),
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
      },
      '/cdn/tabs': {
        target: 'https://dqsljvtekg760.cloudfront.net',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/cdn\/tabs/, ''),
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
      },
      '/cdn2/tabs': {
        target: 'https://d3d3l6a6rcgkaf.cloudfront.net',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/cdn2\/tabs/, ''),
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
      }
    }
  }
})
