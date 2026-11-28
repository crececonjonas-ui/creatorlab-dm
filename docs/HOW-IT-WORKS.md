# Cómo funciona Creator Lab DM, en palabras sencillas

No necesitas nada de esto para usar la app. Está aquí por si tienes curiosidad, o por si algo falla y quieres saber qué pieza mirar.

## Las cinco piezas

| Pieza | Qué es | Dónde está |
| --- | --- | --- |
| **Instagram** | Donde tus seguidores comentan y te escriben | Instagram |
| **Tu app de Meta** | Tu permiso. Instagram solo deja que una app registrada lea y envíe DMs de una cuenta, así que la instalación te hace registrar una. Es gratis y solo la usas tú. | developers.facebook.com |
| **Tu Creator Lab DM** | Un pequeño programa siempre encendido. Recibe lo que pasa en tu Instagram y envía tus respuestas. | Tu cuenta de Cloudflare |
| **Tu base de datos** | Cada conversación, contacto, automatización y número | Tu cuenta de Cloudflare |
| **La consola** | La web donde creas automatizaciones, lees tu bandeja y ves tus números. Es parte de tu app, en tu propia dirección. | Tu navegador |

Cuando termina la instalación no se ejecuta nada en tu ordenador. Puedes cerrar el portátil: tus automatizaciones siguen respondiendo.

## Qué pasa cuando alguien comenta

Imagina que tu automatización es «cuando alguien comente `GUIA` en este reel, mándale la guía por DM».

1. **Comenta «guia».** Instagram ve que tu app de Meta está escuchando y en menos de un segundo envía un aviso a tu app. (Ese aviso se llama *webhook*.)
2. **La app comprueba que es Instagram de verdad.** Cada aviso va firmado con el secreto de tu app. Lo que no va firmado se descarta.
3. **Busca una automatización que encaje.** La palabra clave tiene que aparecer como palabra completa. Las mayúsculas dan igual: `guia`, `Guia` y `GUIA!!` encajan; `guias` no.
4. **Envía tu DM** con la API oficial de Instagram, y tu respuesta pública bajo el comentario si escribiste una.
5. **La persona toca tu botón.** Instagram avisa a la app y sale el siguiente mensaje de tu flujo.
6. **Todo se guarda.** La conversación aparece en tu Bandeja de entrada y suben los números en Inicio y en la automatización.

Cada persona recibe una automatización una sola vez. Si vuelve a comentar la misma palabra, no se envía dos veces.

**Cuando un post se hace viral.** Instagram solo deja que una cuenta empiece cierto número de conversaciones nuevas por hora (unas 300). A partir de ahí rechaza el DM a quien nunca te ha escrito. La app no se rinde: responde bajo su comentario pidiéndole que te escriba la palabra clave por DM (una conversación que empieza *la otra persona* no tiene límite), le envía la automatización en cuanto lo hace y reintenta el resto cuando Instagram afloja.

## Qué pasa cuando alguien te escribe por DM

Lo mismo, sin el comentario. El mensaje llega al momento a tu Bandeja de entrada. Si tienes una automatización para una palabra clave por DM, una respuesta a historia o un primer mensaje, se ejecuta. Si no, el mensaje espera a que respondas desde la Bandeja o desde la app de Instagram.

## La regla de las 24 horas

La regla más importante de Instagram para cualquier herramienta de DMs: **un mensaje automático solo se puede enviar en las 24 horas siguientes al último mensaje, comentario o toque de botón de esa persona.** Después, la puerta se cierra hasta que vuelva a escribir. La app nunca envía fuera de esa ventana, y cada conversación de la Bandeja muestra cuánto tiempo queda.

Tú, a mano, siempre puedes responder desde la app de Instagram. La regla es solo para la automatización.

## Tus contraseñas y claves

La instalación las crea en tu ordenador y las guarda en dos sitios:

- **`.env`** en esta carpeta: tu copia.
- **Los secretos de tu Worker** en Cloudflare: guardados cifrados. Tu app puede usarlos, pero nadie puede volver a leerlos, ni siquiera tú.

`MY-SETUP.md` también tiene la contraseña de tu consola, para que la encuentres. Git ignora todos estos archivos, así que nunca se suben si compartes tu código.

## Cómo funcionan las actualizaciones

`npm run update` descarga la versión más nueva, aplica los cambios de base de datos que traiga (cada cambio se aplica una vez y se anota) y la publica. Tus ajustes están en `fewchat.config.json` y `.env`, que las actualizaciones nunca tocan.

## Cuánto cuesta tenerlo funcionando

- **El plan Workers Paid de Cloudflare, 5 $ al mes.** Hace falta para el uso real. Instalar y probar en el plan gratis no cuesta nada, pero el plan gratis corta cada ejecución a los 10 milisegundos de procesamiento, y la tarea de cada minuto (esperas de más de 15 segundos, seguimientos, reintentos, envíos masivos, alertas al móvil, recuperar mensajes perdidos) necesita más en cuanto lo usas de verdad. Cámbialo en dash.cloudflare.com → Workers & Pages → Plans.
- **Las respuestas con IA**, si las activas, las cobra Anthropic según lo que escriben: unos céntimos por conversación.
- **Instagram y Meta** no cobran nada.

## Glosario

- **API**: la puerta oficial que usa un programa para hablar con un servicio. La app solo usa la oficial de Instagram.
- **Automatización**: un «cuando pase esto, envía aquello» que creas en la consola. También se llama flujo.
- **Cloudflare**: la empresa cuyos ordenadores hacen funcionar tu app.
- **Consola**: la web de tu app, en tu propia dirección terminada en `/admin`.
- **D1**: el nombre que Cloudflare da a la base de datos.
- **Deploy (publicar)**: poner una versión de la app en marcha. La instalación y la actualización lo hacen por ti.
- **Palabra clave**: la palabra que activa una automatización.
- **App de Meta**: tu registro en Meta que deja a la app actuar en tu cuenta de Instagram.
- **Node.js**: el programa gratuito que ejecuta la instalación en tu ordenador.
- **Respuesta privada**: el nombre que Instagram da al DM que una herramienta puede enviar a quien acaba de comentar. Una por comentario.
- **Cola**: una fila de espera para los mensajes salientes, para que salgan en orden y por debajo del límite por hora de Instagram.
- **Secreto**: una contraseña o clave guardada cifrada en tu Worker.
- **Terminal**: la app donde escribes comandos (Terminal en Mac, PowerShell en Windows).
- **Token**: el pase de Instagram que deja a la app actuar en tu cuenta. La app lo renueva sola.
- **Disparador (trigger)**: lo que inicia una automatización: un comentario, una respuesta a historia, una palabra clave por DM.
- **Webhook**: el aviso que Instagram envía a tu app en cuanto pasa algo.
- **Worker**: el nombre que Cloudflare da a un pequeño programa siempre encendido. Tu app es uno.
- **wrangler**: la herramienta de terminal de Cloudflare. La instalación la maneja por ti.
