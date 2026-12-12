import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Reads .env, .env.local, .env.[mode] as well as the real environment.
  const env = loadEnv(mode, process.cwd(), '')

  // ---------------------------------------------------------------------------
  // Backend API addresses: the one place to change them.
  //
  // BACKEND_URL: where the FastAPI backend runs. In development, Vite forwards the site's
  //   /api/... calls here. Override with BACKEND_URL=http://host:port (API_PROXY_TARGET also works).
  // API_BASE_URL: what the browser calls for every API request and uploaded picture.
  //   "/api" (the default) goes through Vite's proxy in development and nginx in production
  //   (nginx.conf forwards /api/ to the backend). Set a full address, e.g.
  //   API_BASE_URL=https://api.swahasree.com, only when the site calls the backend directly
  //   (the backend then has to allow this site in CORS). VITE_API_URL still works too.
  // ---------------------------------------------------------------------------
  // Default: the backend on this machine (uvicorn on port 6767, the same one ngrok exposes). Going
  // through the ngrok tunnel from here only adds a round trip over the internet, and its free plan
  // drops connections ("socket disconnected before secure TLS connection was established").
  // Point it elsewhere with BACKEND_URL in .env.development.local, e.g. the ngrok address.
  const BACKEND_URL = env.BACKEND_URL || env.API_PROXY_TARGET || 'http://127.0.0.1:6767'
  const API_BASE_URL = (env.API_BASE_URL || env.VITE_API_URL || '/api').replace(/\/+$/, '')

  return {
    plugins: [
      react(),
      babel({ presets: [reactCompilerPreset()] }),
    ],
    // Baked into the app at build time; src/lib/api.ts reads it.
    define: {
      __API_BASE_URL__: JSON.stringify(API_BASE_URL),
    },
    // Development: find and pre-bundle every dependency at start-up, including those only the
    // lazily loaded pages import. Otherwise Vite discovers them on the first visit to such a page,
    // re-bundles and force-reloads the browser, which shows as a white screen.
    optimizeDeps: {
      entries: ['index.html', 'src/**/*.tsx'],
      include: ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'react-router', 'lucide-react'],
    },
    server: {
      // Compile the app shell and the pages as soon as the server starts, not on first visit.
      warmup: {
        clientFiles: ['./src/main.tsx', './src/App.tsx', './src/pages/*.tsx'],
      },
      // In development the site calls /api/... and Vite forwards it to the backend,
      // so the browser sees one origin and no CORS setup is needed.
      proxy: {
        '/api': {
          target: BACKEND_URL,
          changeOrigin: true,
          // ngrok's free plan answers browser requests with a "You are about to visit" HTML page
          // instead of the API's JSON unless this header is sent. Other hosts just ignore it.
          headers: { 'ngrok-skip-browser-warning': 'true' },
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
      },
    },
  }
})
