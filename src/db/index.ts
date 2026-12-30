import { attachDatabasePool } from "@vercel/functions";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

type Db = NodePgDatabase<typeof schema> & { $client: Pool };
// En desarrollo el módulo se recarga; guardarlo en globalThis evita abrir un pool por recarga.
const global = globalThis as unknown as { __db?: Db };

export function getDb(): Db {
  if (global.__db) return global.__db;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("Falta DATABASE_URL. Mirá .env.example.");
  // El certificado de Supabase lo firma su propia CA; con DATABASE_CA la conexión se verifica contra ella.
  const ca = process.env.DATABASE_CA?.replaceAll("\\n", "\n");
  const pool = new Pool({ connectionString, max: 5, idleTimeoutMillis: 5_000, ...(ca && { ssl: { ca } }) });
  // Si la base corta una conexión inactiva, el pool la descarta. Sin este handler se caería el proceso.
  pool.on("error", (e) => console.error("Conexión inactiva cerrada por la base:", e.message));
  attachDatabasePool(pool);
  return (global.__db = drizzle(pool, { schema }));
}
