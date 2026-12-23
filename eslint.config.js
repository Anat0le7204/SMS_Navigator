import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import pluginVue from "eslint-plugin-vue";
import globals from "globals";
import tseslint from "typescript-eslint";

export default [
  {
    ignores: [
      "dist/**",
      "node_modules/**",
      "data/**",
      "docs/**",
      "tools/**",
      "artifacts/**",
      "playwright-report/**",
      "test-results/**",
      "coverage/**",
      "src/styles/**",
      "src/assets/**",
      "src/vite-env.d.ts"
    ]
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...pluginVue.configs["flat/recommended"],
  {
    files: ["**/*.vue"],
    languageOptions: {
      parserOptions: {
        parser: tseslint.parser,
        extraFileExtensions: [".vue"]
      }
    }
  },
  {
    files: ["src/**/*.{ts,vue}"],
    languageOptions: {
      globals: globals.browser
    }
  },
  {
    files: [
      "*.{js,mjs,cjs,ts}",
      "scripts/**/*.{js,mjs,ts}",
      "tests/**/*.ts",
      "vite.config.ts",
      "vitest.config.ts",
      "playwright.config.ts"
    ],
    languageOptions: {
      globals: globals.node
    }
  },
  prettier
];
