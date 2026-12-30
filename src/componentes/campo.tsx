import type { ReactNode } from "react";

/** Etiqueta, ayuda y error de un campo, ya conectados para lectores de pantalla. */
export function Campo({ id, etiqueta, ayuda, error, children }: {
  id: string;
  etiqueta: string;
  ayuda?: string;
  error?: string;
  children: (props: { id: string; name: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode;
}) {
  const describe = [ayuda && `${id}-ayuda`, error && `${id}-error`].filter(Boolean).join(" ");
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      {ayuda && <p className="ayuda" id={`${id}-ayuda`}>{ayuda}</p>}
      {children({ id, name: id, "aria-describedby": describe || undefined, "aria-invalid": error ? true : undefined })}
      {error && <p className="error" id={`${id}-error`}>{error}</p>}
    </div>
  );
}
