import { describe, expect, it } from "vitest";
import { boxAt, chooseCorner, CORNER_W, isFree, pageCorner } from "./place";

const box = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom });

describe("kenardaki Dayı'nın yeri", () => {
  it("boş ekranda sağ kenarda durur; dolu yere gelmez", () => {
    const empty = chooseCorner([], [], 390, 844);
    expect(empty.left).toBe(390 - CORNER_W - 2);
    const blocked = [box(300, 400, 390, 700)];
    const spot = chooseCorner(blocked, [], 390, 844);
    expect(spot.crowded).toBe(false);
    expect(isFree(boxAt(spot.left, spot.top), blocked)).toBe(true);
  });

  it("boş tahtaya ancak başka yer yoksa girer; hiç yer yoksa söyler", () => {
    const board = box(0, 100, 390, 700);
    expect(isFree(boxAt(...(Object.values(chooseCorner([], [board], 390, 844)).slice(0, 2) as [number, number])), [board])).toBe(true);
    expect(chooseCorner([], [box(0, 0, 390, 844)], 390, 844).crowded).toBe(false);
    expect(chooseCorner([box(0, 0, 390, 844)], [], 390, 844).crowded).toBe(true);
  });

  it("kayan sayfada: içerik darsa yan boşlukta, değilse başlıkta, başlık doluysa köşede", () => {
    const header = box(0, 0, 390, 70);
    expect(pageCorner(header, [], box(180, 0, 660, 2000), 844, 390)).toMatchObject({ crowded: false });
    expect(pageCorner(header, [], box(0, 0, 390, 2000), 390, 844)).toMatchObject({ top: 18 });
    expect(pageCorner(header, [box(340, 20, 385, 60)], box(0, 0, 390, 2000), 390, 844)).toBeNull();
  });
});
