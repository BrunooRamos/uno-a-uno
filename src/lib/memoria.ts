import type { PersonaPublica } from "@/lib/personas";

/** La última persona que se tocó en la lista, para mostrarla al instante mientras llega su página. */
export const memoria: { tocada: PersonaPublica | null } = { tocada: null };

const CLAVE = "uno-link-guardado";

/** Anota en este teléfono que la persona ya tiene su link privado. Va por persona: otro perfil lo vuelve a ver. */
export function guardeLink(id: string) {
  try {
    localStorage.setItem(CLAVE, id);
  } catch {
    // Con el almacenamiento bloqueado, el aviso sigue apareciendo. Molesta, pero nadie pierde su link.
  }
}
export function linkGuardado(id: string) {
  try {
    return localStorage.getItem(CLAVE) === id;
  } catch {
    return false;
  }
}
