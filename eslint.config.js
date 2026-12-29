// ESLint: errores reales (variables sin definir, código inalcanzable…), sin reglas de estilo
import js from '@eslint/js';
import globals from 'globals';

export default [
  // Lo que genera wrangler dev en local y los .min (tools/minify.mjs) no son código que se edite
  { ignores: ['cuentas/.wrangler/**', 'cuentas/node_modules/**', '*.min.js'] },
  {
    // Herramientas en Node (tools/*.mjs)
    files: ['tools/**/*.mjs'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...globals.node } }
  },
  js.configs.recommended,
  {
    files: ['app.js', 'ano.js', 'extras.js', 'materia.js', 'partitura.js', 'tools/laboratorio/*.js', 'hola/**/*.js'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'script', globals: { ...globals.browser } },
    rules: {
      'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }]
    }
  },
  {
    // La pantalla para teles se sirve tal cual: con ES5 el linter avisa de lo que una tele vieja no entiende
    files: ['tv/*.js'],
    languageOptions: { ecmaVersion: 5, sourceType: 'script', globals: { ...globals.browser } },
    rules: { 'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }] }
  },
  {
    files: ['sw.js'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'script', globals: { ...globals.serviceworker } }
  },
  {
    // Worker de cuentas (Cloudflare Workers: módulos ES con APIs web)
    files: ['cuentas/src/**/*.js'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...globals.serviceworker } }
  },
  {
    // Pruebas del Worker contra wrangler dev (Node)
    files: ['cuentas/test/**/*.mjs'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...globals.node } }
  },
  {
    files: ['tests/**/*.js', 'playwright.config.js'],
    // page.evaluate() corre en el navegador: también valen document, localStorage…
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...globals.node, ...globals.browser } }
  }
];
