import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      // TWO RULES TURNED DOWN BECAUSE WHAT THEY FLAG HERE IS DELIBERATE, and
      // they were flagging it four hundred and thirty-eight times, which is
      // how a lint report stops being read at all.
      //
      // The formulas on the slides are written with non-breaking spaces
      // around their operators, "x + 1" with U+00A0, so that a line never
      // wraps between a sign and the term it belongs to. Every one of the
      // twenty-four hits was inside JSX text, in a formula, on purpose.
      // skipTemplates too: the nine that were left are a non-breaking space
      // before an arrow inside a template literal, `slide ${n}\u00a0→`, so
      // the arrow never wraps onto a line of its own. Same intent as the
      // formulas, different kind of string.
      'no-irregular-whitespace': ['error', { skipJSXText: true, skipTemplates: true }],
      // Every read and write of localStorage in this project sits inside
      // try/catch with an empty catch, because a private window, a cleared
      // site and a blocked third-party context all throw and none of them
      // is an error the reader should be told about. That accounted for 214
      // of the 214 empty blocks.
      'no-empty': ['error', { allowEmptyCatch: true }],
      // And the catch binding those empty blocks still have to declare on
      // the older syntax is not an unused variable anybody can act on.
      'no-unused-vars': ['error', { caughtErrors: 'none',
        argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // A RULE ABOUT THE DEV SERVER, NOT ABOUT THE SHIPPED CODE. It asks
      // that a file export components and nothing else, so that hot reload
      // can swap it without losing state. This project exports a palette
      // helper or a shared constant beside a component in sixty places on
      // purpose, and none of it affects what is built. Sixty errors that
      // nobody can act on are sixty reasons not to read the report, and the
      // report is where `pi is not defined` had been sitting unread.
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    // The build tools and the tests run in Node, not in a browser.
    files: ['tools/**/*.{js,mjs}', 'vite.config.js', '**/*.test.mjs'],
    languageOptions: { globals: { ...globals.node } },
    rules: { 'react-refresh/only-export-components': 'off' },
  },
])
