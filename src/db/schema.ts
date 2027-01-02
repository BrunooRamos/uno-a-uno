import { sql } from "drizzle-orm";
import { boolean, check, index, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

/**
 * RLS prendido y sin políticas: la API pública de Supabase no puede leer ni escribir nada.
 * El servidor se conecta como dueño de las tablas y es el único que decide quién ve qué.
 */
export const personas = pgTable("personas", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** sha256 del link privado. El link en sí no se guarda. */
  tokenHash: text("token_hash").notNull().unique(),
  /** Su cuenta de Google, si entra con ella. Es un número que da Google, no el mail. */
  google: text("google").unique("personas_google_unico"),
  nombre: text("nombre").notNull(),
  hace: text("hace").notNull(),
  /** En qué es buena, en sus palabras. */
  sabe: text("sabe").array().notNull().default([]),
  busco: text("busco").array().notNull(),
  ofrezco: text("ofrezco").array().notNull(),
  dias: text("dias").array().notNull(),
  /** A qué eventos piensa ir: ids de la agenda (ver lib/agenda.ts). No es una inscripción. */
  eventos: text("eventos").array().notNull().default([]),
  linkedin: text("linkedin").notNull().default(""),
  whatsapp: text("whatsapp").notNull().unique("personas_whatsapp_unico"),
  /** directo: lo ve cualquier miembro. aceptar: solo con quien tenga una reunión confirmada. */
  contacto: text("contacto", { enum: ["directo", "aceptar"] }).notNull(),
  /** Opcional. Para avisarle de las propuestas y mandarle a su calendario las reuniones confirmadas. No lo ve nadie más. */
  correo: text("correo").notNull().default(""),
  /** Aceptó que Bruno le escriba después del evento. Sin esto, la base no se usa para contactarla. */
  novedades: boolean("novedades").notNull().default(false),
  novedadesDesde: timestamp("novedades_desde", { withTimezone: true }),
  creada: timestamp("creada", { withTimezone: true }).notNull().defaultNow(),
  actualizada: timestamp("actualizada", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

/** Una por cada teléfono o computadora donde entró con Google. El link privado no pasa por acá. */
export const sesiones = pgTable("sesiones", {
  tokenHash: text("token_hash").primaryKey(),
  personaId: uuid("persona_id").notNull().references(() => personas.id, { onDelete: "cascade" }),
  creada: timestamp("creada", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("sesiones_persona").on(t.personaId)]).enableRLS();

/** Quiénes abrieron su agenda para que les reserven sin preguntarles. Sin renglón, está cerrada. */
export const agendas = pgTable("agendas", {
  personaId: uuid("persona_id").primaryKey().references(() => personas.id, { onDelete: "cascade" }),
  desde: text("desde").notNull(),
  hasta: text("hasta").notNull(),
  /** Permiso de Google, cifrado, para ver a qué horas está ocupada. No dice con qué. Nulo si la abrió sin Google. */
  permiso: text("permiso"),
  /** Google dejó de aceptar el permiso. Hasta que la vuelva a abrir, nadie le puede reservar. */
  cortada: boolean("cortada").notNull().default(false),
  creada: timestamp("creada", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

/** Quién dijo que conoce a quién. Es de un solo lado: `de` marcó a `a`, y con eso se ofrece a presentarla. */
export const conocidos = pgTable("conocidos", {
  deId: uuid("de_id").notNull().references(() => personas.id, { onDelete: "cascade" }),
  aId: uuid("a_id").notNull().references(() => personas.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.deId, t.aId] }), index("conocidos_a").on(t.aId), check("conocidos_no_consigo", sql`${t.deId} <> ${t.aId}`)]).enableRLS();

export const reuniones = pgTable(
  "reuniones",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    deId: uuid("de_id").notNull().references(() => personas.id, { onDelete: "cascade" }),
    paraId: uuid("para_id").notNull().references(() => personas.id, { onDelete: "cascade" }),
    dia: text("dia").notNull(),
    hora: text("hora").notNull(),
    lugar: text("lugar").notNull(),
    nota: text("nota").notNull().default(""),
    estado: text("estado", { enum: ["pendiente", "aceptada", "rechazada", "cancelada"] })
      .notNull()
      .default("pendiente"),
    creada: timestamp("creada", { withTimezone: true }).notNull().defaultNow(),
    respondida: timestamp("respondida", { withTimezone: true }),
    /** La reservó en una agenda abierta: quedó confirmada sin que la otra persona contestara. */
    directa: boolean("directa").notNull().default(false),
    /** Quién canceló una reunión que ya estaba confirmada, para que la otra persona se entere. */
    canceladaPor: uuid("cancelada_por"),
    /** A quiénes les mandamos la invitación de Google Calendar (ver lib/invitaciones.ts). Mientras está pendiente, a quién le llegó el aviso por mail (ver lib/notices.ts). */
    invitadas: uuid("invitadas").array().notNull().default([]),
  },
  (t) => [
    index("reuniones_de").on(t.deId),
    index("reuniones_para").on(t.paraId),
    // Una sola reunión abierta por par de personas, sin importar quién la propuso.
    uniqueIndex("reuniones_par_abierta")
      .on(sql`least(${t.deId}, ${t.paraId})`, sql`greatest(${t.deId}, ${t.paraId})`)
      .where(sql`${t.estado} in ('pendiente', 'aceptada')`),
    check("reuniones_no_consigo", sql`${t.deId} <> ${t.paraId}`),
  ],
).enableRLS();

export type Persona = typeof personas.$inferSelect;
export type Reunion = typeof reuniones.$inferSelect;
export type Agenda = typeof agendas.$inferSelect;
