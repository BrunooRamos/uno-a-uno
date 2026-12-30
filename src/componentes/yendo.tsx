"use client";

import { useLinkStatus } from "next/link";

/** Va adentro de un Link. Marca que el toque se registró aunque la señal tarde. */
export function Yendo() {
  const { pending } = useLinkStatus();
  return pending && <span className="yendo" hidden />;
}
