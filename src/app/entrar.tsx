"use client";

import { BotonGoogle } from "@/componentes/google";
import { useFormulario } from "@/componentes/use-formulario";
import { entrar } from "./acciones";

export function Entrar({ codigo, google, calendario, access, askForCode, aviso }: { codigo: string; google: boolean; calendario: boolean; access: boolean; askForCode: string | null; aviso?: string }) {
  const { estado, enviando, formulario } = useFormulario(entrar);
  const pedir = (!codigo && !access) || Boolean(estado.error);
  return (
    <form {...formulario} className="entrar">
      {aviso && !estado.error && <p className="aviso" role="alert">{aviso}</p>}
      {pedir ? (
        <div className="campo">
          <label htmlFor="codigo">Código del grupo</label>
          <input id="codigo" name="codigo" required defaultValue={codigo} autoComplete="off" autoCapitalize="none" spellCheck={false}
            aria-describedby={estado.error ? "codigo-error" : undefined} aria-invalid={estado.error ? true : undefined} />
          {estado.error && <p className="error" id="codigo-error" role="alert">{estado.error}</p>}
          {askForCode && <p className="ayuda">¿No tenés código? <a target="_blank" rel="noreferrer" href={askForCode}>Pedilo por WhatsApp</a></p>}
        </div>
      ) : (
        <input type="hidden" name="codigo" value={codigo} />
      )}
      {google ? (
        <>
          {/* Quien ya cargó sus datos vuelve con Google y no necesita el código. */}
          <BotonGoogle name="con" value="google" formNoValidate disabled={enviando}>Continuar con Google</BotonGoogle>
          {calendario && <p className="ayuda">La primera vez te pide ver qué horarios tenés ocupados, nunca con qué, para que te reserven cuando podés. Es opcional.</p>}
          <button className="enlace" disabled={enviando}>Entrar sin Google</button>
        </>
      ) : (
        <>
          <button className="boton" disabled={enviando}>{enviando ? "Entrando…" : "Cargar mis datos"}</button>
          <p className="ayuda">Si ya los cargaste, abrí tu link privado.</p>
        </>
      )}
    </form>
  );
}
