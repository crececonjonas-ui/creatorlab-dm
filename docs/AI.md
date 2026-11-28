# Respuestas con IA (beta)

La app puede responder DMs por ti con Claude, con tu propia voz, a partir de un guion y unos datos que escribes tú. Es opcional y todavía está en desarrollo. Todo lo demás funciona sin ella, y sigue apagada hasta que completes los pasos de abajo.

**Para qué está pensada:** vender una cosa por DM, como una comunidad de pago o un curso. Conoce a la persona, hace unas preguntas y envía tu enlace cuando encaja. No agenda llamadas y nunca ofrece descuentos.

**Cuánto cuesta:** Anthropic te cobra por lo que escribe la IA, unos céntimos por conversación. La página IA de tu consola muestra el total acumulado.

## Actívala

### 1. Consigue una clave de API de Anthropic

Crea una cuenta en console.anthropic.com, añade un método de pago y crea una clave en **API keys**. Abre `.env` en esta carpeta y pégala después de `ANTHROPIC_API_KEY=`. No la pegues en ningún otro sitio.

### 2. Escribe el guion

Dos archivos contienen todo lo que sabe la IA. Los dos empiezan como plantillas con huecos como `<<FILL: qué va aquí>>`.

- **`src/prompt.ts`**: quién eres, qué vendes, quién lo compra y cómo hablas.
- **`src/knowledge.ts`**: los datos que la gente pregunta antes de comprar. Precio, qué incluye, qué necesitan y los «no» honestos.

Rellena todos los huecos. La IA no se puede activar mientras quede uno.

**La forma fácil:** abre Claude Code en esta carpeta y di **«ayúdame a escribir el guion de la IA»**. Te pregunta por tu oferta, una pregunta cada vez, y rellena los dos archivos.

**Lo más importante es tu voz.** No describas cómo hablas. Pega de 10 a 20 mensajes que hayas escrito de verdad a gente por DM y deja que el guion se construya a partir de ellos: tu longitud, tus minúsculas, tus emojis, tus palabras.

### 3. Publícalo

```bash
npm run setup
```

Guarda tu clave y publica el guion nuevo. Después `npm run check` dice que las respuestas con IA están listas para activarse.

### 4. Pruébala primero en una conversación

Deja el interruptor general apagado. Desde otra cuenta de Instagram, escríbete un DM. Abre esa conversación en la Bandeja de entrada y haz clic en el interruptor de IA de esa conversación para activarla solo ahí. Envía otro mensaje desde la otra cuenta y mira la respuesta.

Lee unas diez respuestas antes de fiarte. Lo que no suene a ti: corrígelo en `src/prompt.ts`. Cualquier dato que haya dicho mal o no supiera: añádelo a `src/knowledge.ts`. Luego `npm run setup` otra vez.

### 5. Actívala para todos

Abre **IA** en la consola y activa las respuestas con IA. A partir de ahí responde cada DM en segundos, dentro de la ventana de 24 horas de Instagram.

## Bueno saberlo

- **Responder a mano pausa la IA** en esa conversación, para que nunca habléis a la vez. Se reactiva tras unas horas (tú eliges cuántas en la página IA).
- **Amigos y familia**, en la página IA: personas a las que la IA nunca debe responder.
- **Cuando no sabe algo, te pasa la conversación** y dice que lo está consultando. Aparecen en la página IA. Cuando respondes una a mano, aprende la respuesta para la próxima vez.
- **Entiende notas de voz y fotos**, no solo texto.
- **Avisar de que es una IA:** en algunos sitios es obligatorio. Pon `DISCLOSE` a `true` en `src/autonomy.ts` y la primera respuesta de la IA en cada conversación lo dirá.
- **Apagarla:** el mismo interruptor. Las automatizaciones siguen funcionando y tú respondes desde la Bandeja.

**Nota:** el guion de ejemplo (`templates/prompt.ts`) está en inglés porque es la estructura interna que lee la IA. Cuando lo rellenes con tus mensajes reales en español, la IA responderá en español.

## Si vendes una comunidad de Skool

Se activan dos extras cuando añades `SKOOL_AUTH_TOKEN` a `.env` (tu cookie `auth_token` de Skool: skool.com → herramientas de desarrollador del navegador → Application → Cookies) y ejecutas `npm run setup`:

- **Nunca le vende a quien ya es miembro.** La IA sabe quién se unió y quién se fue.
- **Se confirman las altas.** Cuando alguien de tus DMs se une, la consola lo marca.

Activa también el **seguimiento de enlaces** en Ajustes, para contar los clics en tu enlace por persona.
