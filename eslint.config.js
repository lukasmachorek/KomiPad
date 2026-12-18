const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    settings: {
      react: {
        version: '19.3',
      },
    },
    ignores: ['dist/*', 'ios/*', 'android/*', 'modules/*/ios/*'],
  },
]);
