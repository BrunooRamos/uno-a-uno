import { handleSchedule } from "@vercel/schedules";
import { borrarTodo } from "@/lib/limpieza";

/** La llama Vercel una vez por día. No tiene dirección pública (ver vercel.json). */
export const POST = handleSchedule(async () => {
  console.log(`Limpieza: ${await borrarTodo()}`);
});
