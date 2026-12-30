"use client";

import { memoria } from "@/lib/memoria";
import { Ficha } from "./ficha";

export function AlToque() {
  return memoria.tocada && <Ficha p={memoria.tocada} />;
}
