# 🧪 Creator Lab DM

**La automatización de DMs de Instagram de la comunidad Creator Lab, y es tuya.** Alguien comenta una palabra clave en tu reel y en un segundo le llega tu DM con el enlace. Incluye respuestas a historias, palabras clave por DM, un editor visual de flujos, una bandeja de entrada en directo y tus métricas.

Funciona en tu propia cuenta de Cloudflare con la API oficial de Instagram. Tus contactos y conversaciones están en tu propia base de datos y no pagas por contacto. Si has usado Manychat, te vas a sentir como en casa: es una alternativa que instalas tú, para una cuenta de Instagram.

**No necesitas saber programar.** Un comando lo instala y te dice dónde hacer clic. Y si usas Claude Code, solo tienes que decirle «instálalo».

> [!NOTE]
> **Tenerlo funcionando cuesta 5 $ al mes** (el plan Workers Paid de Cloudflare). El software es gratis, y también instalarlo y probarlo, pero para usarlo de verdad necesitas ese plan. Mira [Cuánto cuesta](#cuánto-cuesta).

## Qué hace

- **Comentario → DM.** Alguien comenta tu palabra clave en un post o reel y recibe tu DM, más una respuesta pública opcional bajo su comentario. Funciona en un post concreto, en todos o en el siguiente que publiques.
- **Automatizaciones de historias y DMs.** Se activan cuando alguien responde a tu historia, te menciona en una historia, escribe una palabra clave por DM o te escribe por primera vez.
- **Editor visual de flujos.** Mensajes con botones y respuestas rápidas, esperas, condiciones, tests A/B y etiquetas, dibujados como tarjetas. Los borradores se guardan solos; «Publicar» los activa.
- **Bandeja de entrada.** Todas las conversaciones en directo en un sitio, con fotos, notas de voz y reacciones. Puedes responder a mano cuando quieras.
- **Contactos y etiquetas.** Todas las personas que te escribieron o comentaron, con buscador.
- **Métricas.** Mensajes, personas alcanzadas, tasa de respuesta, clics y tus mejores automatizaciones.
- **Envíos fiables.** Los mensajes se ponen en cola respetando el límite por hora de Instagram y se reintentan; los comentarios perdidos se recuperan y tu móvil puede avisarte si algo falla.
- **Captura de email (exclusivo de Creator Lab DM).** Un botón con enlace puede pedir el email antes de entregar el recurso: el seguidor ve una mini-página tuya («Déjame tu email y te llevo directo a tu recurso»), acepta recibir tus emails y llega al enlace. Los emails quedan en la página **Emails** de tu consola, con descarga en CSV, y si quieres se envían solos a tu herramienta de email (Zapier, Make o un webhook). Quien ya te dejó su email no lo tiene que repetir.
- **Ranking de reels (exclusivo de Creator Lab DM).** Para cada post o reel: cuánta gente comentó, cuántos pidieron el recurso, a cuántos les llegó el DM, cuántos abrieron el enlace y cuántos te dejaron su email. Así sabes qué contenido te trae leads, no solo visualizaciones.
- **Respuestas con IA (beta, opcional).** Un asistente que responde DMs con tu voz. Apagado por defecto: todo lo anterior funciona sin él.

## Qué necesitas

| | Coste | Notas |
| --- | --- | --- |
| Una cuenta **profesional** de Instagram | Gratis | Empresa o Creador. Cámbiala en la app de Instagram: Configuración → Tipo de cuenta y herramientas. |
| Una cuenta de Facebook **sin restricciones de publicidad** | Gratis | Se usa una vez, para registrar tu propia app en Meta. Instagram lo exige a cualquier herramienta de DMs. Compruébalo antes en [business.facebook.com/business-support-home](https://business.facebook.com/business-support-home) → Ver mis cuentas: no debe poner «Cuenta restringida» (ver [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md)). |
| Una cuenta de Cloudflare | 5 $ al mes | Es donde funciona la app. La instalación te la crea. Instalar y probar es gratis; el uso real necesita Workers Paid. |
| Un ordenador con Node.js 22 o más nuevo | Gratis | Mac, Windows o Linux. Descárgalo de [nodejs.org](https://nodejs.org) (el botón grande «LTS»). |

Resérvate unos 45 minutos. La mayor parte es hacer clic en la web de desarrolladores de Meta, y la instalación te prepara una página con cada clic y tus datos ya rellenados.

## Cuánto cuesta

El software es gratis y de código abierto. Para funcionar necesita el **plan Workers Paid de Cloudflare, 5 $ al mes**. Instagram y Meta no cobran nada, y las respuestas con IA (opcionales) cuestan unos céntimos por conversación, que pagas a Anthropic.

**Por qué no basta el plan gratis.** Cloudflare corta cada ejecución a los 10 milisegundos de procesamiento. La tarea que corre cada minuto (esperas de más de 15 segundos, seguimientos, reintentos, envíos masivos, alertas al móvil, recuperar mensajes perdidos) necesita más en cuanto la cuenta tiene uso real, y esas partes dejan de funcionar sin avisar. El plan gratis además limita la base de datos a 5 millones de filas leídas y 100.000 escritas al día, y una bandeja real las agota.

**Comparado con Manychat:** Manychat cobra según tus contactos activos (cuanto más creces, más pagas). Cloudflare no cobra por contacto: Workers Paid incluye 10 millones de peticiones y 25.000 millones de filas leídas al mes.

Para cambiar de plan: [dash.cloudflare.com](https://dash.cloudflare.com) → Workers & Pages → Plans → Workers Paid.

## Instálalo

### 1. Descarga el código

Abre una terminal. En Mac es la app **Terminal**; en Windows, **PowerShell**. Pega:

```bash
git clone https://github.com/crececonjonas-ui/creatorlab-dm.git
```

```bash
cd creatorlab-dm
```

¿No tienes `git`? Instálalo desde [git-scm.com](https://git-scm.com) y vuelve a ejecutar las dos líneas.

### 2. Ejecuta la instalación

**La forma más fácil** es con [Claude Code](https://claude.com/claude-code). Ábrelo en la carpeta:

```bash
claude
```

Y escribe **instálalo**. Claude lo ejecuta todo, te explica cada paso en español y te guía en las partes que necesitan tus manos.

**O hazlo tú.** Te hace tres preguntas y hace el resto:

```bash
npm run setup
```

En ambos casos puedes parar cuando quieras. Vuelve a ejecutarlo y sigue donde lo dejó.

### Qué hace la instalación y qué haces tú

| La instalación hace esto por ti | Tú haces esto |
| --- | --- |
| Instala las herramientas | Respondes tres preguntas: tu usuario de Instagram, tu nombre o negocio y un email de contacto |
| Crea tu base de datos y la cola de mensajes en Cloudflare | Haces clic en **Allow** cuando Cloudflare se abre en el navegador |
| Crea todas las tablas de la base de datos | |
| Genera tus contraseñas y las guarda de forma segura | |
| Publica la app en tu propia dirección | |
| Escribe **MY-SETUP.md**: la dirección y contraseña de tu consola, y cada clic de Meta con tus datos rellenados | Sigues sus pasos en la web de Meta (unos 15 minutos; con Claude in Chrome, Claude hace los clics por ti) y pegas el App secret |
| Comprueba que Instagram llega a tu app | Haces clic en **Iniciar sesión con Instagram** en tu consola nueva |
| Espera a que llegue tu primer mensaje de prueba | Envías un DM a tu cuenta desde otra cuenta |

### 3. Compruébalo

```bash
npm run check
```

Revisa tu instalación en directo y te dice, en palabras sencillas, qué funciona y qué hay que arreglar.

## Tu primera automatización

1. Abre tu consola (la dirección está en `MY-SETUP.md`) y haz clic en **Automatizaciones** → **Nueva automatización**.
2. Elige la plantilla **Palabra clave en comentario → DM con enlace** (o **Empezar desde cero** y el disparador **El usuario comenta en tu post o reel**). Elige el post y escribe una palabra clave como `GUIA`.
3. Haz clic en la tarjeta del mensaje y escribe el DM. Pon tu enlace en su botón.
4. Haz clic en **Probar**. Te da un código de 3 cifras: envíalo por DM a tu cuenta desde otra cuenta para ver el flujo completo, tantas veces como quieras.
5. Haz clic en **Publicar**. A partir de ahora, quien comente la palabra clave recibe el DM.

**¿Quieres su email?** En el paso 3, pon el botón en **Abrir enlace**, pega el enlace de tu recurso y marca **Pedir email antes de abrir el enlace**. Cambia el texto de esa página y conecta tu herramienta de email en **Ajustes → Captura de email**.

## Cómo funciona, en palabras sencillas

```mermaid
flowchart LR
  A["Alguien comenta o escribe<br/>en Instagram"] -->|"Instagram avisa<br/>a tu app"| B["Tu Creator Lab DM<br/>(en Cloudflare)"]
  B -->|"envía tu respuesta"| A
  B <--> C[("Tu base de datos")]
  D["Tú, en la consola"] <--> B
```

- **Instagram avisa a tu app** en el momento en que alguien comenta o escribe. Ese aviso se llama *webhook*.
- **Tu app** es un pequeño programa que funciona en Cloudflare (lo llaman *Worker*). Siempre está encendida: tu ordenador puede estar apagado.
- Busca una automatización que encaje y **envía tu respuesta** con la API oficial de Instagram.
- Todo se guarda en **tu base de datos**, también en tu cuenta de Cloudflare.
- **La consola** es la web donde creas automatizaciones, lees tu bandeja y ves tus números.

La explicación larga, con glosario: [docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md).

## Comandos del día a día

Ejecútalos dentro de la carpeta `creatorlab-dm`.

| Comando | Qué hace |
| --- | --- |
| `npm run check` | ¿Funciona todo? Te dice qué falla y cómo arreglarlo. |
| `npm run update` | Descarga la versión más nueva y la publica. Tus ajustes no se tocan. |
| `npm run setup` | Vuelve a ejecutarlo después de cambiar un ajuste o añadir una clave. Siempre es seguro. |
| `npm run preview` | Abre una consola de práctica en tu ordenador con datos inventados. No se envía nada. |

## Dónde están tus cosas

Estos archivos son tuyos. Git los ignora, así que las actualizaciones nunca los sobrescriben y nunca se suben por accidente.

| Archivo | Qué contiene |
| --- | --- |
| `fewchat.config.json` | Tus respuestas: usuario de Instagram, nombre del negocio, tu enlace |
| `.env` | Tus contraseñas y claves. No lo compartas nunca. |
| `MY-SETUP.md` | La dirección de tu consola, tu contraseña y tus pasos de Meta. No lo compartas nunca. |
| `src/prompt.ts`, `src/knowledge.ts` | El guion de la IA, si la activas |

## Actualizaciones

```bash
npm run update
```

Descarga la versión más nueva, aplica los cambios de base de datos que traiga y la publica. Los archivos de arriba no se tocan.

**¿Cambiaste el código tú?** Si una actualización toca un archivo que editaste, `npm run update` se detiene antes de cambiar nada (verás «Not possible to fast-forward» o «Your local changes would be overwritten») y tu app sigue funcionando con tu versión. Con Claude Code, pídele «integra la última actualización y conserva mis cambios».

## Preguntas

**¿Necesito programar?** No. La instalación es un comando y las automatizaciones se crean con clics.

**¿Esto lo permite Instagram?** Usa solo la API oficial de Instagram, la misma que usan otras herramientas de DMs, y respeta sus reglas por diseño. Cumplirlas sigue siendo responsabilidad tuya.

**¿Dónde están mis datos?** En una base de datos de tu propia cuenta de Cloudflare. Nadie más puede verlos, tampoco Creator Lab.

**¿Puede llevar más de una cuenta de Instagram?** Una por instalación. Para una segunda, instálalo otra vez en otra carpeta con `npm run setup -- --name=creatorlab-dm-2`.

**¿Puede enviar DM a mis nuevos seguidores?** No. Instagram no avisa a las apps externas cuando alguien te sigue.

**Algo no funciona.** Ejecuta `npm run check` y mira [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md). Si sigues atascado, pregunta en la comunidad Creator Lab con lo que muestra `npm run check`. **Nunca compartas tu `.env` ni tu `MY-SETUP.md`**: contienen tus contraseñas.

## Respuestas con IA (beta)

Un asistente opcional puede responder DMs con tu voz usando Claude, a partir de un guion y unos datos que escribes tú. Está apagado por defecto y no se puede activar hasta que su guion esté escrito. Cómo activarlo: [docs/AI.md](docs/AI.md).

## Las reglas de Instagram

- Los mensajes automáticos solo se envían en las 24 horas siguientes al último mensaje, comentario o toque de botón de esa persona. A mano, desde la app de Instagram, puedes responder siempre.
- Para una cuenta tuya basta con el acceso estándar de Meta. No necesitas App Review, pero tu app de Meta tiene que estar en **Live**.
- Los botones y respuestas rápidas se ven en la app de Instagram del móvil, no en el ordenador.
- En algunos sitios es obligatorio avisar de que responde un bot. Si activas la IA, pon `DISCLOSE` en `src/autonomy.ts` donde te aplique.
- Las fotos, notas de voz y vídeos se cargan cuando los miras y nunca se guardan, según los términos de la plataforma de Meta.

## Para desarrolladores

```bash
npm test            # todos los tests, con SQL real mediante una base D1 local
npm run typecheck
npm run deploy      # se niega mientras la instalación no esté terminada
npx wrangler tail   # logs en directo
node scripts/fc.mjs # gestiona automatizaciones desde la terminal
```

[CLAUDE.md](CLAUDE.md) explica cómo está organizado el código.

## Licencia y créditos

[MIT](LICENSE). Creator Lab DM es una versión adaptada para la comunidad Creator Lab de [FewChat](https://github.com/jasonc00person/fewchat), creado por [@jasoncooperson](https://www.instagram.com/jasoncooperson/).

No es la versión oficial de FewChat: Jason Cooperson no la mantiene ni le da soporte, y las dudas sobre esta versión van a la comunidad Creator Lab. Es un proyecto independiente. No está afiliado, respaldado ni patrocinado por Manychat, Meta, Instagram, Cloudflare, Anthropic o Skool. Sus nombres son marcas de sus dueños y se usan aquí solo para decir con qué funciona.
