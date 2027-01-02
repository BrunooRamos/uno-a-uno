"use client";

import { useState } from "react";
import { Campo } from "@/componentes/campo";
import { linkWhatsapp, primerNombre } from "@/lib/whatsapp";

/** Nothing is stored: the question leaves through the person's own WhatsApp. */
export function Question({ me, host, team }: { me: string; host: string; team: string }) {
  const [question, setQuestion] = useState("");
  const [error, setError] = useState("");
  return (
    <div className="campos">
      <Campo id="question" etiqueta="¿Qué le preguntarías?" ayuda="Cuanto más concreta, mejor." error={error}>
        {(p) => <textarea {...p} rows={4} maxLength={280} value={question} onChange={(e) => { setQuestion(e.target.value); setError(""); }} />}
      </Campo>
      <a
        className="boton" target="_blank" rel="noreferrer"
        href={linkWhatsapp(team, `Hola, soy ${me}. Quiero hablar con ${host}. Mi pregunta: ${question.trim()}`)}
        onClick={(e) => {
          if (question.trim()) return;
          e.preventDefault();
          setError("Escribí tu pregunta.");
          document.getElementById("question")?.focus();
        }}
      >
        Mandarla por WhatsApp
      </a>
      <p className="ayuda">Se abre WhatsApp con el mensaje escrito para el equipo de Uno a uno. A {primerNombre(host)} le pasamos tu nombre, qué hacés y tu pregunta. Tu número no.</p>
    </div>
  );
}
