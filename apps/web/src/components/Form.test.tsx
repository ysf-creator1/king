import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NumberRow } from "./Form";

function setup(value = 11) {
  const onChange = vi.fn();
  render(
    <ul>
      <NumberRow
        name="Kaç el"
        presets={[5, 7, 11]}
        min={1}
        max={99}
        value={value}
        labelOf={(n) => `${n} el`}
        text={{ other: "Başka", less: "Azalt", more: "Artır", done: "Tamam" }}
        onChange={onChange}
      />
    </ul>,
  );
  fireEvent.click(screen.getByRole("button", { name: /Kaç el/ }));
  return onChange;
}

describe("Serbest sayı satırı", () => {
  it("hızlı seçenek seçer", () => {
    const onChange = setup();
    fireEvent.click(screen.getByRole("radio", { name: "7 el" }));
    expect(onChange).toHaveBeenCalledWith(7);
  });

  it("− / + ile istenen sayı", () => {
    const onChange = setup();
    fireEvent.click(screen.getByRole("button", { name: "Artır" }));
    fireEvent.click(screen.getByRole("button", { name: "Artır" }));
    fireEvent.click(screen.getByRole("button", { name: "Tamam" }));
    expect(onChange).toHaveBeenCalledWith(13);
  });

  it("yazılan sayı aralığa sıkıştırılır, sınırda düğme kapanır", () => {
    const onChange = setup(1);
    expect(screen.getByRole("button", { name: "Azalt" })).toBeDisabled();
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "250" } });
    fireEvent.click(screen.getByRole("button", { name: "Tamam" }));
    expect(onChange).toHaveBeenCalledWith(99);
  });
});
