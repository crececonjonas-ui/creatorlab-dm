// My Profile, at the bottom of the sidebar (the connected Instagram account, light / dark, a link to Help, log out), and
// Help, reached from it (the questions that come up running DM automations on Instagram, a line or two each).

import { me, meAvatar, esc, page, type Role } from "./admin";
import type { Env } from "./setter";
import { icon } from "./theme";

export async function profilePage(env: Env, who: Role): Promise<Response> {
  const acct = await me(env);
  const account = acct?.username
    ? `<div class="acct">${meAvatar(acct)}<div><b>${esc(acct.name || acct.username)}</b><br><small>@${esc(acct.username)} · la cuenta de Instagram desde la que se envía</small></div></div>`
    : `<div class="acct">${meAvatar(null)}<div><b>No hay ninguna cuenta de Instagram conectada</b><br><small>Conecta una para empezar a recibir DMs y comentarios.</small></div></div>`;
  return page(
    "Profile",
    `<div class="card"><div class="ph"><div><h2>Cuenta de Instagram</h2></div>${who === "admin" ? `<a href="/auth/start">${acct?.username ? "Reconectar" : "Conectar Instagram"}</a>` : ""}</div>${account}</div>
<div class="card"><div class="ph"><div><h2>Apariencia</h2><p>Se guarda en este navegador.</p></div></div>
<div class="seg" role="group" aria-label="Tema"><button type="button" data-theme-btn="" onclick="setTheme('')">Igual que el sistema</button><button type="button" data-theme-btn="light" onclick="setTheme('light')">Claro</button><button type="button" data-theme-btn="dark" onclick="setTheme('dark')">Oscuro</button></div></div>
<div class="card"><div class="ph"><div><h2>Ayuda y sesión</h2><p>${who === "admin" ? "Has iniciado sesión como propietario." : "Has iniciado sesión como revisor: solo conversaciones de prueba."}</p></div></div>
<a class="li" href="/admin/help" style="margin:0 -12px">${icon("help", 20, 1.8)}<div class="grow"><div class="t">Ayuda</div><div class="s">Preguntas frecuentes sobre DMs y automatizaciones</div></div>${icon("chevron")}</a>
<a class="li" href="/logout" style="margin:0 -12px">${icon("logout", 20, 1.8)}<div class="grow"><div class="t">Cerrar sesión</div></div></a></div>`,
    who,
    env,
  );
}

const HELP: [q: string, a: string][] = [
  [
    "¿Por qué no se envió un DM?",
    "Instagram solo deja que las automatizaciones escriban a alguien en las 24 horas siguientes a su último mensaje, comentario o toque de botón. Después, la ventana se cierra hasta que vuelva a escribir. A mano, desde la app de Instagram, puedes responder siempre.",
  ],
  [
    "¿Por qué «Abiertos» parece bajo?",
    "«Abiertos» cuenta las confirmaciones de lectura, e Instagram solo las envía de quien las comparte. Tómalo como un mínimo: al menos esta cantidad de personas lo abrió.",
  ],
  ["¿Por qué no veo mis botones en el ordenador?", "Instagram solo muestra los botones y respuestas rápidas en su app del móvil. En instagram.com el mensaje aparece como texto. Prueba las automatizaciones desde un móvil."],
  [
    "¿Cómo pruebo una automatización sin tocar sus estadísticas?",
    "Ábrela, pulsa Probar y envía por DM el código de 3 cifras a tu cuenta desde otra cuenta de Instagram. Ejecuta la versión que tienes en pantalla, tantas veces como quieras, en una copia oculta.",
  ],
  [
    "¿Qué cuentan los números de Inicio?",
    "«Mensajes recibidos» no incluye los toques de botón. «Alcance de automatizaciones» son personas que recibieron un DM de una automatización, no mensajes. «Tasa de respuesta» es el porcentaje de ellas que respondió después. «Tasa de clics» es el porcentaje que tocó algún botón o enlace. Las flechas comparan con el mismo número de días justo antes del periodo.",
  ],
  ["¿Puedo enviar DM a mis nuevos seguidores?", "No con la API de Instagram: no avisa cuando alguien te sigue. Los disparadores que existen son palabras clave en comentarios, respuestas a historias, palabras clave por DM y el mensaje de bienvenida."],
  [
    "Un comentario no recibió DM. ¿Qué pasó?",
    "Cada persona recibe un DM por automatización, así que un segundo comentario se ignora. Instagram también limita las respuestas privadas por hora: pasado el límite esperan en cola y salen cuando hay hueco. Los fallos aparecen en «Problemas de entrega» en Inicio.",
  ],
  [
    "¿Cómo consigo el email de quien pide mi recurso?",
    "En la automatización, abre el mensaje, pon el botón en «Abrir enlace» y marca «Pedir email antes de abrir el enlace». Al tocarlo verán una página tuya que pide su email antes de llevarles al recurso. Los emails aparecen en Emails, con descarga en CSV, y en Ajustes puedes conectar tu herramienta de email.",
  ],
  [
    "¿Qué es el ranking de reels?",
    "Una tabla con cada post o reel en el que alguien comentó una palabra clave: cuántos comentaron, pidieron el recurso, recibieron el DM, abrieron el enlace y dejaron su email. Te dice qué contenido te trae leads de verdad.",
  ],
  ["¿Dónde está el interruptor de la IA?", "La IA tiene su propia página. Actívala o desactívala ahí para toda la cuenta, o desde cualquier conversación de la Bandeja solo para esa conversación."],
];

export async function helpPage(env: Env, who: Role): Promise<Response> {
  return page("Help", `<div class="card">${HELP.map(([q, a]) => `<div class="qa"><h3>${q}</h3><p>${a}</p></div>`).join("")}</div>`, who, env);
}
