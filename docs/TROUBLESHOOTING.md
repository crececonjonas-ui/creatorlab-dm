# Solución de problemas

**Empieza siempre por aquí:**

```bash
npm run check
```

Revisa tu instalación en directo y te dice qué funciona y qué no, con la solución al lado de cada problema. Casi toda esta página es la versión larga de lo que te dice.

Volver a ejecutar `npm run setup` siempre es seguro. Nunca borra nada y sigue desde donde se quedó.

## Durante la instalación

| Lo que ves | Qué hacer |
| --- | --- |
| `npm: command not found` o `node: command not found` | Node.js no está instalado. Descárgalo de nodejs.org (el botón «LTS»), cierra y vuelve a abrir la terminal y repite. |
| «necesita Node 22 o más nuevo» | Instala la versión actual desde nodejs.org encima de la antigua. |
| No se abrió la pestaña de Cloudflare | Vuelve a ejecutar `npm run setup`. Si sigue sin abrirse, copia en el navegador el enlace que muestra la terminal. |
| «Cloudflare quiere que primero verifiques tu email» | Haz clic en el enlace del correo que te envió Cloudflare al registrarte y vuelve a ejecutar la instalación. |
| «aún no tiene una dirección workers.dev» | Cada cuenta de Cloudflare elige un nombre, una sola vez. Abre dash.cloudflare.com → Workers & Pages, elige un subdominio y vuelve a ejecutar la instalación. |
| «ya tiene un Worker llamado creatorlab-dm» | Ya hay algo con ese nombre en tu cuenta de Cloudflare. La instalación se detiene en vez de reemplazarlo y te muestra las dos opciones. |
| Algo sobre tu plan o sobre colas (queues) | Abre dash.cloudflare.com → Workers & Pages → Plans, cambia a Workers Paid (5 $ al mes) y vuelve a ejecutar la instalación. |
| Cualquier otra cosa | Los detalles completos están en `.wrangler/setup.log`. Puede contener el id y el email de tu cuenta de Cloudflare: léelo antes de compartirlo. |

## La app de Meta

Son los pasos de `MY-SETUP.md`. El número de paso es donde mirar.

| Problema | Causa habitual |
| --- | --- |
| Meta dice que no pudo validar la callback URL o el verify token | En una app nueva (Unified login), la instalación configura el webhook sola: vuelve a ejecutar `npm run setup`. En una app antigua con Instagram login es el paso 5: un espacio de más o un valor equivocado; cópialos otra vez. Si `npm run check` marca ✓ en «Responde a la comprobación del webhook», tu parte está bien. |
| Un error sobre la redirect URI al iniciar sesión | Paso 5 (apps antiguas: paso 6): la redirect URL tiene que coincidir exactamente y terminar en `/auth/callback`. |
| Un error sobre tu rol de desarrollador o sobre no ser tester | Apps antiguas con Instagram login, paso 8: añade tu cuenta de Instagram como Instagram tester **y** acepta la invitación dentro de Instagram. Hacen falta las dos cosas. |
| El botón **Business login settings** no hace nada | Despliega primero esa sección de la página y luego haz clic. |
| Meta dice «API setup with Instagram login is not available for newer apps» | Es normal en cualquier app creada desde finales de octubre de 2026. Los pasos por defecto son para ese tipo (Unified login). Solo una app antigua que aún ofrece Instagram login necesita `npm run setup -- --login=instagram`. |
| «Meta no compartió ninguna cuenta de Instagram» al iniciar sesión | A la configuración de login le falta `business_management` (pasos 6 y 7), o no marcaste tu cuenta cuando Meta preguntó. Añádelo y vuelve a iniciar sesión. |
| Tu cuenta de Instagram no aparece en la lista de Meta al iniciar sesión | Aún no está en tu portfolio empresarial: business.facebook.com/settings → Instagram accounts → Add (paso 3). |
| Meta no te deja publicar (o pasar a Live) | Te dice qué falta, normalmente la URL de la política de privacidad, el icono o la categoría en App settings → Basic. |
| Meta habla de App Review | Puedes saltártelo. Para una cuenta de Instagram tuya basta con el acceso estándar. |
| «Se ha restringido tu acceso a la publicidad» o «Tu cuenta ahora está restringida» al crear o conectar el portfolio empresarial | **Tu Facebook tiene una restricción publicitaria** (aunque tu perfil esté bien). Con ella Meta no deja crear ni conectar portfolios, y las apps nuevas de Instagram lo exigen. No es un fallo de Creator Lab DM y no se puede saltar. Mira «Mi Facebook tiene la publicidad restringida» más abajo. |

## Mi Facebook tiene la publicidad restringida

Compruébalo **antes de empezar**: entra en [business.facebook.com/business-support-home](https://business.facebook.com/business-support-home) → **Ver mis cuentas**. Si al lado de tu nombre pone **«Cuenta restringida»**, Meta no te dejará terminar la instalación.

- **Pide la revisión:** en esa misma página, entra en tu cuenta y pulsa **«Solicitar revisión»** o **«Revisar perfil de Facebook»**. Activa antes la **verificación en dos pasos** de Facebook (Centro de cuentas → Contraseña y seguridad).
- **Si el botón da «Se ha producido un error»:** pruébalo desde el móvil (Meta Business Suite → ☰ → Configuración → Ayuda y comentarios → Servicio de ayuda) y, si sigue igual, usa **Informar de un problema** en esa misma pantalla.
- **No crees una cuenta de Facebook nueva** para saltarte el bloqueo: va contra las normas de Meta y puede empeorar la restricción de tu cuenta principal.
- **Alternativa legítima:** que la app y el portfolio los cree el Facebook de otra persona de confianza de tu equipo; tú gestionas todo luego desde la consola.

## No llegan los mensajes

`npm run check` dice «Nunca ha llegado nada de Instagram», o tu Bandeja sigue vacía.

1. **¿Está publicada la app de Meta (Live)?** Paso 8 (apps antiguas: paso 9). Hasta entonces, Instagram solo entrega mensajes de cuentas que tienen un rol en tu app.
2. **¿Está configurado el webhook?** `npm run check` te lo dice; en una app nueva, `npm run setup` lo vuelve a configurar. Apps antiguas: paso 5.
3. **¿Llegan los comentarios pero los DMs tardan un minuto (o no llegan)?** En una app con Unified login es una limitación de Meta cuando tu Instagram está vinculado a una página de Facebook y esa página no se compartió al iniciar sesión. Abre `<tu dirección>/auth/start` y, cuando Meta pregunte, elige esa página además de tu cuenta de Instagram.
4. **¿Está conectado Instagram?** Iniciar sesión con Instagram la primera vez es lo que le dice a Instagram que envíe los mensajes de esta cuenta a tu app. Si dudas, abre `<tu dirección>/auth/start` y vuelve a aprobar. No hace daño.
5. **Prueba desde otra cuenta.** Un mensaje que te envías a ti mismo no cuenta.

## Una automatización no se activa

- **¿Está ACTIVA?** Un borrador no hace nada hasta que pulsas Publicar. APAGADA significa que se desactivó.
- **¿La palabra clave aparece como palabra completa?** `GUIA` encaja con «guia porfa» pero no con «guias». Añade el plural como segunda palabra clave, separada por una coma.
- **¿Está en el post correcto?** Una automatización de un post ignora los comentarios de los demás.
- **¿Esa persona ya la recibió?** Cada persona recibe una automatización una vez. Para probar muchas veces, usa el botón **Probar** del editor: te da un código de 3 cifras para enviar por DM desde otra cuenta.
- **¿La misma palabra clave encajó con otra automatización?** La de un post concreto gana a la de todos los posts.
- **¿Inicio muestra «Problemas de entrega»?** Ahí aparece el motivo que dio Instagram.

## Un DM no se entregó

- **«The requested user cannot be found»**: esa cuenta se borró o te bloqueó. No hay nada que arreglar.
- **Demasiado tarde**: pasaron más de 24 horas desde su último mensaje. Es la regla de Instagram y la app no lo intenta.
- **«not the thread owner»**: otra herramienta de DMs en la misma cuenta es dueña de esa conversación. No uses la misma palabra clave en dos herramientas.
- **No se ven los botones**: los botones y respuestas rápidas solo aparecen en la app de Instagram del móvil, no en el ordenador.
- **Muchos esperando para enviarse**: Instagram permite unos 750 DMs por comentario a la hora. La app pone el resto en cola y los envía a lo largo de la hora.
- **Los DMs por comentario salen, pero las esperas de más de 15 segundos, seguimientos, reintentos o envíos masivos nunca**: seguramente estás en el plan gratis de Cloudflare. Cambia a Workers Paid (5 $ al mes): dash.cloudflare.com → Workers & Pages → Plans.
- **«The thread owner has archived or deleted this conversation, or the thread does not exist»** en un post que está explotando: Instagram limita cuántas conversaciones nuevas puede empezar una cuenta por hora (unas 300). La app reintenta sola cuando Instagram afloja y responde bajo el comentario pidiendo que te escriban la palabra clave por DM. Pausa cualquier envío masivo mientras tanto y no fuerces reintentos.

## La consola

- **¿Olvidaste la contraseña?** Está en `MY-SETUP.md` y en `.env` como `ADMIN_PASSWORD`. Para cambiarla: edita esa línea de `.env` y ejecuta `npm run setup`.
- **¿No aparece el botón «Iniciar sesión con Instagram»?** En el móvil solo aparece el formulario de contraseña. Usa la contraseña, o un ordenador.
- **Una página de «Un segundo» que se recarga sola**: algo falló un momento. Si no se quita, mira «Todo se paró a la vez».
- **«Iniciar sesión con Instagram» te rechaza**: solo deja entrar a la cuenta de Instagram para la que se instaló. ¿Pusiste mal el usuario? Corrige `instagram_handle` en `fewchat.config.json` y ejecuta `npm run setup`.

## Todo se paró a la vez

**«Application request limit reached» (code 4) en Problemas, o una alerta en el móvil sobre el límite de Meta**: Meta limita cuántas llamadas puede hacer tu app, y un post que explota puede agotarlo. Cuando pasa, la app deja de llamar a Instagram durante 5 minutos (más cada vez que se repite, hasta una hora) para no empeorarlo. No se pierde nada: los DMs por comentario esperan en cola, los mensajes de las automatizaciones continúan donde se quedaron y los envíos masivos se pausan solos. No reinicies ni vuelvas a publicar para «arreglarlo»: se resuelve solo.

En el plan gratis de Cloudflare la base de datos solo puede leer y escribir cierta cantidad al día. Una bandeja con movimiento la agota, y la consola, las automatizaciones y los mensajes entrantes se paran hasta medianoche UTC. La solución es Workers Paid (5 $ al mes).

## Actualizar

| Lo que ves | Qué hacer |
| --- | --- |
| «Not possible to fast-forward» o «Your local changes would be overwritten» | Cambiaste código y la actualización toca los mismos archivos. No se cambió nada y tu app sigue funcionando. Guarda tus cambios (`git add -A && git commit -m "Mis cambios"`), ejecuta `git pull --no-rebase` y luego `npm run update` otra vez. O pídele a Claude Code que lo haga conservando tus cambios. |
| «CONFLICT» después de `git pull --no-rebase` | Tú y la actualización cambiasteis las mismas líneas. Git marca cada sitio entre `<<<<<<<` y `>>>>>>>`. Deja lo que quieras, borra las marcas y haz `git add -A && git commit`. O pídele a tu agente de IA que termine la fusión. |

## Verlo en directo

```bash
npx wrangler tail
```

Muestra lo que hace tu app en este momento. Envíate un DM de prueba y míralo llegar. Pulsa Ctrl+C para parar.

## Empezar de cero o desinstalar

Para volver a responder las preguntas: borra `fewchat.config.json` y ejecuta `npm run setup`.

Para quitar la app de Cloudflare del todo (esto borra tus conversaciones y automatizaciones para siempre), ejecuta esto en orden. Cambia `creatorlab-dm` si elegiste otro nombre:

```bash
npx wrangler queues consumer remove creatorlab-dm-send creatorlab-dm
```

```bash
npx wrangler delete --name creatorlab-dm
```

```bash
npx wrangler queues delete creatorlab-dm-send
```

```bash
npx wrangler d1 delete creatorlab-dm
```

Después borra tu app en developers.facebook.com y quítala en Instagram en Configuración → Permisos de sitios web → Apps y sitios web.

## Pedir ayuda

Pregunta en la comunidad Creator Lab con lo que muestra `npm run check` y lo que esperabas que pasara. **Nunca publiques tu `.env` ni tu `MY-SETUP.md`**: contienen tus contraseñas.
