// Public pages Meta requires before the app can go Live (privacy policy, terms, data deletion instructions).
import { BUSINESS, CONTACT_EMAIL, IG_HANDLE, SITE } from "./brand";
import { FAVICON } from "./theme";

const PRIVACY = `<h1>Política de privacidad</h1>
<p>Última actualización: 28 de noviembre de 2026.</p>
<p>Esta app la gestiona ${BUSINESS} (${SITE}) para administrar los mensajes directos y comentarios de Instagram de la cuenta @${IG_HANDLE}. No se ofrece a otras empresas ni usuarios.</p>
<h2>Qué datos recogemos</h2>
<p>Cuando envías un mensaje directo a @${IG_HANDLE}, o comentas en una de sus publicaciones, reels o directos, recibimos el texto del mensaje o comentario, tu ID de usuario de Instagram para esta app y tu nombre de usuario y nombre públicos, a través de la API oficial de Instagram.</p>
<p>Si en un mensaje tocas un botón que te pide tu email antes de darte un recurso, guardamos el email y el nombre que escribas, solo si marcas la casilla de aceptación.</p>
<h2>Cómo los usamos</h2>
<p>Solo para leer y responder a tus mensajes, y para enviarte el recurso que pediste cuando tu comentario incluye una palabra clave que la cuenta anunció (por ejemplo «Comenta GUIA y te mando la guía»). Las respuestas pueden redactarse con un modelo de IA (Claude, de Anthropic), y una persona puede revisarlas antes de enviarlas. Si nos dejaste tu email, lo usamos para enviarte el recurso y novedades de ${BUSINESS}, y puede guardarse en nuestra herramienta de email; puedes darte de baja cuando quieras. No vendemos tus datos, no los usamos para publicidad ni los compartimos con nadie más.</p>
<h2>Conservación</h2>
<p>El historial de conversación se guarda mientras sea necesario para continuar la conversación, y se borra si lo pides.</p>
<h2>Contacto</h2>
<p>${CONTACT_EMAIL}</p>
<hr>
<p><small>English summary: this app is operated by ${BUSINESS} to manage Instagram DMs and comments for @${IG_HANDLE}. It receives message and comment text, your Instagram-scoped ID, username and name through the official Instagram API, uses them only to reply and send the resource you asked for (replies may be drafted by AI), never sells or shares them, and deletes them on request: ${CONTACT_EMAIL}.</small></p>`;

const DELETION = `<h1>Eliminación de datos</h1>
<p>Para borrar todo lo que esta app guarda sobre ti (tus mensajes, nombre de usuario, ID y email si lo dejaste), escribe a ${CONTACT_EMAIL} desde cualquier dirección, o envía el DM «borrar mis datos» a @${IG_HANDLE}, indicando tu usuario de Instagram. Lo borramos en un plazo de 7 días y te lo confirmamos.</p>
<p><small>English: to delete your data, email ${CONTACT_EMAIL} or DM "delete my data" to @${IG_HANDLE} with your Instagram username. We delete it within 7 days and confirm by reply.</small></p>`;

const TERMS = `<h1>Condiciones del servicio</h1>
<p>Última actualización: 28 de noviembre de 2026.</p>
<p>Esta es una herramienta interna gestionada por ${BUSINESS} (${SITE}) para la cuenta de Instagram @${IG_HANDLE}. No se ofrece a otras empresas ni usuarios y no hay nada en lo que registrarse.</p>
<p>Si escribes o comentas a @${IG_HANDLE}, puedes recibir respuestas escritas o redactadas con ayuda de IA y revisadas por una persona. Las respuestas son informativas y no constituyen asesoramiento profesional, financiero ni legal. Puedes dejarlo cuando quieras simplemente no respondiendo, o pedir que te atienda una persona diciéndolo.</p>
<p>Tus datos se tratan como se describe en nuestra <a href="/privacy">Política de privacidad</a>. Para que los borremos, mira <a href="/data-deletion">Eliminación de datos</a>.</p>
<p>Preguntas: ${CONTACT_EMAIL}</p>`;

const PAGES: Record<string, [string, string]> = {
  "/privacy": ["Política de privacidad", PRIVACY],
  "/terms": ["Condiciones del servicio", TERMS],
  "/data-deletion": ["Eliminación de datos", DELETION],
};

export function legalPage(path: string): Response {
  const [title, body] = PAGES[path] ?? PAGES["/privacy"];
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>${FAVICON}
<style>body{margin:0;background:#fff;color:#1b1b1b;font:16px/1.6 system-ui,sans-serif}main{max-width:680px;margin:0 auto;padding:24px 16px}</style>
</head><body><main>${body}</main></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
