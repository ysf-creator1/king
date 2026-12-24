import { kindFrom } from "@king/games";
import { describe, expect, it } from "vitest";
import { readyMelds } from "./ready";

const T = (name: string) => kindFrom("ylbr".indexOf(name[0]!), Number(name.slice(1)));
const OKEY = T("b9");
/** "r5 r6 . y1": nokta boş yuva. */
const slots = (text: string) => text.split(" ").map((x) => (x === "." ? null : T(x)));
const ready = (text: string, cols = 10) => readyMelds(slots(text), cols, OKEY).map((g) => [...g].sort((a, b) => a - b));
const tiles = (text: string) => text.split(" ").map(T).sort((a, b) => a - b);

describe("kastet: ıstakadaki hazır perler", () => {
  it("boşlukla ayrılmış perleri bulur, yarım peri bulmaz", () => {
    expect(ready("r5 r6 r7 . y1 l1 b1 . y4 y5")).toEqual([tiles("r5 r6 r7"), tiles("y1 l1 b1")]);
  });
  it("bitişik perleri ayırır, yanındaki fazla taşı almaz", () => {
    expect(ready("r5 r6 r7 y1 l1 b1 y4")).toEqual([tiles("r5 r6 r7"), tiles("y1 l1 b1")]);
    expect(ready("y12 r5 r6 r7 r8")).toEqual([tiles("r5 r6 r7 r8")]);
  });
  it("satır sonunda bölünen taşlar per sayılmaz; okey yerini tutar", () => {
    expect(ready("y1 . r5 r6 r7 .", 4)).toEqual([]);
    expect(ready("r5 b9 r7")).toEqual([tiles("r5 b9 r7")]);
    expect(ready("r12 r13 r1")).toEqual([]);
  });
});
