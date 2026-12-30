"use client";

import { useId, type MouseEvent } from "react";
import { DIAS, TEMAS } from "@/lib/evento";

/** Dónde se para cada columna, en unidades del dibujo. */
const LUGAR = [[42, 284], [104, 258], [166, 292], [228, 262], [290, 294], [350, 266]];
const A = 25;
const D = 14;
const BASE = 34;

const puntos = (p: number[][]) => p.map((q) => q.join(",")).join(" ");

function Definiciones({ uid }: { uid: string }) {
  return (
    <defs>
      <filter id={`${uid}d`} x="-50%" y="-100%" width="200%" height="300%"><feGaussianBlur stdDeviation="3.2" /></filter>
      <pattern id={`${uid}g`} width="96" height="96" patternUnits="userSpaceOnUse"><image href="/grano.png" width="96" height="96" /></pattern>
    </defs>
  );
}

const Sombra = ({ x, y, a = A, d = D }: { x: number; y: number; a?: number; d?: number }) =>
  <polygon points={puntos([[x, y], [x - a, y - d], [x - a * 2.6, y - d * 0.15], [x - a * 1.55, y + d * 0.95]])} />;

/** Las tres caras de una columna, con una sola luz. Los colores salen del `data-tinta` que la contiene. */
function Cuerpo({ x, y, h, a = A, d = D, uid, id }: { x: number; y: number; h: number; a?: number; d?: number; uid: string; id: string }) {
  const izquierda = puntos([[x, y], [x - a, y - d], [x - a, y - d - h], [x, y - h]]);
  const derecha = puntos([[x, y], [x + a, y - d], [x + a, y - d - h], [x, y - h]]);
  const tapa = puntos([[x, y - h], [x - a, y - d - h], [x, y - 2 * d - h], [x + a, y - d - h]]);
  return (
    <g className="cuerpo">
      <linearGradient id={`${uid}${id}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="var(--s1)" />
        <stop offset=".42" stopColor="var(--s2)" />
        <stop offset="1" stopColor="var(--s3)" />
      </linearGradient>
      <polygon points={izquierda} fill={`url(#${uid}${id})`} />
      <polygon points={derecha} fill="var(--cara)" />
      <polygon points={tapa} fill="var(--luz)" />
      {[izquierda, derecha, tapa].map((p) => <polygon key={p} points={p} fill={`url(#${uid}g)`} />)}
    </g>
  );
}

type Columna = { id: string; tinta: string; texto: string; nombre: string; n: number };

type Toque = {
  elegido?: string;
  enlace?: (id: string) => string;
  alTocar?: (id: string) => void;
};

/** Con `enlace` cada columna es un link; con solo `alTocar`, un botón; sin nada, un dibujo. */
function Columnas({ columnas, lugares, alto = 150, etiqueta, elegido, enlace, alTocar }: Toque & { columnas: Columna[]; lugares: number[][]; alto?: number; etiqueta: string }) {
  const uid = useId();
  const max = Math.max(1, ...columnas.map((c) => c.n));
  const arriba = 174 - alto;
  return (
    <svg className="prismas" viewBox={`0 ${arriba} 390 ${330 - arriba}`} role="group" aria-label={etiqueta}>
      <Definiciones uid={uid} />
      <g className="sombras" filter={`url(#${uid}d)`}>
        {lugares.map(([x, y]) => <Sombra key={x} x={x} y={y} />)}
      </g>
      {columnas.map((c, i) => {
        const [x, y] = lugares[i];
        const h = BASE + (c.n / max) * alto;
        const dibujo = (
          <>
            {/* Agranda el blanco del dedo sin cambiar el dibujo. */}
            <rect x={x - 27} y={y - 2 * D - h - 10} width="54" height={h + 2 * D + 40} fill="transparent" />
            <Cuerpo x={x} y={y} h={h} uid={uid} id={c.id} />
            <text x={x} y={y + 22}>{c.texto}</text>
          </>
        );
        if (enlace) {
          const ir = (e: MouseEvent) => {
            if (!alTocar || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
            e.preventDefault();
            alTocar(c.id);
          };
          return <a key={c.id} className="prisma" data-tinta={c.tinta} href={enlace(c.id)} aria-current={elegido === c.id || undefined} aria-label={c.nombre} onClick={ir}>{dibujo}</a>;
        }
        if (!alTocar) return <g key={c.id} className="prisma" data-tinta={c.tinta}>{dibujo}</g>;
        return (
          <g
            key={c.id} className="prisma" data-tinta={c.tinta} role="button" tabIndex={0} aria-pressed={elegido === c.id} aria-label={c.nombre}
            onClick={() => alTocar(c.id)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              alTocar(c.id);
            }}
          >
            {dibujo}
          </g>
        );
      })}
    </svg>
  );
}

/** Una columna por tema. La altura es cuánta gente lo ofrece. */
export function Prismas({ cuantos, ...resto }: Toque & { cuantos?: Record<string, number>; alto?: number }) {
  const columnas = TEMAS.map((t) => {
    const n = cuantos?.[t.id];
    return {
      id: t.id, tinta: t.id, n: n ?? 0,
      texto: n === undefined ? t.nombre : `${t.nombre} ${n}`,
      nombre: n === undefined ? t.nombre : `${t.nombre}: ${n} ${n === 1 ? "persona ofrece" : "personas ofrecen"}`,
    };
  });
  return <Columnas {...resto} columnas={columnas} lugares={LUGAR} etiqueta="Cuánta gente ofrece cada cosa" />;
}

const LUGAR_DIA = [[34, 284], [88, 258], [142, 292], [196, 262], [250, 294], [304, 264], [357, 288]];

/** Una columna por día. La altura es cuántos eventos hay, y llevan color los días que la persona está. */
export function Semana({ cuantos, estoy, ...resto }: Toque & { cuantos: Record<string, number>; estoy: string[]; alto?: number }) {
  const columnas = DIAS.map((d) => {
    const n = cuantos[d.id] ?? 0;
    return {
      id: d.id, tinta: estoy.includes(d.id) ? "dia" : "papel", n, texto: `${d.nombre.slice(0, 3)} ${d.numero}`,
      nombre: `${d.nombre} ${d.numero}: ${n} ${n === 1 ? "evento" : "eventos"}${estoy.includes(d.id) ? ", estás" : ""}`,
    };
  });
  return <Columnas {...resto} columnas={columnas} lugares={LUGAR_DIA} etiqueta="Cuántos eventos hay cada día" />;
}

/**
 * Una persona y vos. La columna de cada quien crece con lo que tiene para la otra parte.
 * Sin nada en común queda baja y en blanco. Los motivos van escritos abajo, así que acá no se repiten.
 */
export function Par({ nombre, da, doy }: { nombre: string; da: string[]; doy: string[] }) {
  const uid = useId();
  const a = 50;
  const d = 28;
  const alto = (ids: string[]) => 40 + ids.length * 44;
  const y = Math.max(alto(da), alto(doy)) + 2 * d + 4;
  const columnas = [{ x: 132, ids: da, texto: nombre }, { x: 262, ids: doy, texto: "Vos" }];
  return (
    <svg className="prismas par" viewBox={`0 0 390 ${y + 58}`} aria-hidden="true">
      <Definiciones uid={uid} />
      <g className="sombras" filter={`url(#${uid}d)`}>{columnas.map(({ x }) => <Sombra key={x} x={x} y={y} a={a} d={d} />)}</g>
      {columnas.map(({ x, ids, texto }) => (
        <g key={x} className="prisma" data-tinta={ids[0] ?? "papel"}>
          <Cuerpo x={x} y={y} h={alto(ids)} a={a} d={d} uid={uid} id={String(x)} />
          <text x={x} y={y + 25}>{texto}</text>
        </g>
      ))}
    </svg>
  );
}
