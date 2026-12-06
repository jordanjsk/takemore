/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

/** Port fixé par `app.run(..., port=5000)` dans backend/app.py. */
const LOCAL_FLASK_ORIGIN = 'http://127.0.0.1:5000'
const PROXY_TARGET_ENV = 'TAKEMORE_DEV_PROXY_TARGET'

function resolveDevProxyTarget(mode: string): string {
  const fileEnv = loadEnv(mode, process.cwd(), '')
  const configured = (
    process.env[PROXY_TARGET_ENV] ||
    fileEnv[PROXY_TARGET_ENV] ||
    ''
  ).trim()
  const target = configured || LOCAL_FLASK_ORIGIN

  let url: URL
  try {
    url = new URL(target)
  } catch {
    throw new Error(
      `${PROXY_TARGET_ENV} doit être une origine absolue. Défaut : ${LOCAL_FLASK_ORIGIN}.`,
    )
  }

  const host = url.hostname.toLowerCase()
  if (host === 'takemore.onrender.com' || host.endsWith('.onrender.com')) {
    throw new Error(
      `Le proxy de développement ne peut pas cibler Render. ` +
        `Retirez ${PROXY_TARGET_ENV} ou indiquez le Flask local (${LOCAL_FLASK_ORIGIN}).`,
    )
  }

  return url.origin
}

export default defineConfig(({ mode }) => {
  const target = resolveDevProxyTarget(mode)
  const proxyOptions = {
    target,
    changeOrigin: true,
    secure: target.startsWith('https://'),
  }

  return {
    plugins: [react()],
    server: {
      port: 3000,
      proxy: {
        '/api': proxyOptions,
        '/admin': proxyOptions,
        '/static': proxyOptions,
      },
    },
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.ts'],
    },
  }
})
