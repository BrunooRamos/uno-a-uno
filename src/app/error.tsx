"use client";

export default function Fallo({ retry }: { retry: () => void }) {
  return (
    <main className="vacio grano">
      <h1>No se pudo cargar</h1>
      <p>Puede ser la señal. Probá de nuevo en unos segundos.</p>
      <button className="boton" onClick={() => retry()}>Reintentar</button>
    </main>
  );
}
