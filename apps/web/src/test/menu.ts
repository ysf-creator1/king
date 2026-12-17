import { fireEvent, screen } from "@testing-library/react";
import { strings } from "../i18n";

/** Ana ekrandan King'in sayfasına gider: Kart oyunları → King. */
export function openKingPage(): void {
  fireEvent.click(screen.getByRole("button", { name: new RegExp(strings.sections.cards) }));
  fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${strings.games.king.name}`) }));
}
