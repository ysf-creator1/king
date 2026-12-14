/**
 * Gizli bilgi sınırı (docs/AI.md §1): packages/ai, GameState'e ve motorun
 * iç dosyalarına erişemez. Bu test ESLint kuralının yerinde ve çalışır
 * olduğunu doğrular; kural gevşetilirse test kırılır.
 */
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const aiFile = fileURLToPath(new URL("../src/__boundary_probe__.ts", import.meta.url));

async function lintAi(code: string): Promise<string[]> {
  const eslint = new ESLint({ cwd: root });
  const [result] = await eslint.lintText(code, { filePath: aiFile });
  return (result?.messages ?? []).map((m) => m.ruleId ?? m.message);
}

describe("yapay zekâ bilgi sınırı", () => {
  it("@king/engine/view içeri alınabilir", async () => {
    const rules = await lintAi(`import type { PlayerView } from "@king/engine/view";\nexport type T = PlayerView;\n`);
    expect(rules).not.toContain("no-restricted-imports");
  });

  it.each([
    `import type { GameState } from "@king/engine";`,
    `import { fullDeck } from "@king/engine";`,
    `import type { GameState } from "@king/engine/src/state";`,
    `import type { GameState } from "../../engine/src/state.js";`,
    `import type { GameState } from "@king/engine/view";`,
  ])("yasak: %s", async (line) => {
    const rules = await lintAi(`${line}\nexport {};\n`);
    expect(rules).toContain("no-restricted-imports");
  });
});
