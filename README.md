# Uno a uno

Para que la gente que va a Punta Tech (6 al 12 de enero de 2027) se encuentre. Cada persona carga qué busca, qué ofrece, de qué sabe, qué días está y a qué eventos piensa ir. Ve primero a quien le sirve, mira a qué eventos va, le escribe por WhatsApp o le propone una reunión.

Next.js 16, Supabase (Postgres) y Drizzle. Pensada primero para el teléfono, con una composición propia para pantalla ancha (desde 832 px, al final de `globals.css`).

## Probar en local

Hace falta Docker y la CLI de Supabase.

```bash
pnpm install
cp .env.example .env.local   # y poner un CODIGO_GRUPO
pnpm db:local                # levanta Postgres en el puerto 54322
pnpm db:migrar
pnpm db:ejemplos             # opcional: siete personas inventadas
pnpm dev
```

Se entra con `http://localhost:3000/?codigo=EL-CODIGO`.

`pnpm test`, `pnpm tipos` y `pnpm lint` revisan todo.

Para mostrarla, `pnpm tour` y abrir `http://127.0.0.1:3010/tour`: es la app con gente inventada y Google simulado, paso a paso. No necesita Docker ni credenciales, y no manda nada.

## Quién entra y quién ve qué

- **Entrar:** con el link del grupo, que lleva el código, o con el link personal `/con/…` de alguien que ya está. Quien no tiene ninguno ve un link para pedir el código por WhatsApp, si está cargado `TEAM_WHATSAPP`. No hay contraseñas.
- **La primera vez:** antes de cargar datos pasa por `/como-funciona`, tres pantallas que cuentan para qué es, qué se pide y quién lo ve. Después queda el link en «Yo».
- **Volver a entrar:** con Google, o con el link privado de cada persona. En la base solo queda la huella (sha256) del link, así que nadie puede leerlo.
- **Ver a los demás:** solo quien cargó sus datos.
- **WhatsApp:** cada persona elige si lo ve todo el grupo o solo quien tenga una reunión confirmada con ella. La lista nunca trae números.
- **Mail:** es opcional y no lo ve nadie más. Se usa para avisar de las propuestas, para mandar las reuniones confirmadas al calendario y, si la persona lo aceptó, para que Bruno le escriba después.
- **Supabase:** la API pública no puede leer ni escribir nada (RLS sin políticas y sin permisos). Solo se conecta el servidor.

## Juntarse con alguien

En la página de cada persona, lo primero es **WhatsApp**, con un saludo ya escrito: por qué le escribís, el evento donde se cruzan y, si la tenés abierta, el link a tu agenda. Lo arma `src/lib/saludo.ts`. Debajo hay una de estas dos:

- **Proponer una reunión:** día, hora y, si se quiere, lugar. La otra persona acepta o no. Le llega un mail si dejó el suyo y están activos los avisos. Si no, el aviso sale por WhatsApp.
- **Reservar 15 minutos:** aparece si esa persona abrió su agenda. Solo muestra los horarios libres de las dos y queda confirmada al momento. Hay que decir para qué.

En los dos casos, si la otra persona marcó que piensa ir a un evento, se puede elegir verse ahí: completa el día, la hora y el lugar. Aparecen los de los días en que están las dos y cuya hora sea una de las que se ofrecen; primero, los que marcaron ambas.

### Que te presenten

Con «Nos conocemos», en la página de cada persona, o en `/gente/conozco` para marcar a varias. Si Nina marcó a Lola, y Ana marcó a Nina o Nina marcó a Ana, en la página de Lola Ana ve «Nina los puede presentar» y un botón para pedírselo por WhatsApp. Quien presenta siempre marcó a la persona: nadie queda ofrecido sin haberlo dicho. Si no muestra su número a todo el grupo, WhatsApp se abre sin destinatario y se elige de los contactos. Está en `src/lib/conocidos.ts`.

### La agenda

La agenda se abre al registrarse con Google, o después en Reuniones, con un horario de tal a tal hora:

- **Con Google Calendar:** la app le pregunta a Google qué horarios están ocupados, y nunca recibe con qué. El permiso queda guardado cifrado, porque hay que volver a preguntar cada vez que alguien reserva. Se devuelve a Google al cerrar la agenda, al borrar los datos y en el borrado final.
- **Sin Google:** cuenta solo las reuniones hechas en la app.

Cada persona puede reservar con hasta 10 personas distintas (`MAX_RESERVAS`), para que nadie se lleve todos los lugares. Las reservas que cancela también cuentan, y una reunión que ya pasó deja de contar. Al llegar al tope, se propone en vez de reservar. El tope es por perfil: frena el abuso casual, no a quien se registre varias veces. Si Google no responde o le quitaron el permiso, se propone en vez de reservar.

El link `https://EL-SITIO/con/…` lleva derecho a los horarios de esa persona. Si quien lo abre todavía no está, lo deja registrarse y después lo lleva ahí. No le dice de quién es hasta que carga sus datos.

## La portada

**Los temas.** Llevan número solo los que tienen tres ofertas o más (`MIN_OFFERS`, en `src/lib/landing.ts`). De los demás, la portada pide gente para el más buscado. El botón para pasar el link incluye el código, así que lo ve solo quien ya podía entrar.

**Las personas que dan media hora.** Cada visitante elige una, carga sus datos y escribe una pregunta, que sale por su propio WhatsApp al número de `TEAM_WHATSAPP`. La app no guarda la pregunta ni avisa a nadie: pasarle las preguntas a cada persona y contestar se hace a mano.

Se cargan en la variable `HOSTS` (el formato está en `.env.example`) y no en el código, porque el repositorio es público. Solo va quien aceptó por escrito y aprobó su texto. La sección aparece con tres personas o más y se esconde sola el martes 5 a las 22:00 (`src/lib/hosts.ts`). Si `HOSTS` está mal escrita, no aparece y el error queda en los registros del servidor. En Vercel, después de cambiar una variable hay que volver a publicar.

## Las reuniones en el calendario

Cuando alguien acepta una reunión, Google Calendar le manda la invitación a quien dejó su mail. Si se cancela, o si alguien borra sus datos, sale del calendario y Google avisa. Quien no dejó mail tiene el botón «Agregar al calendario».

Las invitaciones salen del calendario «Uno a uno» de una cuenta de Google. La app solo puede crear calendarios propios y manejar esos: no ve los otros calendarios de la cuenta. Quien tenga esa cuenta ve ahí todas las reuniones donde alguien dejó su mail.

Para conectar la cuenta, una sola vez:

1. En Google Cloud, con esa cuenta, abrir `console.cloud.google.com/auth/overview/personal` y crear una credencial **Desktop app**. El modo personal es importante: en los otros el permiso vence a los siete días o pide verificación.
2. Activar *Google Calendar API* y *Gmail API* en ese proyecto.
3. `pnpm conectar-calendario ~/Downloads/client_secret_….json`, abrir el link que imprime y aceptar los dos permisos.

Quedan cinco variables `GOOGLE_…` en `.env.local`, que también van en Vercel. Sin ellas la app anda igual, pero no pide el mail. Si Google falla, la reunión se confirma igual y el error queda en los registros del servidor.

### Los avisos por mail

`src/lib/notices.ts` manda un mail cuando alguien recibe una propuesta, cuando le dicen que no a la suya y cuando cancelan una que le habían avisado. Las reuniones confirmadas no llevan otro mail, porque ya llega la invitación. Salen por Gmail desde la misma cuenta, con el nombre «Uno a uno», y la dirección de esa cuenta queda a la vista. La app puede mandar mails, no leerlos.

Se prenden con `GOOGLE_MAIL_FROM`. Si la cuenta se conectó antes de que existieran los avisos, su dueño tiene que correr `pnpm conectar-calendario` una vez más, con la misma cuenta y con las cuatro variables de antes en `.env.local` (sin `GOOGLE_CALENDAR_ID` crearía otro calendario). Después, en Vercel, cambiar `GOOGLE_REFRESH_TOKEN`, cargar `GOOGLE_MAIL_FROM` y volver a publicar.

Para que nadie moleste, cada persona genera aviso solo con sus primeras 3 propuestas por día a la misma persona y sus primeras 30 en total, contando las reservas. Las demás se ven en la app. Gmail corta en unos 500 mails por día: pasado eso no salen, y queda en los registros. Si alguien contesta uno de estos mails, le llega al dueño de la cuenta. Si el dueño cambia la contraseña de la cuenta, Google puede cortar el permiso, también el del calendario, y hay que conectarla de nuevo.

## Entrar con Google

Hay tres permisos separados:

- **Entrar** pide nombre y mail. No necesita aprobación ni muestra advertencias.
- **Traer los eventos** lee el calendario principal del 6 al 12, una vez, cuando la persona lo toca. Marca los que están en la agenda. No se guarda nada más, ni el permiso.
- **Abrir la agenda** pregunta solo qué horarios están ocupados (`calendar.freebusy`). Es el único permiso que queda guardado.

La primera vez, los permisos de entrar y de la agenda se piden uno atrás del otro: son dos toques en Google. No van en un solo pedido porque ahí Google agrega un casillero sin tildar, fácil de saltear, y porque así quien no da el calendario entra igual. Después, en el registro, la persona elige si le pueden reservar. Si dice que no, el permiso se devuelve en el momento.

`GOOGLE_AGENDA_AL_ENTRAR=no` deja de pedir el calendario al registrarse. Sirve si Google muestra una advertencia o llega a su tope de personas: a quien ya está no le cambia nada, y en Reuniones se sigue pudiendo conectar.

La credencial es otra, porque la de las invitaciones solo la puede autorizar su cuenta:

1. En un proyecto de Google Cloud con audiencia **External**, crear una credencial **Web application**.
2. En *Authorized redirect URIs* poner `https://EL-SITIO/entrar/google` y, para probar, `http://localhost:3000/entrar/google`.
3. Pasar la app a **In production** (*Audience > Publish app*). Si queda en *Testing* solo entran las cuentas anotadas a mano.
4. Activar *Google Calendar API* en ese proyecto.
5. En *Data Access*, agregar `openid`, `userinfo.email`, `userinfo.profile` y `calendar.freebusy`. Ahí Google muestra si `calendar.freebusy` es sensible, algo que su documentación no aclara. Si lo es, al abrir la agenda aparece la misma advertencia y el mismo tope que abajo.
6. Cargar `GOOGLE_ENTRADA_ID` y `GOOGLE_ENTRADA_SECRETO`. No cambiar el secreto después: con él se cifran los permisos guardados, y las agendas abiertas con Google se cortarían.

`GOOGLE_LEE_CALENDARIO=si` muestra el botón del calendario. Ese permiso es sensible: hasta que Google lo apruebe, la persona ve «Google no verificó esta app» y hay un tope de 100 personas nuevas, que no se puede reiniciar. Google no aclara si cuenta también a quien solo entra. Si se llega al tope, queda «Entrar sin Google». Los pasos y los textos para pedir la aprobación están en `docs/aprobacion-google.md`.

## Los eventos

Salen de dos listas públicas, que el servidor vuelve a leer una vez por hora:

- la agenda abierta de `puntatech2027.zelto.ai` (la gestionan Viatik, Zelto y Horizon);
- la de `tomisalerti.com/punta-tech`, que suma fiestas y otros planes.

`juntar`, en `src/lib/agenda.ts`, une los repetidos por la página del evento o por día, hora y nombre. Si el horario difiere, vale el de la segunda: al comparar con Luma el 30 de diciembre, era la que estaba bien. Solo entran los días del 6 al 12.

Si una lista no responde, se usa lo último que se leyó de ella o la copia de `src/lib/agenda.json`. `pnpm agenda` renueva la copia y muestra los horarios que difieren.

Ese mismo comando visita la página de cada evento y guarda lo que las listas no traen: la imagen (`public/afiches/`), el link a Luma y el horario corregido (`src/lib/detalles.json`). También avisa si hay algo en Luma cerca de Punta del Este que no está en la lista; para sumarlo, va su link en `SUMADOS`, en `scripts/agenda.ts`. Ahí van también, con sus datos a mano, los que no están en Luma; `REPETIDOS` junta los que una lista trae dos veces con nombres distintos y `HORARIOS` corrige los que no tienen página de Luma. Tarda unos segundos y después **hay que volver a publicar**. Un evento nuevo aparece solo, pero sin imagen hasta que se corra.

«Pienso ir» lo ve la gente que cargó sus datos y no anota a nadie. La inscripción es en la página de cada evento, casi siempre Luma. No se usa la API de Luma: solo muestra los eventos propios y pide un plan pago por calendario.

Hay dos ayudas para no marcar a mano. Al volver de Luma, la app recuerda tocar «Pienso ir». Y quien ya se anotó en varios puede pegar su link personal de calendario de Luma: el servidor lo lee una vez, marca los que están en la agenda y no lo guarda.

## Publicar

1. Crear el proyecto en Supabase, región São Paulo (`sa-east-1`).
2. `supabase link --project-ref …` y `supabase db push`. Si un cambio trae una migración nueva, va siempre antes que el código.
3. En Vercel, cargar las variables de `.env.example`. `DATABASE_URL` es la del *Transaction pooler*, puerto 6543. `vercel.json` ya fija la región de São Paulo.
4. Publicar y mandar al grupo `https://EL-SITIO/?codigo=EL-CODIGO`.

## Si alguien pierde su link

```bash
DATABASE_URL="…" pnpm nuevo-link "+598 99 123 456" https://EL-SITIO
```

Imprime un link nuevo y el anterior deja de funcionar. Mandarlo solo a ese mismo número.

## La base, después del evento

En el editor SQL de Supabase, y de ahí a CSV:

```sql
select nombre, hace, sabe, busco, ofrezco, eventos, linkedin, whatsapp, correo, novedades_desde
from personas
where novedades
order by nombre;
```

`where novedades` deja solo a quien aceptó que Bruno le escriba. Al resto se le prometió que sus datos eran para el grupo.

## El borrado

La página de privacidad promete que el 11 de febrero de 2027, 30 días después del evento, se borra todo. La tarea `limpieza` de `vercel.json` corre todos los días a las 6 y desde esa fecha devuelve los permisos de Google y borra a todas las personas, sus reuniones y el calendario «Uno a uno» de Google. Antes no toca nada. La fecha está en `src/lib/evento.ts`.

Ese día, a mano:

1. En Vercel, *Observability > Schedules*, ver que `limpieza` haya terminado bien.
2. Borrar el proyecto de Supabase, que se lleva también las copias de seguridad.
3. Borrar cualquier CSV que se haya bajado.
4. En la cuenta de Google que manda los avisos, borrar los avisos enviados, las respuestas y los rebotes, y después vaciar la papelera. Se encuentran buscando `"Te llega porque dejaste tu mail en Uno a uno"`, y los rebotes con `from:mailer-daemon`.
5. Borrar los mensajes que llegaron a `TEAM_WHATSAPP` y la variable `HOSTS`.

## Dónde está cada cosa

- `src/lib/evento.ts`: fechas, horarios y temas. Para otra edición se cambia ahí.
- `src/app/globals.css`: colores y estilos. Cada tema tiene un color y las caras de su columna (`data-tinta`).
- `src/componentes/prismas.tsx`: las columnas. En la portada y en Gente, la altura es cuánta gente ofrece cada tema; en la portada, solo desde tres ofertas. En una persona, cuánto tienen para darse.
- `propuestas/`: las maquetas con las que se eligió el diseño. No se publican (`.vercelignore`).
- `src/app/(grupo)/como-funciona/pasos.tsx`: los textos de la bienvenida. Si cambia qué se guarda o quién lo ve, se cambia ahí y en `src/app/privacidad/`.
- `src/lib/coincidencias.ts`: cómo se ordena la gente.
- `src/lib/agenda.ts` y `src/lib/eventos.ts`: cómo se lee la agenda y cada cuánto.
- `src/lib/reuniones.ts`: reglas de las reuniones.
- `src/lib/agendas.ts`: las agendas abiertas, qué horarios quedan libres y las reservas.
- `src/lib/hosts.ts` y `src/app/hosts.tsx`: las personas que dan media hora.
- `src/lib/landing.ts`: qué temas muestran número en la portada.
- `src/lib/saludo.ts`: el mensaje de WhatsApp.
- `src/lib/luma.ts`: cómo se lee el link personal de Luma.
- `src/lib/google.ts` y `src/app/entrar/google/`: entrar con Google y traer los eventos del calendario.
- `src/lib/limpieza.ts`: el borrado de todo, 30 días después.
- `src/lib/notices.ts`: los avisos por mail.
- `src/lib/invitaciones.ts`: lo que se le pide a Google Calendar.
