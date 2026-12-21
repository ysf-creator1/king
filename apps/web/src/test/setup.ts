import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import { preloadAllGames } from "../screens/tables/registry";

afterEach(() => cleanup());

// Oyun tahtaları ayrı dosyada iner (screens/tables/lazyPart.tsx); testler anında çizim bekler.
await preloadAllGames();
