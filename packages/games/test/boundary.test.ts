/**
 * Gizli bilgi sınırı: yapay zekâ dosyaları (`<oyun>/ai.ts`) oyunun durumunu içeri alamaz; yalnız
 * görüşü görür. Kural gevşetilirse test kırılır.
 */
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const eslint = new ESLint({ cwd: root });

async function rules(file: string, code: string): Promise<(string | null)[]> {
  const [result] = await eslint.lintText(`${code}\nexport {};\n`, { filePath: fileURLToPath(new URL(`../src/${file}`, import.meta.url)) });
  return (result?.messages ?? []).map((m) => m.ruleId);
}

describe("oyun modüllerinin sınırları", () => {
  it.each([`import type { OkeyState } from "./game.js";`, `import { okeyGame } from "../okey/game.js";`, `import { GAME_MODULES } from "../index.js";`, `import { createGame } from "@king/engine";`])(
    "yapay zekâda yasak: %s",
    async (line) => expect(await rules("okey/ai.ts", line)).toContain("no-restricted-imports"),
  );
  it("yapay zekâ görüşü ve ortak yardımcıları alabilir", async () => {
    const code = `import type { OkeyView } from "./view.js";\nimport { pickRandom } from "../core.js";\nimport { solve } from "../tiles/solver.js";\nexport const x: [OkeyView | null, unknown, unknown] = [null, pickRandom, solve];`;
    expect(await rules("okey/ai.ts", code)).not.toContain("no-restricted-imports");
  });
  it("modüller arayüz kodu alamaz", async () => {
    expect(await rules("okey/game.ts", `import { useState } from "react";`)).toContain("no-restricted-imports");
  });
});
