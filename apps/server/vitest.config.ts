import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "server",
    environment: "node",
    include: ["test/**/*.test.ts"],
    // Dört istemcili tam parti testi gerçek soketlerle oynar.
    testTimeout: 30_000,
  },
});
