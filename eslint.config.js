import globals from 'globals';
export default [
  { files: ['src/**/*.js'], languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.browser } }, rules: { 'no-undef': 'error', 'no-unused-vars': 'off' } },
  { files: ['tests/**/*.js', 'tools/**/*.js'], languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.node } }, rules: { 'no-undef': 'error' } },
];
