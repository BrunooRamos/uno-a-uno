"use client";

import { useState } from "react";

export function Copiar({ texto, siFalla = "No se pudo copiar. Mandátelo por WhatsApp." }: { texto: string; siFalla?: string }) {
  const [estado, setEstado] = useState<"" | "bien" | "mal">("");
  return (
    <button type="button" className="enlace" onClick={() => navigator.clipboard.writeText(texto).then(() => setEstado("bien"), () => setEstado("mal"))}>
      <span role="status">
        {estado === "bien" ? "Link copiado" : estado === "mal" ? siFalla : "Copiar el link"}
      </span>
    </button>
  );
}
