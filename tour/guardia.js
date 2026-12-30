// En el tour la gente es inventada, pero sus números podrían ser de alguien. WhatsApp y LinkedIn no se abren: se cuenta qué pasaría.
document.addEventListener("click", (e) => {
  const link = e.target.closest?.("a[href]");
  if (!link || !/^(wa\.me|(www\.)?linkedin\.com)$/.test(link.hostname)) return;
  e.preventDefault();
  e.stopPropagation();
  const mensaje = new URL(link.href).searchParams.get("text");
  const nota = document.createElement("p");
  nota.setAttribute("role", "status");
  nota.textContent = mensaje ? `Tour: acá se abre WhatsApp con este mensaje: «${mensaje}»` : link.hostname === "wa.me" ? "Tour: acá se abre WhatsApp." : "Tour: acá se abre su LinkedIn.";
  nota.style.cssText = "position:fixed;inset:0 0 auto;z-index:99;padding:1rem 1.25rem;background:#f4581c;color:#0b0b0f;font-weight:600;overflow-wrap:anywhere";
  document.body.append(nota);
  setTimeout(() => nota.remove(), 6000);
}, true);
