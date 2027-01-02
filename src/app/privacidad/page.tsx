import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { Logo } from "@/componentes/logo";
import { fechaBorrado } from "@/lib/evento";

export const metadata: Metadata = { title: "Privacidad", description: "Qué datos usa Uno a uno, para qué, quién los ve y cómo se borran." };

export default function Privacidad() {
  return (
    <main className="privacidad">
      <p className="marca"><Link href="/"><Logo /></Link></p>
      <h1>Privacidad</h1>
      <p>Uno a uno es una página para que la gente del grupo de WhatsApp de Punta Tech, y la que alguien de acá invite, se encuentre del 6 al 12 de enero de 2027. La hace Bruno Ramos, y es quien guarda los datos.</p>

      <h2>Qué guardamos y quién lo ve</h2>
      <ul>
        <li><strong>Lo que cargás:</strong> nombre, qué hacés, de qué sabés, qué buscás, qué ofrecés, tus días, tu LinkedIn y los eventos a los que pensás ir. Lo ve solo la gente que también cargó sus datos.</li>
        <li><strong>Tu WhatsApp:</strong> lo ve toda esa gente o solo con quien tengas una reunión confirmada. Lo elegís vos. Si abrís tu agenda, también lo ve quien te reserve.</li>
        <li><strong>Tu mail:</strong> es opcional y no lo ve nadie más. Lo usamos para avisarte de las propuestas de reunión y para mandarte a tu calendario las confirmadas. Si lo borrás en «Yo» no te mandamos más, y esas reuniones salen de tu calendario.</li>
        <li><strong>A quién conocés, si lo marcás:</strong> la gente que marcaste y la que marcó que te conoce ven que les podés presentar a esa persona.</li>
        <li><strong>Tus reuniones:</strong> las ven las dos personas que se juntan.</li>
        <li><strong>Tu agenda, si la abrís:</strong> esa gente ve en qué horarios te puede reservar. Nadie ve qué tenés en los otros.</li>
        <li><strong>Si le preguntás algo a una persona de la portada:</strong> tu mensaje nos llega por WhatsApp. A esa persona le pasamos tu nombre, qué hacés y tu pregunta, no tu número.</li>
      </ul>
      <p>Bruno administra la página y la cuenta que manda los avisos y las invitaciones, así que también tiene acceso a estos datos.</p>
      <p>Te escribe después del evento solo si marcaste que sí, por WhatsApp o por mail. Tus datos no se venden ni se usan para publicidad.</p>

      <h2>Cuándo se borran</h2>
      <p><strong>El {fechaBorrado()}, 30 días después del evento, se borra todo:</strong> tus datos, tus reuniones, el calendario desde el que salieron las invitaciones, los avisos que te mandamos por mail y los mensajes que nos mandaste por WhatsApp. No queda ninguna copia nuestra.</p>
      <p>Si querés borrarlos antes, entrá a «Yo» y tocá «Borrar mis datos». Se borran en el momento, también tus reuniones. Los avisos por mail que ya salieron y los mensajes que nos mandaste por WhatsApp se borran a mano: pedínoslo, o se van ese día.</p>
      <p>Lo que otra persona haya guardado por su cuenta, como tu número en su teléfono, no lo podemos borrar. En tu calendario también pueden quedar reuniones que ya pasaron.</p>

      <h2>Si usás tu cuenta de Google</h2>
      <ul>
        <li><strong>Para entrar:</strong> Google nos da tu nombre, tu mail y un número que identifica tu cuenta. Con eso completamos tus datos, y vos los podés cambiar. Guardamos el número para reconocerte cuando volvés.</li>
        <li><strong>Para traer tus eventos:</strong> solo si tocás «Traerlos de Google Calendar», leemos una vez tu calendario principal, del 6 al 12 de enero, para ver cuáles están en la agenda de Punta Tech. Guardamos solo cuáles son esos. El resto no se guarda ni lo ve ninguna persona.</li>
        <li><strong>Para abrir tu agenda:</strong> solo si le das permiso a Google, cuando te registrás o después en Reuniones, vemos qué horarios tenés ocupados del 6 al 12 de enero en tu calendario principal. Google no nos dice con qué. Los miramos cuando alguien va a reservar y no los guardamos.</li>
        <li><strong>El único permiso que guardamos es ese,</strong> cifrado, porque te pueden reservar cuando no estás. Lo borramos y se lo devolvemos a Google cuando cerrás tu agenda, cuando borrás tus datos o el {fechaBorrado()}. Si al registrarte elegís que no te reserven, lo devolvemos ahí mismo. También podés sacar el acceso en <a href="https://myaccount.google.com/connections">los ajustes de Google</a>.</li>
      </ul>
      <p>Usamos y transferimos lo que recibimos de las API de Google según la <a href="https://developers.google.com/terms/api-services-user-data-policy">Política de Datos del Usuario de los Servicios de las API de Google</a>, incluidos los requisitos de Uso Limitado.</p>

      <h2>Dónde están</h2>
      <p>Los guardamos en Supabase y la página funciona en Vercel, las dos en servidores de San Pablo. Los avisos por mail y las invitaciones de calendario los manda Google.</p>
      <Suspense fallback={null}><Contacto /></Suspense>

      <section lang="en">
        <h2>Google user data, in English</h2>
        <p>Uno a uno is a networking app for people attending Punta Tech Week, January 6 to 12, 2027. It is run by Bruno Ramos for the Punta Tech WhatsApp group and the people its members invite.</p>
        <ul>
          <li><strong>Sign-in</strong> (openid, email, profile): we use your name and email to fill in your profile, which you can edit, and your Google account ID to recognize you when you come back. Your email is never shown to other people. We use it to email you about meeting proposals, to send you calendar invitations for confirmed meetings and, only if you opt in, to contact you after the event.</li>
          <li><strong>Calendar</strong> (calendar.events.owned.readonly): only when you tap “Traerlos de Google Calendar”, we read the events in your primary calendar between January 6 and 12, once, to find which ones are in the Punta Tech agenda and mark them on your profile. We store only which agenda events matched. Everything else is discarded immediately and no person reads it. We do not store any token for this.</li>
          <li><strong>Availability</strong> (calendar.freebusy): only if you grant it, right after signing up with Google or later when you open your agenda, we check which times you are busy between January 6 and 12, when someone is about to book a meeting with you. We never see what your events are, and we do not store the busy times. We store an encrypted refresh token for this purpose only. We delete and revoke it if you choose not to be booked, when you close your agenda, when you delete your data, or on {fechaBorrado("en-US")}.</li>
        </ul>
        <p>Marked events are visible to other people who signed up. The person who runs the app also has access to the data we store. We do not sell Google user data, use it for advertising, or use it to train AI models. You can delete all your data at any time from the “Yo” tab. On {fechaBorrado("en-US")}, 30 days after the event, we delete everything.</p>
        <p>Uno a uno’s use and transfer to any other app of information received from Google APIs will adhere to the <a href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>, including the Limited Use requirements.</p>
      </section>
    </main>
  );
}

async function Contacto() {
  await connection();
  const mail = process.env.CONTACTO;
  return mail ? <p>Si tenés una duda o querés que borremos tus datos por vos, escribí a <a href={`mailto:${mail}`}>{mail}</a>.</p> : null;
}
