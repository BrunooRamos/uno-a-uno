import Link from "next/link";

export default function NoEsta() {
  return (
    <main className="vacio grano">
      <h1>Esto ya no está</h1>
      <p>Puede que la persona haya borrado sus datos.</p>
      <Link href="/gente" className="boton">Ver la gente</Link>
    </main>
  );
}
