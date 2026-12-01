const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  { ignores: ['node_modules/**', 'frontend/**', 'desktop/**', 'dist/**', 'coverage/**', 'public/**', 'uploads/**'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'commonjs', globals: { ...globals.node } },
    rules: {
      'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }],
      'no-empty': ['warn', { allowEmptyCatch: true }],
      'no-console': 'off', // console is the logger until pino replaces it
      // Existing code trips these on purpose or harmlessly; warnings keep them visible without failing lint
      'no-useless-escape': 'warn',
      'no-useless-assignment': 'warn',
      'preserve-caught-error': 'warn',
      'no-control-regex': 'warn', // promptSafety strips control characters on purpose
      'no-misleading-character-class': 'warn', // replyStyle strips emoji glue characters one by one
    },
  },
];
