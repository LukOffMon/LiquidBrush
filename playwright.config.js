// Tests de extremo a extremo: abren la app real en un servidor local
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  timeout: 30000,
  retries: process.env.CI ? 1 : 0,
  // La app se escribe en español; las pruebas de idiomas cambian el locale cuando lo necesitan
  // La pregunta «¿teléfono o PC?» sale una vez por dispositivo: aquí va ya contestada (tests/movil.spec.js la prueba)
  use: {
    baseURL: 'http://127.0.0.1:4173/',
    locale: 'es-ES',
    storageState: {
      cookies: [],
      origins: ['http://127.0.0.1:4173', 'http://localhost:4173'].map((origin) => ({ origin, localStorage: [{ name: 'liquidbrush:pantalla-preguntada', value: 'true' }] }))
    }
  },
  webServer: {
    command: 'python3 -m http.server 4173 --bind 127.0.0.1',
    url: 'http://127.0.0.1:4173/',
    reuseExistingServer: !process.env.CI,
    stdout: 'ignore',
    stderr: 'ignore'
  },
  projects: [
    { name: 'movil', use: { ...devices['Pixel 7'] } },
    { name: 'escritorio', use: { viewport: { width: 1440, height: 900 } } },
    // Otros motores, solo con NAVEGADORES=1. WebKit de escritorio se parece a Safari, pero no sustituye a un iPhone real
    ...(process.env.NAVEGADORES ? [
      { name: 'webkit', testMatch: 'auditoria.spec.js', use: { ...devices['iPhone 14'] } },
      { name: 'firefox', testMatch: 'auditoria.spec.js', use: { ...devices['Desktop Firefox'] } }
    ] : [])
  ]
});
