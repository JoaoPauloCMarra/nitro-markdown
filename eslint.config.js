const { defineConfig } = require("eslint/config");
const tseslint = require("typescript-eslint");
const reactHooks = require("eslint-plugin-react-hooks");

module.exports = defineConfig(
  {
    ignores: [
      "**/node_modules/**",
      "**/build/**",
      "**/nitrogen/generated/**",
      "**/.nitro/**",
      "**/ios/**",
      "**/android/**",
    ],
  },
  tseslint.configs.recommended,
  {
    files: ["packages/nitro-markdown/src/**/*.{ts,tsx}", "apps/example/src/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "error",
    },
  },
);
