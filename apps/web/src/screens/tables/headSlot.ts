import { createContext } from "react";

/** Üst çubuğun ortasındaki yer: kurullar koz/renk rozetini buraya koyar (ModuleTable verir). */
export const HeadSlot = createContext<HTMLElement | null>(null);
