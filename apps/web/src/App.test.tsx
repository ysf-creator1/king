import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "./App";
import { strings } from "./i18n";

describe("ana menü", () => {
  it("başlık ve üç modu gösterir", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: strings.app.name })).toBeInTheDocument();
    for (const title of [strings.menu.vsComputer, strings.menu.tutor, strings.menu.scorekeeper]) {
      expect(screen.getByRole("button", { name: new RegExp(title) })).toBeInTheDocument();
    }
  });

  it("ayarlar düğmesinin erişilebilir adı vardır", () => {
    render(<App />);
    expect(screen.getByRole("button", { name: strings.app.settings })).toBeInTheDocument();
  });
});
