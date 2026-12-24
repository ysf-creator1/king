import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

const PLATFORM_IMPORTS = ["react", "react/*", "react-dom", "react-dom/*", "react-native", "expo", "expo-*", "@king/web", "@king/web/*"];

const AI_BOUNDARY =
  "Yapay zekâ yalnız PlayerView görür (docs/AI.md §1). Yalnız '@king/engine/view' içeri alınabilir. Bu kuralı gevşetme.";

const GAME_AI_BOUNDARY = "Yapay zekâ yalnız oyuncunun görüşünü görür: oyunun durumu (game.ts) içeri alınamaz. Bu kuralı gevşetme.";

export default tseslint.config(
  {
    ignores: ["**/node_modules/**", "**/dist/**", "**/dev-dist/**", "**/playwright-report/**", "**/test-results/**", "design/**", "**/vitrin-sonuc/**"],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { ecmaVersion: 2023, sourceType: "module" },
    rules: {
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },

  // Oyun motoru: saf TypeScript, platform kodu yok.
  {
    files: ["packages/engine/src/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: PLATFORM_IMPORTS, message: "Motor saf TypeScript kalır; arayüz ya da platform kodu import etmez." },
            { group: ["@king/ai", "@king/ai/*"], message: "Motor yapay zekâya bağımlı olamaz." },
          ],
        },
      ],
    },
  },

  // Yapay zekâ: gizli bilgi yasağı mimariyle zorlanır.
  {
    files: ["packages/ai/src/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "@king/engine", message: AI_BOUNDARY },
            { name: "@king/engine/view", importNames: ["GameState"], message: AI_BOUNDARY },
          ],
          patterns: [
            { group: ["@king/engine/*", "!@king/engine/view"], message: AI_BOUNDARY },
            { regex: "(^|/)engine/src(/|$)", message: AI_BOUNDARY },
            { group: PLATFORM_IMPORTS, message: "Yapay zekâ saf TypeScript kalır; arayüz kodu import etmez." },
          ],
        },
      ],
    },
  },

  // Yeni oyunlar: saf TypeScript; yapay zekâ dosyaları yalnız görüşü görür.
  {
    files: ["packages/games/src/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: [...PLATFORM_IMPORTS, "@king/ai", "@king/ai/*", "@king/protocol", "node:*"], message: "Oyun modülleri saf TypeScript kalır." }] },
      ],
    },
  },
  {
    files: ["packages/games/src/**/ai.ts", "packages/games/src/**/ai/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: [...PLATFORM_IMPORTS, "@king/ai", "@king/ai/*", "@king/protocol", "@king/engine", "@king/engine/*"], message: GAME_AI_BOUNDARY },
            { regex: "/(game|index)(\\.js)?$", message: GAME_AI_BOUNDARY },
          ],
        },
      ],
    },
  },

  // Çevrimiçi protokol: istemciye yalnız PlayerView gider; GameState'i taşıyan mesaj tanımlanamaz.
  {
    files: ["packages/protocol/src/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "@king/engine", message: "Protokol yalnız '@king/engine/view' görür (SPEC §11: istemciye yalnız PlayerView)." },
            { name: "@king/engine/view", importNames: ["GameState"], message: "Protokol GameState taşıyamaz." },
          ],
          patterns: [
            { group: ["@king/engine/*", "!@king/engine/view"], message: "Protokol yalnız '@king/engine/view' görür." },
            { group: [...PLATFORM_IMPORTS, "@king/ai", "@king/ai/*"], message: "Protokol saf TypeScript kalır." },
          ],
        },
      ],
    },
  },

  // Web uygulaması
  {
    files: ["apps/web/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    languageOptions: { globals: { ...globals.browser } },
    rules: { ...reactHooks.configs.recommended.rules },
  },
  {
    files: ["**/*.config.{js,ts}", "apps/web/e2e/**/*.ts", "apps/web/vitrin/**/*.ts", "**/test/**/*.ts", "scripts/**/*.mjs"],
    languageOptions: { globals: { ...globals.node } },
  },
);
