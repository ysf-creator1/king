import { defineConfig, minimal2023Preset } from "@vite-pwa/assets-generator/config";

const felt = "#0E3B2E";

export default defineConfig({
  headLinkOptions: { preset: "2023" },
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: felt } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background: felt } },
  },
  images: ["public/icon.svg"],
});
