"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import type { Estado } from "@/app/acciones";

/**
 * React vacía el formulario cuando termina una acción, también si hubo errores.
 * Despacharla desde onSubmit conserva lo escrito; `action` queda para cuando todavía no cargó el JS.
 */
export function useFormulario(accion: (e: Estado, fd: FormData) => Promise<Estado>) {
  const [estado, despachar, enviando] = useActionState(accion, {});
  return {
    estado,
    enviando,
    formulario: {
      action: despachar,
      onSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const datos = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => despachar(datos));
      },
    },
  };
}
