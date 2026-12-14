import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "ai",
    environment: "node",
    include: ["test/**/*.test.ts"],
    // Tam parti ve güç karşılaştırma testleri simülasyondur; paralel çalışırken 5 sn'yi aşabilir.
    testTimeout: 30_000,
  },
});
