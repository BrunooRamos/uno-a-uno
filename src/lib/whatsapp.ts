/** Sin número, WhatsApp pregunta a quién mandárselo. */
export const linkWhatsapp = (numero: string | null, texto: string) =>
  `https://wa.me/${numero ?? ""}?text=${encodeURIComponent(texto)}`;

export const primerNombre = (nombre: string) => nombre.trim().split(/\s+/)[0];
