# Pedirle a Google la aprobación del calendario

Hace falta para «Traerlos de Google Calendar». Entrar con Google funciona sin esto. Para abrir la agenda (`calendar.freebusy`) depende de cómo lo clasifique Google: se ve en *Data Access* al agregarlo. Si figura entre los sensibles, va en el mismo pedido. Google calcula 2 o 3 días hábiles para la marca y 10 para el permiso. Pedida el 31 de diciembre de 2026, no llega antes de que termine Punta Tech (12 de enero).

## Antes de pedirla

1. La app publicada en su dirección final, con `CONTACTO` cargado. La portada tiene que explicar qué es y llevar a `/privacidad`.
2. El dominio verificado en Google Search Console con una cuenta que sea dueña o editora del proyecto de Google Cloud. Por eso conviene un dominio propio.
3. En *Branding*: nombre «Uno a uno», mail de soporte, página principal `https://EL-SITIO`, privacidad `https://EL-SITIO/privacidad` y el dominio autorizado. Verificar y publicar la marca.
4. En *Audience*: External, **In production**.
5. En *Data Access*: agregar `openid`, `userinfo.email`, `userinfo.profile`, `calendar.freebusy` y `calendar.events.owned.readonly`.
6. `GOOGLE_LEE_CALENDARIO=si` en el sitio, para que Google lo pueda probar.
7. El video subido a YouTube como *no listado*.

Después, *Verification Center > Submit*. Si Google pregunta algo, escribe al mail de contacto del proyecto. Mientras nadie contesta, el pedido queda frenado.

## Qué poner

**How will the scopes be used?**

> Uno a uno helps people attending Punta Tech Week (January 6–12, 2027, Uruguay) find and meet each other. Attendees register for the week's side events on external sites, mostly Luma, and those registrations end up in their Google Calendar. When the user taps "Traerlos de Google Calendar" ("Import from Google Calendar"), we read the events in their primary calendar between January 6 and 12, once, compare them with the public Punta Tech agenda, and mark the matching ones as "Pienso ir" ("I plan to go") on their profile, so other attendees can see where they can meet. The user can unmark any of them. We store only the IDs of the matching agenda events. All other calendar data is discarded as soon as the comparison ends, and we do not store access or refresh tokens for this scope.
>
> calendar.freebusy is requested separately, right after the first sign-in or later from "Continuar con Google Calendar" in Reuniones, so other attendees can book 15 minutes with the user when they are free. The sign-in page explains this before the user goes to Google, and declining does not stop them from signing up. During sign-up they choose whether they can be booked; if they choose no, we revoke the permission immediately. We ask Google which times are busy between January 6 and 12, and show only the free ones. We never receive what the events are. For this scope we store the refresh token, encrypted with AES-256-GCM, because availability is checked again on every booking. It is revoked and deleted when the user closes their schedule or deletes their data. All stored data is deleted on February 11, 2027, 30 days after the event.

**Why is a narrower scope not enough?**

> We need the title, start time, description and location of existing events, because the link to the event page is what identifies it. calendar.freebusy returns only busy times, so it works for booking but not for importing. calendar.app.created only covers calendars created by our app. calendar.events.public.readonly only covers public calendars. calendar.events.owned.readonly is the narrowest scope that returns these fields. It is read-only and requested only when the user taps the import button, separately from sign-in.

## El video

Uno o dos minutos, con la pantalla de Google **en inglés** (se cambia abajo a la izquierda en esa pantalla) y la barra de direcciones a la vista.

1. La portada, con la dirección del sitio. Bajar hasta «Privacidad» y abrirla.
2. Tocar «Continuar con Google». En la pantalla de Google se tiene que leer «Uno a uno» y, en la dirección, el `client_id`.
3. Terminar de cargar los datos y llegar a Eventos.
4. Mostrar en Google Calendar un evento de la agenda ya anotado.
5. Volver, tocar «Traerlos de Google Calendar» y mostrar el permiso que pide.
6. Aceptar y mostrar los eventos marcados.
7. En Reuniones, mostrar «Tu agenda está abierta» con los horarios libres. El permiso ya se vio en el paso 2, al entrar. Desde otra cuenta, mostrar que solo se ven los horarios.
8. En «Yo», mostrar «Borrar mis datos».

Texto para la descripción o para leer en voz alta:

> This is Uno a uno, a networking app for people attending Punta Tech Week. First, the user signs in with Google; we use their name and email to fill in their profile. Then, only if they tap "Import from Google Calendar", we ask for read-only access to the events on calendars they own. We read January 6 to 12 once, find the events that are in the public Punta Tech agenda, and mark them on the user's profile. Nothing else from those events is stored. Separately, after the first sign-in, we ask only for their busy times, so others can book 15 minutes when they are free. They can decline and still sign up. We keep that permission encrypted and give it back when they close the schedule. The user can delete everything from this screen.
