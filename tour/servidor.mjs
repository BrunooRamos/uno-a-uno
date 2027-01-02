// El tour: la app de verdad, con gente inventada y Google simulado. `pnpm tour` y abrir http://127.0.0.1:3010/tour
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { createServer, request } from "node:http";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const [PUERTO, APP, BASE] = [3010, 3011, 54396];
const SITIO = `http://127.0.0.1:${PUERTO}`;
const CODIGO = "codigo-del-tour";
const huella = (t) => createHash("sha256").update(t).digest("hex");
const leer = (f) => readFileSync(new URL(f, import.meta.url), "utf8");

/* ---------- gente inventada, en memoria ---------- */

const pg = await PGlite.create();
const migraciones = "supabase/migrations";
for (const f of readdirSync(migraciones).filter((f) => f.endsWith(".sql")).sort()) await pg.exec(readFileSync(`${migraciones}/${f}`, "utf8"));
await new PGLiteSocketServer({ db: pg, port: BASE, host: "127.0.0.1", maxConnections: 20 }).start();

const SABE = { inversion: ["rondas semilla", "finanzas"], clientes: ["ventas a empresas", "marketing"], socios: ["operaciones", "negociación"], equipo: ["datos", "diseño de producto"], producto: ["agentes de IA", "pagos"], consejo: ["contratos", "marca"] };
const agenda = JSON.parse(readFileSync("src/lib/agenda.json", "utf8"));
const GENTE = JSON.parse(leer("gente.json")).slice(0, 44);

async function sembrar() {
  await pg.exec("truncate personas cascade");
  for (const [i, [nombre, hace, busco, ofrezco, dias]] of GENTE.entries()) {
    const suyos = dias.split(",").map((d) => `2027-01-${d.padStart(2, "0")}`);
    const posibles = agenda.filter((e) => suyos.includes(e.dia) && e.lugar);
    const eventos = i % 6 === 5 ? [] : [...new Set([posibles[(i * 7) % posibles.length]?.id, posibles[(i * 5 + 2) % posibles.length]?.id, i % 4 === 0 && suyos.includes("2027-01-08") ? "ai-salon-punta-del-este" : null].filter(Boolean))];
    await pg.query(
      "insert into personas (token_hash, nombre, hace, sabe, busco, ofrezco, dias, eventos, whatsapp, contacto, creada) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, now() - make_interval(mins => $11))",
      [huella(`tour-${i}`), nombre, hace, i % 5 === 4 ? [] : SABE[ofrezco.split(",")[0]], busco.split(","), ofrezco.split(","), suyos, eventos, `59890000${String(i).padStart(3, "0")}`, i % 3 === 1 ? "aceptar" : "directo", i],
    );
  }
  // Cada persona conoce a otras seis: al marcar a una, aparece quién te presenta al resto.
  await pg.exec("with p as (select id, row_number() over (order by whatsapp) - 1 n, count(*) over () t from personas) insert into conocidos (de_id, a_id) select a.id, b.id from p a join p b on (b.n - a.n + a.t) % a.t in (1, 4, 9, 15, 22, 30)");
  // Una de cada tres abrió su agenda, para poder reservarle.
  await pg.exec("insert into agendas (persona_id, desde, hasta) select id, '10:00', '19:00' from (select id, row_number() over (order by whatsapp) n from personas) p where n % 3 = 1");
}

const quienEs = async (req) => {
  const token = /(?:^|; )uno_sesion=([^;]+)/.exec(req.headers.cookie ?? "")?.[1];
  if (!token) return null;
  const { rows } = await pg.query("select p.* from personas p left join sesiones s on s.persona_id = p.id where p.token_hash = $1 or s.token_hash = $1 limit 1", [huella(token)]);
  return rows[0] ?? null;
};

/** Para saltear el alta: la misma cuenta de prueba, con los datos ya cargados. */
async function entrarComoAna() {
  await pg.query("delete from personas where google = 'sub-ana'");
  await pg.query(
    "insert into personas (token_hash, nombre, hace, busco, ofrezco, dias, whatsapp, correo, contacto, google) values ($1,'Ana Prestada','Vendo software a restaurantes.',$2,$3,$4,'59890000999','ana@prueba.test','directo','sub-ana')",
    [huella("tour-ana"), ["inversion"], ["producto"], ["2027-01-08", "2027-01-09", "2027-01-10"]],
  );
}

/** Alguien le propone una reunión a quien está haciendo el tour, si todavía no tiene ninguna por contestar. */
async function proponerle(yo) {
  const { rows: [ya] } = await pg.query("select p.nombre from reuniones r join personas p on p.id = r.de_id where r.para_id = $1 and r.estado = 'pendiente'", [yo.id]);
  if (ya) return ya.nombre;
  const { rows: [de] } = await pg.query("select id, nombre from personas p where nombre in ('Valentina Marejada','Ulises Velero','Martina Gaviota') and not exists (select from reuniones r where (r.de_id = p.id and r.para_id = $1) or (r.de_id = $1 and r.para_id = p.id)) order by nombre desc limit 1", [yo.id]);
  if (!de) return null;
  const { rows } = await pg.query("select dia, hora from reuniones where de_id = $1 or para_id = $1", [yo.id]);
  const hora = ["11:30", "15:30", "09:30", "18:00"].find((h) => !rows.some((r) => r.dia === yo.dias[0] && r.hora === h));
  await pg.query("insert into reuniones (de_id, para_id, dia, hora, lugar, nota) values ($1,$2,$3,$4,'Café en La Barra','Me interesa lo que hacés. ¿Nos juntamos?')", [de.id, yo.id, yo.dias[0], hora]);
  return de.nombre;
}

/* ---------- la app, con todo lo real pisado ---------- */

const app = spawn("node_modules/.bin/next", ["start", "--port", String(APP), "--hostname", "127.0.0.1"], {
  stdio: ["ignore", "inherit", "inherit"],
  env: {
    ...process.env, NODE_OPTIONS: "--import ./tour/google.mjs", DATABASE_URL: `postgres://postgres:postgres@127.0.0.1:${BASE}/postgres`, DATABASE_CA: "", CODIGO_GRUPO: CODIGO,
    GOOGLE_CLIENT_ID: "tour", GOOGLE_CLIENT_SECRET: "tour", GOOGLE_REFRESH_TOKEN: "tour", GOOGLE_CALENDAR_ID: "tour", GOOGLE_MAIL_FROM: "uno@prueba.test",
    GOOGLE_ENTRADA_ID: "tour", GOOGLE_ENTRADA_SECRETO: "tour", GOOGLE_LEE_CALENDARIO: "si", CONTACTO: "contacto@prueba.test",
    TEAM_WHATSAPP: "+598 90 000 998", HOSTS: leer("hosts.json"),
  },
});
const cerrar = () => { app.kill(); process.exit(); };
app.on("exit", cerrar);
process.on("SIGTERM", cerrar).on("SIGINT", cerrar);

/** Las letras salen de los estilos ya compilados de la app. */
let letras;
async function tipografia() {
  if (letras) return letras;
  const inicio = await (await fetch(`http://127.0.0.1:${APP}/`)).text();
  const hojas = [...new Set([...inicio.matchAll(/href="([^"]+\.css[^"]*)"/g)].map((m) => m[1]))];
  const css = await Promise.all(hojas.map(async (h) => (await (await fetch(`http://127.0.0.1:${APP}${h}`)).text()).replaceAll("url(../media/", "url(/_next/static/media/")));
  return (letras = css.join("").match(/@font-face\{[^}]*\}/g)?.join("") ?? "");
}

function googleSimulado(q) {
  const agenda = q.get("scope").includes("freebusy");
  const calendario = q.get("scope").includes("calendar");
  const vuelta = (p) => `/entrar/google?${new URLSearchParams({ state: q.get("state"), ...p })}`.replaceAll("&", "&amp;");
  return `<!doctype html><html lang="es-UY"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Google simulado</title>
<style>${letras}body{margin:0;padding:2rem 1.25rem;background:#f0f0f0;color:#0b0b0f;font:400 1.0625rem/1.4 Archivo,sans-serif}h1{margin:0 0 1rem;font-size:2.4rem;font-weight:600;line-height:1;letter-spacing:-.035em}p{margin:0 0 1rem}a{display:block;margin-top:1rem;color:inherit}.boton{padding:1rem;background:#0b0b0f;color:#f0f0f0;font-weight:600;text-align:center;text-decoration:none}</style>
<h1>Acá va la pantalla de Google</h1>
${agenda
    ? `<p>Google pregunta si Uno a uno puede ver qué horarios tenés ocupados, sin decirle con qué. En el tour es simulado.</p><a class="boton" href="${vuelta({ code: "agenda" })}">Dar permiso</a>`
    : calendario
    ? `<p>Google pregunta si Uno a uno puede ver tu calendario. En el tour es simulado.</p><p>Con la app publicada, antes va a mostrar «Google no verificó esta app», hasta que la apruebe.</p><a class="boton" href="${vuelta({ code: "calendario" })}">Dar permiso</a>`
    : `<p>En el tour es simulada. Con la app publicada, cada persona elige su cuenta.</p><a class="boton" href="${vuelta({ code: "entrar" })}">Seguir como Ana Prestada</a>`}
<a href="${vuelta({ error: "access_denied" })}">Cancelar</a></html>`;
}

/* ---------- lo que ve el navegador ---------- */

const CORRE = "Path=/; HttpOnly; SameSite=Lax";
const soltar = ["uno_sesion", "uno_acceso", "uno_cuenta", "uno_pedido", "uno_hacia"].map((c) => `${c}=; Path=/; Max-Age=0`);
const html = (res, cuerpo) => res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }).end(cuerpo);
const ir = (res, a, cookies = []) => res.writeHead(303, { location: a, "set-cookie": cookies, "cache-control": "no-store" }).end();

const propias = {
  "/": (_, res) => ir(res, "/tour"),
  "/tour": async (_, res) => html(res, leer("index.html").replace("/* letras */", await tipografia())),
  "/tour/empezar": async (_, res) => { await sembrar(); ir(res, `/?codigo=${CODIGO}`, soltar); },
  "/tour/ir": async (req, res, q) => {
    const a = /^\/[a-z]/.test(q.get("a") ?? "") ? q.get("a") : "/gente";
    if (await quienEs(req)) return ir(res, a);
    await entrarComoAna();
    ir(res, a, [`uno_sesion=tour-ana; ${CORRE}`]);
  },
  "/tour/propuesta": async (req, res) => {
    const yo = await quienEs(req);
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ nombre: yo && (await proponerle(yo)) }));
  },
  "/tour/guardia.js": (_, res) => res.writeHead(200, { "content-type": "text/javascript; charset=utf-8" }).end(leer("guardia.js")),
  "/google-simulado": async (_, res, q) => { await tipografia(); html(res, googleSimulado(q)); },
};

createServer((req, res) => {
  const url = new URL(req.url, SITIO);
  // «/» es de la app cuando trae el código o cuando se navega adentro del tour.
  const propia = url.pathname === "/" && (url.search || req.headers.referer || req.headers.rsc) ? null : propias[url.pathname];
  if (propia) return void Promise.resolve(propia(req, res, url.searchParams)).catch((e) => { console.error(e); if (!res.headersSent) res.writeHead(500); res.end("El tour falló. Recargá la página."); });

  const arriba = request({ host: "127.0.0.1", port: APP, path: req.url, method: req.method, headers: { ...req.headers, "accept-encoding": "identity" } }, (r) => {
    const h = { ...r.headers };
    for (const k of ["location", "x-action-redirect"]) if (h[k]) h[k] = h[k].replace("https://accounts.google.com/o/oauth2/v2/auth", `${SITIO}/google-simulado`);
    // Safari no guarda cookies «Secure» en http.
    if (h["set-cookie"]) h["set-cookie"] = h["set-cookie"].map((c) => c.replace(/; Secure/i, ""));
    if (!h["content-type"]?.startsWith("text/html")) { res.writeHead(r.statusCode, h); return r.pipe(res); }
    delete h["content-length"];
    res.writeHead(r.statusCode, h);
    let antes = "";
    r.setEncoding("utf8");
    r.on("data", (t) => {
      if (antes === null) return res.write(t);
      antes += t;
      if (!antes.includes("</head>")) return;
      res.write(antes.replace("</head>", '<script src="/tour/guardia.js" defer></script></head>'));
      antes = null;
    });
    r.on("end", () => res.end(antes ?? ""));
  });
  arriba.on("error", () => { if (!res.headersSent) res.writeHead(502, { "content-type": "text/plain; charset=utf-8", refresh: "1" }); res.end("Arrancando…"); });
  req.pipe(arriba);
}).listen(PUERTO, "127.0.0.1", async () => {
  await sembrar();
  console.log(`\nTour: ${SITIO}/tour\n`);
});
