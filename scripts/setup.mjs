#!/usr/bin/env node
// FewChat's installer. One command takes a fresh copy of this folder to a live FewChat on your own Cloudflare account:
//
//   npm run setup     the guided setup. Safe to run again at any time: it picks up where it stopped.
//   npm run check     looks at your live install and says, in plain words, what works and what doesn't.
//   npm run update    after `git pull`: applies new database changes and puts the new version live.
//
// What is yours lives in files git never touches, so updating never fights with your settings:
//   fewchat.config.json            your answers (handle, business, link) and the ids setup collected
//   .env                           your passwords and keys
//   src/prompt.ts, src/knowledge.ts  the optional AI's script, once you write it
// wrangler.jsonc and src/brand.ts are built from templates/ and fewchat.config.json every time this runs.
//
// It needs nothing but Node: no extra packages, and it runs the same on Mac, Windows and Linux.

import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const at = (...p) => join(ROOT, ...p);
const CONFIG = at("fewchat.config.json");
const ENV_FILE = at(".env");
const SHEET = at("MY-SETUP.md");
const LOG = at(".wrangler", "setup.log");
const TRACK = "_fewchat_migrations"; // which files in migrations/ this database already has

const args = process.argv.slice(2);
const MODE = args.find((a) => !a.startsWith("-")) ?? "setup";
const flag = (name) => {
  const hit = args.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  return hit === undefined ? undefined : hit.includes("=") ? hit.slice(hit.indexOf("=") + 1) : "true";
};
const TTY = Boolean(process.stdin.isTTY && process.stdout.isTTY) && !flag("no-input");
// Test hook: build the database in wrangler's local store and skip everything that needs a Cloudflare account.
const LOCAL = process.env.FEWCHAT_SETUP_LOCAL === "1";

// ---------------------------------------------------------------------------------------------------------- output

const color = (n) => (s) => (process.stdout.isTTY && !process.env.NO_COLOR ? `\x1b[${n}m${s}\x1b[0m` : String(s));
const bold = color(1), dim = color(2), green = color(32), red = color(31), yellow = color(33), cyan = color(36);
const say = (s = "") => console.log(s);
const ok = (s) => say(`  ${green("✓")} ${s}`);
const warn = (s) => say(`  ${yellow("!")} ${s}`);
const bad = (s) => say(`  ${red("✗")} ${s}`);
const info = (s) => say(`    ${dim(s)}`);
let stepNo = 0;
const step = (title, why) => {
  say();
  say(bold(cyan(`${++stepNo}. ${title}`)));
  if (why) say(dim(`   ${why}`));
};

// Stops the run with what to do next. Nothing is lost: running `npm run setup` again continues from here.
class Stop extends Error {
  constructor(message, { failed = false } = {}) {
    super(message);
    this.failed = failed;
  }
}
const waitFor = (lines) => new Stop([].concat(lines).join("\n"));
const fail = (lines) => new Stop([].concat(lines).join("\n"), { failed: true });

function log(text) {
  try {
    mkdirSync(dirname(LOG), { recursive: true });
    appendFileSync(LOG, `\n[${new Date().toISOString()}] ${text}\n`);
  } catch {
    // a log we can't write is not a reason to stop
  }
}

// ----------------------------------------------------------------------------------------------------------- input

let rl = null;
function ask(question, { fallback = "", check = () => null } = {}) {
  return new Promise((resolve) => {
    rl ??= createInterface({ input: process.stdin, output: process.stdout });
    const again = () =>
      rl.question(`  ${question}${fallback ? dim(` [${fallback}]`) : ""}\n  › `, (raw) => {
        const value = raw.trim() || fallback;
        const problem = check(value);
        if (problem) {
          say(`  ${red(problem)}`);
          return again();
        }
        resolve(value);
      });
    again();
  });
}
// A secret typed or pasted into the terminal: what goes in is never shown.
function askHidden(question) {
  return new Promise((resolve) => {
    rl?.close();
    rl = null;
    const hidden = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    hidden._writeToOutput = (text) => {
      if (text.includes(question)) process.stdout.write(text);
    };
    hidden.question(`  ${question}\n  › `, (raw) => {
      hidden.close();
      process.stdout.write("\n");
      resolve(raw.trim());
    });
  });
}
const enter = (what) => ask(`${what} ${dim("(press Enter)")}`);
function openInBrowser(url) {
  if (!TTY) return;
  const [cmd, cmdArgs] = process.platform === "darwin" ? ["open", [url]] : process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : ["xdg-open", [url]];
  try {
    spawnSync(cmd, cmdArgs, { stdio: "ignore", timeout: 5000 });
  } catch {
    // the address is printed too
  }
}

// ------------------------------------------------------------------------------------- your settings, kept in JSON

const BLANK = {
  instagram_handle: "",
  business_name: "",
  contact_email: "",
  website: "",
  link: "",
  community_name: "",
  skool_slugs: [],
  worker_name: "creatorlab-dm",
  cloudflare_account_id: "",
  database_id: "",
  instagram_app_id: "",
  // "unified" (every Meta app created since late October 2026) or "instagram" (older apps that still offer
  // API setup with Instagram login). Empty = decided by basics(): an install that already has an app id is "instagram".
  login: "",
  login_config_id: "",
  url: "",
};
// A copy of FewChat from before this installer kept its settings inside wrangler.jsonc and src/brand.ts themselves.
// Read them out once, so an older install carries on without answering anything again.
function adopt() {
  const c = { ...BLANK };
  const read = (f) => (existsSync(at(f)) ? readFileSync(at(f), "utf8") : "");
  const w = read("wrangler.jsonc"), b = read(join("src", "brand.ts"));
  if (/BUILT by/.test(w + b)) return c;
  const real = (v) => (v && !/REPLACE/.test(v) ? v : "");
  const fromW = (key) => real(w.match(new RegExp(`"${key}":\\s*"([^"]*)"`))?.[1]);
  const fromB = (key) => real(b.match(new RegExp(`export const ${key} = "([^"]*)"`))?.[1]);
  c.worker_name = fromW("name") || c.worker_name;
  c.cloudflare_account_id = fromW("account_id");
  c.database_id = fromW("database_id");
  c.instagram_app_id = fromW("META_IG_APP_ID");
  c.link = fromW("SKOOL_LINK");
  c.url = fromB("ORIGIN");
  c.instagram_handle = fromB("IG_HANDLE");
  c.business_name = fromB("BUSINESS");
  c.website = fromB("SITE");
  c.contact_email = fromB("CONTACT_EMAIL");
  c.community_name = fromB("COMMUNITY");
  c.skool_slugs = [...(b.match(/export const SKOOL_GROUPS[^=]*= \[([^\]]*)\]/)?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((m) => m[1]).filter(real);
  if (c.instagram_handle || c.database_id) saveConfig(c);
  return c;
}
function readConfig() {
  if (!existsSync(CONFIG)) return adopt();
  try {
    return { ...BLANK, ...JSON.parse(readFileSync(CONFIG, "utf8")) };
  } catch (e) {
    throw fail([`fewchat.config.json no es un JSON válido (${e.message}).`, "Corrige el error, o borra el archivo y vuelve a ejecutar `npm run setup` para responder las preguntas de nuevo."]);
  }
}
function saveConfig(c) {
  writeFileSync(CONFIG, `${JSON.stringify(c, null, 2)}\n`);
}

// .env: KEY=value lines. Read without ever printing; written back with every comment and unknown line kept.
function readEnv() {
  const out = {};
  if (!existsSync(ENV_FILE)) return out;
  for (const line of readFileSync(ENV_FILE, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/);
    if (m) out[m[1]] = m[2].trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  return out;
}
function setEnv(key, value) {
  if (!existsSync(ENV_FILE)) copyFileSync(at(".env.example"), ENV_FILE);
  const lines = readFileSync(ENV_FILE, "utf8").split(/\r?\n/);
  const i = lines.findIndex((l) => l.startsWith(`${key}=`));
  if (i >= 0) lines[i] = `${key}=${value}`;
  else lines.push(`${key}=${value}`);
  writeFileSync(ENV_FILE, lines.join("\n").replace(/\n*$/, "\n"));
}
const SECRET_NAMES = ["INBOUND_SECRET", "ADMIN_PASSWORD", "META_VERIFY_TOKEN", "META_APP_SECRET", "ANTHROPIC_API_KEY", "REVIEW_PASSWORD", "SKOOL_AUTH_TOKEN", "ALERT_TOPIC", "MANYCHAT_API_KEY"];
const hex = (bytes) => randomBytes(bytes).toString("hex");
// A password a person can read and type: four groups, no look-alike characters.
function password() {
  const letters = "abcdefghjkmnpqrstuvwxyz23456789";
  const pick = () => Array.from(randomBytes(4), (b) => letters[b % letters.length]).join("");
  return [pick(), pick(), pick(), pick()].join("-");
}

// --------------------------------------------------------------------- the files built from templates/ + your settings

const cleanHandle = (s) => s.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/[/?].*$/, "").toLowerCase();
const cleanSite = (s) => s.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
const skoolSlug = (link) => link.match(/skool\.com\/([a-z0-9-]+)/i)?.[1]?.toLowerCase() ?? null;
const ts = (s) => JSON.stringify(String(s)); // a safe TypeScript / JSON string literal

// Writes wrangler.jsonc and src/brand.ts from their templates. A value you haven't given yet stays a REPLACE marker,
// which is what `npm run deploy` looks for before it lets anything go live.
function build(c) {
  const name = c.worker_name || "creatorlab-dm";
  let w = readFileSync(at("templates", "wrangler.jsonc"), "utf8");
  w = w
    .replace('"name": "fewchat"', `"name": ${ts(name)}${c.cloudflare_account_id ? `,\n  "account_id": ${ts(c.cloudflare_account_id)}` : ""}`)
    .replace('"database_name": "fewchat"', `"database_name": ${ts(name)}`)
    .replaceAll('"queue": "fewchat-send"', `"queue": ${ts(`${name}-send`)}`);
  if (c.database_id) w = w.replace("REPLACE_D1_DATABASE_ID", c.database_id);
  if (c.instagram_app_id) w = w.replace("REPLACE_INSTAGRAM_APP_ID", c.instagram_app_id);
  if (c.login === "unified") w = w.replace('"META_LOGIN_CONFIG_ID": ""', `"META_LOGIN_CONFIG_ID": ${ts(c.login_config_id || "REPLACE_LOGIN_CONFIG_ID")}`);
  if (c.link) w = w.replace("https://REPLACE_YOUR_LINK", c.link);
  writeIfChanged(at("wrangler.jsonc"), `// BUILT by \`npm run setup\` from templates/wrangler.jsonc and fewchat.config.json. Edit those, not this file.\n${w}`);

  let b = readFileSync(at("templates", "brand.ts"), "utf8");
  const handle = c.instagram_handle;
  const set = (marker, value) => {
    if (value) b = b.replace(`"${marker}"`, ts(value));
  };
  set("https://fewchat.REPLACE-SUBDOMAIN.workers.dev", c.url);
  set("REPLACE_IG_HANDLE", handle);
  set("REPLACE_BUSINESS_NAME", c.business_name);
  set("REPLACE_WEBSITE", c.website || (handle ? `instagram.com/${handle}` : ""));
  set("REPLACE_CONTACT_EMAIL", c.contact_email);
  set("REPLACE_COMMUNITY_NAME", c.community_name || c.business_name);
  if (handle) b = b.replace('["REPLACE-SKOOL-SLUG"]', JSON.stringify(c.skool_slugs ?? []));
  writeIfChanged(at("src", "brand.ts"), `// BUILT by \`npm run setup\` from templates/brand.ts and fewchat.config.json. Edit those, not this file.\n${b}`);

  // The optional AI's script: yours to write, so it is only ever copied in once.
  for (const f of ["prompt.ts", "knowledge.ts"]) if (!existsSync(at("src", f))) copyFileSync(at("templates", f), at("src", f));
}
function writeIfChanged(file, text) {
  if (!existsSync(file) || readFileSync(file, "utf8") !== text) writeFileSync(file, text);
}
// What still has to be filled in before a deploy makes sense.
function placeholders() {
  const left = [];
  for (const f of ["wrangler.jsonc", join("src", "brand.ts")]) {
    readFileSync(at(f), "utf8").split("\n").forEach((line, i) => {
      if (/REPLACE[_-]/.test(line)) left.push(`${f}:${i + 1}: ${line.trim().slice(0, 100)}`);
    });
  }
  return left;
}
const aiScriptReady = () => ["prompt.ts", "knowledge.ts"].every((f) => existsSync(at("src", f)) && !/<<FILL/.test(readFileSync(at("src", f), "utf8")));

// ------------------------------------------------------------------------------------------------------ Cloudflare

const WRANGLER = at("node_modules", "wrangler", "bin", "wrangler.js");
// Runs one wrangler command. Quiet by default (the output goes to .wrangler/setup.log); `show` hands it the terminal,
// for the steps where Cloudflare needs to talk to you (logging in, picking a workers.dev address).
function wrangler(wArgs, { show = false, input, timeout = 300_000 } = {}) {
  const r = spawnSync(process.execPath, [WRANGLER, ...wArgs], {
    cwd: ROOT,
    encoding: "utf8",
    input,
    timeout,
    maxBuffer: 64 * 1024 * 1024,
    stdio: show ? "inherit" : ["pipe", "pipe", "pipe"],
    env: { ...process.env, WRANGLER_SEND_METRICS: "false", FORCE_COLOR: "0", NO_COLOR: "1" },
  });
  const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  if (!show) log(`wrangler ${wArgs.join(" ")}\nexit ${r.status}\n${out}`);
  return { ok: r.status === 0, out };
}
// The useful part of a wrangler error: its own message, without the banner and the log-file footer.
function reason(out) {
  const lines = out
    .replace(/\x1b\[[0-9;]*m/g, "")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !/^⛅|^─+$|^🪵|Logs were written|open an issue|update available/.test(l));
  const error = lines.findIndex((l) => /\bERROR\b/.test(l));
  return (error >= 0 ? lines.slice(error) : lines.slice(-6)).slice(0, 6).join("\n      ");
}

function accounts(out) {
  return [...out.matchAll(/│\s*(.+?)\s*│\s*([0-9a-f]{32})\s*│/g)].map((m) => ({ name: m[1], id: m[2] }));
}
async function signIn(c) {
  let who = wrangler(["whoami"]);
  if (!who.ok || /not authenticated|not logged in/i.test(who.out)) {
    say("  Ahora se abre una pestaña del navegador. Entra en Cloudflare (o crea una cuenta gratis) y haz clic en " + bold("Allow") + " (Permitir).");
    info("Cloudflare es donde funciona Creator Lab DM. Entrar no cuesta nada.");
    wrangler(["login"], { show: true });
    who = wrangler(["whoami"]);
    if (!who.ok || /not authenticated|not logged in/i.test(who.out)) {
      throw fail(["No se completó el inicio de sesión en Cloudflare.", "Vuelve a ejecutar `npm run setup` y haz clic en Allow en la pestaña que se abre."]);
    }
  }
  ok("Sesión iniciada en Cloudflare");
  const list = accounts(who.out);
  if (c.cloudflare_account_id || process.env.CLOUDFLARE_ACCOUNT_ID || list.length <= 1) return;
  // More than one Cloudflare account on this login: FewChat has to know which one to live in.
  const wanted = flag("account");
  let pick = list.find((a) => a.id === wanted || a.name === wanted);
  if (!pick && TTY) {
    say("  Tu usuario tiene acceso a más de una cuenta de Cloudflare:");
    list.forEach((a, i) => say(`    ${i + 1}. ${a.name}`));
    const n = await ask("¿En cuál quieres instalarlo? Escribe su número.", { check: (v) => (list[Number(v) - 1] ? null : `Escribe un número del 1 al ${list.length}.`) });
    pick = list[Number(n) - 1];
  }
  if (!pick) {
    throw waitFor(["Tu usuario de Cloudflare tiene varias cuentas. Vuelve a ejecutar el setup indicando cuál usar:", ...list.map((a) => `  npm run setup -- --account=${a.id}    (${a.name})`)]);
  }
  c.cloudflare_account_id = pick.id;
  saveConfig(c);
  build(c);
  ok(`Usando la cuenta de Cloudflare "${pick.name}"`);
}

function workerExists(name) {
  const r = wrangler(["deployments", "list", "--name", name]);
  if (/10007|does not exist/i.test(r.out)) return false;
  return r.ok;
}

function d1List() {
  const r = wrangler(["d1", "list", "--json"]);
  if (!r.ok) throw fail(["No pude leer tus bases de datos de Cloudflare:", `      ${reason(r.out)}`]);
  return JSON.parse(r.out.slice(r.out.indexOf("[")));
}
function ensureDatabase(c) {
  const name = c.worker_name;
  if (LOCAL) {
    c.database_id ||= "00000000-0000-0000-0000-000000000000";
    return;
  }
  const mine = d1List().find((d) => d.name === name);
  if (c.database_id && mine?.uuid === c.database_id) return ok(`La base de datos "${name}" ya existe`);
  if (mine) {
    c.database_id = mine.uuid;
    return ok(`Encontré tu base de datos "${name}" y la conecté`);
  }
  const made = wrangler(["d1", "create", name]);
  const created = made.ok ? d1List().find((d) => d.name === name) : null;
  if (!created) throw fail([`Cloudflare no creó la base de datos "${name}":`, `      ${reason(made.out)}`]);
  c.database_id = created.uuid;
  ok(`Base de datos "${name}" creada`);
}
function ensureQueue(c) {
  if (LOCAL) return;
  const name = `${c.worker_name}-send`;
  const r = wrangler(["queues", "create", name]);
  if (r.ok) return ok(`Cola de envío "${name}" creada`);
  if (/already (exists|taken)|11009/i.test(r.out)) return ok(`La cola de envío "${name}" ya existe`);
  throw fail([
    `Cloudflare no creó la cola de envío "${name}":`,
    `      ${reason(r.out)}`,
    "Si dice que las colas no están en tu plan: abre dash.cloudflare.com → Workers & Pages → Plans, cambia a Workers Paid (5 $ al mes) y vuelve a ejecutar `npm run setup`.",
  ]);
}

// One SQL statement against the database, as rows. Never printed.
function sql(c, query) {
  const r = wrangler(["d1", "execute", c.worker_name, LOCAL ? "--local" : "--remote", "--json", "--command", query]);
  if (!r.ok) return { ok: false, rows: [], out: r.out };
  try {
    const parsed = JSON.parse(r.out.slice(r.out.indexOf("[")));
    return { ok: true, rows: parsed.flatMap((p) => p.results ?? []), out: r.out };
  } catch {
    return { ok: false, rows: [], out: r.out };
  }
}
function runSqlFile(c, file) {
  return wrangler(["d1", "execute", c.worker_name, LOCAL ? "--local" : "--remote", "--file", file, "-y"], { timeout: 600_000 });
}
const migrationFiles = () => readdirSync(at("migrations")).filter((f) => f.endsWith(".sql")).sort();
// Several SQL files as one upload. Cloudflare refuses an empty statement, so they are joined with nothing in between
// (every file ends its last statement itself).
const joined = (...texts) => texts.map((t) => t.trim()).filter(Boolean).join("\n\n") + "\n";
const record = (names) => `CREATE TABLE IF NOT EXISTS ${TRACK} (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL);\n` + names.map((n) => `INSERT OR IGNORE INTO ${TRACK} (name, applied_at) VALUES ('${n}', ${Date.now()});`).join("\n") + "\n";

// Brings the database up to this folder's version: everything on a new one, only what's new on an existing one.
function migrate(c) {
  const seen = sql(c, `SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('leads', '${TRACK}')`);
  if (!seen.ok) throw fail(["No pude leer la base de datos:", `      ${reason(seen.out)}`]);
  const has = new Set(seen.rows.map((r) => r.name));
  const all = migrationFiles();
  const scratch = at(".wrangler", "setup.sql");
  mkdirSync(dirname(scratch), { recursive: true });

  if (!has.has("leads")) {
    // New database: the base tables, every change since, and the list of what's in, as one upload.
    writeFileSync(scratch, joined(readFileSync(at("schema.sql"), "utf8"), ...all.map((f) => readFileSync(at("migrations", f), "utf8")), record(all)));
    const r = runSqlFile(c, scratch);
    if (!r.ok) throw fail(["Falló la creación de las tablas:", `      ${reason(r.out)}`, "Vuelve a ejecutar `npm run setup`. Si sigue fallando, los detalles están en .wrangler/setup.log."]);
    return ok(`Tablas de la base de datos creadas (${all.length + 1} archivos)`);
  }

  let applied;
  if (has.has(TRACK)) {
    applied = new Set(sql(c, `SELECT name FROM ${TRACK}`).rows.map((r) => r.name));
  } else {
    // A database from before this installer kept track. Try each change: one that is already in says so ("duplicate
    // column", "already exists") and is ticked off; anything else is a real error.
    applied = new Set();
    for (const f of all) {
      const r = runSqlFile(c, at("migrations", f));
      if (!r.ok && !/duplicate column name|already exists/i.test(r.out)) throw fail([`Falló el cambio de base de datos ${f}:`, `      ${reason(r.out)}`]);
      applied.add(f);
    }
    writeFileSync(scratch, record(all));
    runSqlFile(c, scratch);
    return ok("La base de datos ya existía: revisé cada cambio y los anoté");
  }
  const fresh = all.filter((f) => !applied.has(f));
  if (!fresh.length) return ok("La base de datos está al día");
  for (const f of fresh) {
    writeFileSync(scratch, joined(readFileSync(at("migrations", f), "utf8"), record([f])));
    const r = runSqlFile(c, scratch);
    if (!r.ok) throw fail([`Falló el cambio de base de datos ${f}:`, `      ${reason(r.out)}`, "No se publicó nada. Los detalles están en .wrangler/setup.log."]);
  }
  ok(`Aplicado${fresh.length === 1 ? "" : "s"} ${fresh.length} cambio${fresh.length === 1 ? "" : "s"} nuevo${fresh.length === 1 ? "" : "s"} en la base de datos`);
}

function pushSecrets(c) {
  const env = readEnv();
  const values = Object.fromEntries(SECRET_NAMES.filter((k) => env[k]).map((k) => [k, env[k]]));
  const r = wrangler(["secret", "bulk", "--name", c.worker_name], { input: JSON.stringify(values) });
  if (!r.ok) throw fail(["No pude guardar tus contraseñas y claves en el Worker:", `      ${reason(r.out)}`]);
  ok(`Guardadas ${Object.keys(values).length} contraseñas y claves en el Worker ${dim("(cifradas; nadie puede volver a leerlas)")}`);
}

async function deploy(c, label) {
  let r = wrangler(["deploy"]);
  if (!r.ok && /workers\.dev subdomain|register a workers\.dev/i.test(r.out)) {
    if (!TTY) {
      throw waitFor([
        "Tu cuenta de Cloudflare aún no tiene una dirección workers.dev (cada cuenta elige una, una sola vez).",
        "Abre dash.cloudflare.com → Workers & Pages. Te pedirá elegir un subdominio: pon cualquier nombre, guarda y vuelve a ejecutar `npm run setup`.",
      ]);
    }
    say("  Cloudflare necesita que elijas tu dirección workers.dev (una vez por cuenta). Responde a su pregunta aquí abajo:");
    wrangler(["deploy"], { show: true });
    r = wrangler(["deploy"]);
  }
  if (!r.ok) {
    const hints = [];
    if (/verify your email|email.*verif/i.test(r.out)) hints.push("Cloudflare quiere que primero verifiques tu email: haz clic en el enlace del correo que te envió y vuelve a ejecutar `npm run setup`.");
    if (/durable objects|paid plan|10097|plan/i.test(r.out)) hints.push("Si menciona tu plan: dash.cloudflare.com → Workers & Pages → Plans → Workers Paid (5 $ al mes) y vuelve a ejecutar `npm run setup`.");
    throw fail([`Falló la publicación de Creator Lab DM (${label}):`, `      ${reason(r.out)}`, ...hints]);
  }
  const url = r.out.match(/https:\/\/[a-z0-9.-]+\.workers\.dev/i)?.[0] ?? null;
  return url;
}

// ------------------------------------------------------------------------------------------------- checks from outside

async function get(url, { timeout = 15_000, headers } = {}) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeout), headers, redirect: "manual" });
    return { status: res.status, text: await res.text() };
  } catch (e) {
    return { status: 0, text: String(e) };
  }
}
// Acts like Meta checking your webhook address: proves the Worker is up and has its verify token.
async function webhookAnswers(c) {
  const token = readEnv().META_VERIFY_TOKEN;
  if (!c.url || !token) return false;
  const q = new URLSearchParams({ "hub.mode": "subscribe", "hub.verify_token": token, "hub.challenge": "fewchat-ok" });
  for (let i = 0; i < 6; i++) {
    const r = await get(`${c.url}/meta?${q}`);
    if (r.status === 200 && r.text === "fewchat-ok") return true;
    await new Promise((res) => setTimeout(res, 5000)); // a brand-new workers.dev address takes a moment to answer
  }
  return false;
}
function settings(c) {
  const r = sql(c, `SELECT key, value FROM settings WHERE key IN ('ig_token', 'ig_token_at', 'ig_account_id', 'webhook_at', 'ig_profile')`);
  return r.ok ? Object.fromEntries(r.rows.map((x) => [x.key, x.value])) : null;
}
// Unified login's token only works on graph.facebook.com, with the account's id in place of "me" (src/meta.ts).
async function instagram(c, s, path) {
  const url = c.login === "unified" ? `https://graph.facebook.com/v26.0${path.replace(/^\/me(?=[/?]|$)/, `/${s.ig_account_id}`)}` : `https://graph.instagram.com/v26.0${path}`;
  try {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${s.ig_token}` }, signal: AbortSignal.timeout(15_000) });
    return await res.json();
  } catch {
    return null;
  }
}
const ago = (ms) => {
  const min = Math.round((Date.now() - ms) / 60_000);
  return min < 2 ? "ahora mismo" : min < 120 ? `hace ${min} minutos` : min < 48 * 60 ? `hace ${Math.round(min / 60)} horas` : `hace ${Math.round(min / 1440)} días`;
};

// ------------------------------------------------------------------------------------- your own page of instructions

const WEBHOOK_FIELDS = ["messages", "messaging_postbacks", "messaging_seen", "messaging_referral", "message_reactions", "message_edit", "comments", "live_comments"];
// Unified login also needs standby: a thread another app owns (Manychat's, say) sends our app its events there.
const UNIFIED_FIELDS = [...WEBHOOK_FIELDS, "standby"];
// Where MY-SETUP.md covers publishing the app, and what to do about a webhook that isn't set: the two usual causes.
const notLive = (c) => (c.login === "unified" ? "paso 8" : "paso 9");
const noHook = (c) => (c.login === "unified" ? "su webhook no está configurado (`npm run setup` lo vuelve a configurar)" : "su webhook no se guardó (paso 5)");
function metaSteps(c) {
  const host = c.url.replace(/^https:\/\//, "");
  const webhook = `   - Callback URL: \`${c.url}/meta\`\n   - Verify token: \`${readEnv().META_VERIFY_TOKEN ?? "(en .env: META_VERIFY_TOKEN)"}\`\n   - Campos (fields): ${WEBHOOK_FIELDS.map((f) => `\`${f}\``).join(", ")}`;
  const basic = `   - App domains: \`${host}\`\n   - Privacy policy URL: \`${c.url}/privacy\`\n   - Terms of service URL: \`${c.url}/terms\`\n   - User data deletion → Data deletion callback URL: \`${c.url}/data-deletion\`\n   - Category: la que encaje (por ejemplo Business and pages)\n   - App icon: cualquier imagen cuadrada (sirve assets/icon.png de esta carpeta)`;
  const tester = `En el menú de la izquierda abre **App roles → Roles**, haz clic en **Add people**, elige **Instagram tester** y añade @${c.instagram_handle}. Después, en la app de Instagram o en instagram.com: **Configuración → Permisos de sitios web → Apps y sitios web → Invitaciones de evaluador → Aceptar**.`;
  const live = `Arriba en la página de la app, cambia **App mode** de Development a **Live**. (Si Meta te pide antes un "data use checkup" o datos del negocio, rellénalos. **No** necesitas App Review para tu propia cuenta.)`;
  if (c.login === "unified") {
    return [
      `1. Abre https://developers.facebook.com/apps y entra con la cuenta de Facebook que gestiona tu Instagram. Si te pide registrarte como desarrollador, acepta (es gratis).`,
      `2. Haz clic en **Create app**. Ponle cualquier nombre (por ejemplo "Creator Lab DM"). En **Use cases**, elige **Content management** a la izquierda y luego **Manage messaging & content on Instagram**. En **Business**, elige tu portfolio empresarial (o crea uno: es gratis). Luego **Next** hasta **Create app**.`,
      `3. Tu cuenta de Instagram tiene que estar en ese portfolio empresarial: así la eliges al iniciar sesión, sin contraseña de Instagram. Si aún no está, añádela en https://business.facebook.com/settings → **Accounts → Instagram accounts → Add**.`,
      `4. En el panel de la app haz clic en **Customize the Manage messaging & content on Instagram use case**. Llegas a **API setup with Unified login** (Meta dice "API setup with Instagram login is not available for newer apps": es normal). En **1. Configure your app**, haz clic en **Create new configuration** y luego en **Create from template**. Copia el **Configuration ID** que aparece: el setup te lo pide al final.`,
      `5. En **Register a new redirect URL**, en esa misma página, pega \`${c.url}/auth/callback\` y haz clic en **Save**.`,
      `6. En el menú de la izquierda abre **Use cases**, luego **Customize** y luego **Permissions and features**. Busca \`business_management\` y haz clic en **Add** (sin él puedes iniciar sesión pero la app no ve tu cuenta), y haz lo mismo con \`pages_show_list\`.`,
      `7. En el menú de la izquierda abre **Facebook Login for Business → Configurations**, haz clic en **Edit** en la configuración y pulsa **Next** hasta el final:\n   - Assets: marca **Pages** y desmarca **Ad accounts**. (Al iniciar sesión compartirás la página de Facebook vinculada a tu Instagram: sin ella Instagram envía tus comentarios pero **no tus DMs**. ¿No tienes página vinculada? Déjala vacía.)\n   - Permissions: marca \`business_management\` y \`pages_show_list\`; deja \`instagram_basic\`, \`instagram_manage_messages\` e \`instagram_manage_comments\`; desmarca los de anuncios y \`instagram_content_publish\`. **Save**.`,
      `8. En el menú de la izquierda abre **App settings → Basic**, rellena esto y pulsa **Save changes**:\n${basic}\n   Arriba en esa página están el **App ID** y el **App secret** (pulsa Show). El setup te pide los dos al final. Luego haz clic en **Publish** en el menú de la izquierda y otra vez en **Publish**. (Sin App Review: basta con tu propia cuenta.)\n\n   El webhook (por donde Instagram envía tus DMs y comentarios) no es un paso: el setup lo configura solo cuando tiene el App ID y el secret.`,
    ];
  }
  return [
    `1. Abre https://developers.facebook.com/apps y entra con la cuenta de Facebook que gestiona tu Instagram. Si te pide registrarte como desarrollador, acepta (es gratis).`,
    `2. Haz clic en **Create app**. Ponle cualquier nombre (por ejemplo "Creator Lab DM"). Cuando pregunte para qué es la app, elige **Other** y luego el tipo **Business**.`,
    `3. En la página de la app, busca **Instagram** en la lista de productos y haz clic en **Set up**. Elige **API setup with Instagram login**.`,
    `4. Esa página muestra un **Instagram app ID** y un **Instagram app secret** (pulsa Show). El setup te pide los dos al final: deja la pestaña abierta.`,
    `5. En **Configure webhooks** pega estos dos valores, pulsa **Verify and save** y activa todos los campos de la lista de abajo:\n${webhook}`,
    `6. En **Set up Instagram business login** (despliega primero esa sección: el botón no hace nada mientras está plegada), haz clic en **Business login settings** y pega:\n   - OAuth redirect URI: \`${c.url}/auth/callback\`\n   - Deauthorize callback URL: \`${c.url}/deauthorize\`\n   - Data deletion request URL: \`${c.url}/data-deletion\``,
    `7. En el menú de la izquierda abre **App settings → Basic**, rellena esto y pulsa **Save changes**:\n${basic}`,
    `8. ${tester}`,
    `9. ${live}`,
  ];
}
function writeSheet(c) {
  const env = readEnv();
  const text = `# Mi instalación de Creator Lab DM

**Guárdate este archivo para ti.** Contiene la contraseña de tu consola. Git lo ignora, así que nunca sale de este ordenador.
Se reescribe cada vez que ejecutas \`npm run setup\`.

## Tu consola

- Dirección: ${c.url}/login
- Entra con el botón **Iniciar sesión con Instagram** (desde un ordenador), o con esta contraseña:
- Contraseña: \`${env.ADMIN_PASSWORD ?? ""}\`

## La app de Meta (unos 15 minutos, una sola vez)

Instagram solo deja que una app envíe DMs por ti si registras esa app en Meta. Es gratis y solo tuya.
Pega los valores exactamente como aparecen aquí. Los nombres de botones están en inglés, tal como los muestra Meta; si
tienes Meta en español, busca el equivalente en la misma posición.

**¿Usas Claude Code con navegador (Claude in Chrome)?** Dile "haz los pasos de Meta por mí": hace todos los clics en
tu navegador. Tú solo inicias sesión cuando Meta te pida la contraseña y pegas el App secret en la terminal.

${metaSteps(c).join("\n\n")}

Cuando termines, vuelve a ejecutar \`npm run setup\`: te pide ${c.login === "unified" ? "el App ID, el App secret y el Configuration ID" : "el Instagram app ID y el secret"} y termina solo.

## Conecta tu cuenta de Instagram (después de la app de Meta)

1. Desde un ordenador, abre ${c.url}/login y haz clic en **Iniciar sesión con Instagram**.
2. ${c.login === "unified" ? `Meta se abre con tu cuenta de Facebook: elige tu portfolio empresarial, **la página de Facebook vinculada a tu Instagram** (la ves en Business settings → Instagram accounts → tu cuenta → Connected assets) y solo @${c.instagram_handle}. Luego **Next**, **Confirm**, **Finish**.` : `Entra como @${c.instagram_handle} y aprueba los tres permisos.`} Con eso tu cuenta queda conectada.
3. Ejecuta \`npm run check\`: te dice si todo funciona.

Si el botón da error, entra con la contraseña y haz clic en **Conectar Instagram** arriba a la izquierda.

## Útil para más adelante

- \`npm run check\`: ¿funciona todo? Qué falla, en palabras sencillas.
- \`npm run update\`: descarga la versión más nueva de Creator Lab DM.
- Tus ajustes: \`fewchat.config.json\`. Tus contraseñas y claves: \`.env\`. Cambia cualquiera y ejecuta \`npm run setup\`.
`;
  writeFileSync(SHEET, text);
}

// ----------------------------------------------------------------------------------------------------------- setup

async function basics(c) {
  const given = { instagram_handle: flag("handle"), business_name: flag("business"), contact_email: flag("email"), website: flag("website"), link: flag("link"), worker_name: flag("name"), instagram_app_id: flag("app-id"), login: flag("login"), login_config_id: flag("config-id") };
  for (const [k, v] of Object.entries(given)) if (v && v !== "true") c[k] = v;
  if (c.login && !/^(unified|instagram)$/.test(c.login)) throw fail(`--login es unified o instagram, no "${c.login}".`);
  c.login ||= c.instagram_app_id ? "instagram" : "unified"; // an install from before Unified login keeps its Instagram login
  const need = ["instagram_handle", "business_name", "contact_email"].filter((k) => !c[k]);
  if (need.length && !TTY) {
    throw waitFor([
      "Necesito tres respuestas antes de empezar. Pásalas así (entre comillas si llevan espacios):",
      '  npm run setup -- --handle=tuusuario --business="Tu nombre o empresa" --email=tu@ejemplo.com',
      "Opcional: --website=ejemplo.com   --link=https://el-enlace-que-envian-tus-dms",
    ]);
  }
  if (need.length) {
    say("  Tres preguntas rápidas. Tus respuestas se guardan en fewchat.config.json y puedes cambiarlas después.");
    say();
  }
  if (!c.instagram_handle) c.instagram_handle = await ask("¿Cuál es tu usuario de Instagram?", { check: (v) => (/^@?[a-z0-9._]{1,30}$/i.test(cleanHandle(v)) ? null : "Eso no parece un usuario de Instagram. Escríbelo sin espacios, como tuusuario.") });
  c.instagram_handle = cleanHandle(c.instagram_handle);
  if (!c.business_name) c.business_name = await ask("¿Tu nombre o el de tu negocio? " + dim("(aparece en tu página de privacidad, que Meta exige)"), { check: (v) => (v ? null : "Escribe un nombre.") });
  if (!c.contact_email) c.contact_email = await ask("¿Un email de contacto? " + dim("(también aparece en esa página de privacidad)"), { check: (v) => (/^\S+@\S+\.\S+$/.test(v) ? null : "Eso no parece un email.") });
  if (!c.website && TTY && need.length) c.website = await ask("¿Tu web? " + dim("(pulsa Enter para saltar)"));
  c.website = cleanSite(c.website || "");
  if (!c.link) {
    const profile = `https://www.instagram.com/${c.instagram_handle}/`;
    c.link = TTY && need.length ? await ask("Un enlace que tus DMs puedan enviar con un toque: tu web, tienda o comunidad. " + dim("(puedes cambiarlo cuando quieras en Ajustes)"), { fallback: profile, check: (v) => (/^https:\/\/\S+\.\S+$/.test(v) ? null : "Pega el enlace completo, empezando por https://") }) : profile;
  }
  if (!c.skool_slugs?.length && skoolSlug(c.link)) c.skool_slugs = [skoolSlug(c.link)];
  if (!/^[a-z0-9][a-z0-9-]{0,50}$/.test(c.worker_name)) throw fail(`"${c.worker_name}" no vale como nombre de Worker: usa minúsculas, números y guiones.`);
  saveConfig(c);
  build(c);
  ok(`Configurado para @${c.instagram_handle} (${c.business_name})`);
}

async function metaApp(c) {
  const env = readEnv();
  const unified = c.login === "unified";
  if (c.instagram_app_id && env.META_APP_SECRET && (!unified || c.login_config_id)) return true;
  const n = metaSteps(c).length;
  say("  Instagram solo deja que una app envíe DMs por ti si registras esa app en Meta. Es gratis y lleva unos 15 minutos.");
  say(`  Cada clic, con tus direcciones ya rellenadas, está en ${bold("MY-SETUP.md")} en esta carpeta. Ábrelo y sigue los ${n} pasos.`);
  say(dim("  ¿Usas Claude Code con navegador (Claude in Chrome)? Pídele que haga estos pasos por ti: tú solo inicias sesión cuando Meta lo pida."));
  say();
  if (!TTY) {
    throw waitFor([
      `Esperando la app de Meta. Cuando termines los ${n} pasos de MY-SETUP.md:`,
      ...(unified
        ? ["  1. Pon el App secret (App settings → Basic) en .env, en la línea META_APP_SECRET=  (nunca en el chat)", "  2. Ejecuta: npm run setup -- --app-id=<el App ID> --config-id=<el Configuration ID>"]
        : ["  1. Pon el Instagram app secret en .env, en la línea META_APP_SECRET=  (nunca en el chat)", "  2. Ejecuta: npm run setup -- --app-id=<el Instagram app ID>"]),
    ]);
  }
  openInBrowser("https://developers.facebook.com/apps");
  const ready = await ask("Escribe " + bold("listo") + ` cuando hayas terminado los ${n} pasos, o ` + bold("luego") + " para parar aquí y volver más tarde.", { check: (v) => (/^(listo|luego|done|later)$/i.test(v) ? null : "Escribe listo o luego.") });
  if (/^(luego|later)$/i.test(ready)) throw waitFor(["Sin problema. Cuando la app de Meta esté lista, vuelve a ejecutar `npm run setup`: sigue desde aquí."]);
  const id = unified ? "App ID" : "Instagram app ID", secretName = unified ? "App secret" : "Instagram app secret";
  if (!c.instagram_app_id) c.instagram_app_id = await ask("Pega el " + bold(id) + " (un número largo).", { check: (v) => (/^\d{8,20}$/.test(v) ? null : `El ${id} son solo cifras. Está en ${unified ? "App settings → Basic" : "Instagram → API setup with Instagram login"}.`) });
  if (unified && !c.login_config_id) c.login_config_id = await ask("Pega el " + bold("Configuration ID") + " del paso 4 (un número largo).", { check: (v) => (/^\d{6,24}$/.test(v) ? null : "El Configuration ID son solo cifras. Está en API setup with Unified login → 1. Configure your app.") });
  if (!env.META_APP_SECRET) {
    const secret = await askHidden("Pega el " + bold(secretName) + " (no se ve mientras lo pegas) y pulsa Enter.");
    if (!/^[0-9a-f]{20,64}$/i.test(secret)) throw fail([`Eso no parece un ${secretName} (letras a-f y números, unos 32 caracteres).`, `Vuelve a ejecutar \`npm run setup\` y pega el que aparece al pulsar **Show** junto al ${id}.`]);
    setEnv("META_APP_SECRET", secret);
  }
  saveConfig(c);
  build(c);
  return true;
}

// Unified login: the webhook is set through Meta's API with the app's own token (App ID|App secret), so nobody pastes a
// callback URL and verify token or flips 8 switches. Meta calls the Worker to check the verify token, so it has to be live.
// Older Instagram-login apps set it on their own page (MY-SETUP.md).
async function graphApp(c, method, path, params = {}) {
  const env = readEnv();
  const body = new URLSearchParams({ ...params, access_token: `${c.instagram_app_id}|${env.META_APP_SECRET}` });
  const url = `https://graph.facebook.com/v26.0${path}`;
  try {
    const res = await fetch(method === "GET" ? `${url}?${body}` : url, { method, ...(method === "GET" ? {} : { body }), signal: AbortSignal.timeout(20_000) });
    return await res.json();
  } catch (e) {
    return { error: { message: e.message } };
  }
}
const webhookSet = (subs) => {
  const ig = (subs?.data ?? []).find((s) => s.object === "instagram");
  const fields = (ig?.fields ?? []).map((f) => f.name);
  return Boolean(ig?.active && fields.includes("messages") && fields.includes("comments"));
};
async function connectWebhook(c) {
  if (c.login !== "unified") return;
  // Meta checks the address the moment it's set, and a brand-new workers.dev address can take a few minutes to answer
  // (webhookAnswers already retries for about half a minute).
  if (!(await webhookAnswers(c))) return warn("Tu dirección todavía no responde, así que no se puede configurar el webhook. Vuelve a ejecutar `npm run setup` en unos minutos: sigue desde aquí.");
  const verifyToken = readEnv().META_VERIFY_TOKEN ?? "";
  const res = await graphApp(c, "POST", `/${c.instagram_app_id}/subscriptions`, { object: "instagram", callback_url: `${c.url}/meta`, verify_token: verifyToken, fields: UNIFIED_FIELDS.join(",") });
  if (!res.success) {
    warn(`Meta no aceptó el webhook (${res.error?.message ?? "sin respuesta"}). Vuelve a ejecutar \`npm run setup\`: es seguro. Si sigue rechazándolo, configúralo a mano una vez:`);
    return info(`API setup with Unified login → 3. Configure webhooks: callback ${c.url}/meta, verify token ${verifyToken}, Verify and save, y activa ${UNIFIED_FIELDS.join(", ")}.`);
  }
  const back = await graphApp(c, "GET", `/${c.instagram_app_id}/subscriptions`);
  if (webhookSet(back)) return ok("Webhook configurado en tu app de Meta (tus DMs y comentarios llegan aquí)");
  warn(`Meta aceptó el webhook pero no lo devuelve (${back.error?.message ?? "faltan campos"}). Ejecuta \`npm run check\` en un minuto.`);
}

async function connectInstagram(c) {
  let s = settings(c);
  if (!s?.ig_token) {
    say(`  Último paso. En este ordenador, abre ${bold(`${c.url}/login`)}`);
    say(`  Haz clic en ${bold("Iniciar sesión con Instagram")}, ${c.login === "unified" ? `elige la página de Facebook vinculada a tu Instagram y @${c.instagram_handle} cuando Meta pregunte, luego Next, Confirm, Finish.` : `entra como @${c.instagram_handle} y aprueba los tres permisos.`}`);
    if (!TTY) throw waitFor(["Esperando a que conectes Instagram (mira arriba). Luego ejecuta `npm run check`."]);
    openInBrowser(`${c.url}/login`);
    await enter("Cuando Instagram esté conectado, vuelve aquí.");
    s = settings(c);
    if (!s?.ig_token) throw waitFor(["Instagram aún no está conectado.", `Abre ${c.url}/login, haz clic en Iniciar sesión con Instagram y luego ejecuta \`npm run check\`. Si Instagram muestra un error, la causa habitual es el ${c.login === "unified" ? "paso 5 o 7" : "paso 6 u 8"} de MY-SETUP.md.`]);
  }
  const me = await instagram(c, s, "/me?fields=username");
  ok(`Instagram conectado${me?.username ? ` como @${me.username}` : ""}`);
  if (s.webhook_at) return ok(`Instagram ya te envía los mensajes (el último ${ago(Number(s.webhook_at))})`);
  if (!TTY) return warn("Todavía no ha llegado ningún mensaje de Instagram. Envía un DM a tu cuenta desde otra cuenta y ejecuta `npm run check`.");
  say("  Ahora la prueba de verdad: desde " + bold("otra") + " cuenta de Instagram (la de un amigo o una secundaria), envía un DM a tu cuenta.");
  await enter("¿Enviado?");
  for (let i = 0; i < 12; i++) {
    if (settings(c)?.webhook_at) return ok("Ha llegado. Abre la Bandeja de entrada en tu consola: ahí está el mensaje.");
    await new Promise((res) => setTimeout(res, 5000));
  }
  warn(`No ha llegado nada en el último minuto. Las causas habituales: la app de Meta no está publicada (${notLive(c)}), o ${noHook(c)}.`);
  info("Corrígelo con MY-SETUP.md, envía otro DM y ejecuta `npm run check`.");
}

async function setup() {
  say();
  say(bold("🧪 Instalación de Creator Lab DM"));
  say(dim("   Lo configura todo en tu propia cuenta de Cloudflare. Puedes pararlo y volver a ejecutarlo: sigue donde lo dejó."));

  step("Preparando esta carpeta");
  const c = readConfig();
  build(c);
  ok("Herramientas instaladas");

  step("Sobre ti");
  await basics(c);

  if (LOCAL) {
    step("Base de datos (modo de prueba local)");
    ensureDatabase(c);
    saveConfig(c);
    build(c);
    migrate(c);
    return;
  }

  step("Tu cuenta de Cloudflare", "Cloudflare hace funcionar la app por ti. Instalarla y probarla es gratis; para usarla de verdad necesitas Workers Paid, 5 $ al mes.");
  await signIn(c);
  if (!c.url && workerExists(c.worker_name) && !flag("replace")) {
    throw fail([
      `Tu cuenta de Cloudflare ya tiene un Worker llamado "${c.worker_name}" y no lo creó esta carpeta.`,
      "Si sigo, lo reemplazaría. Elige una opción:",
      `  • Otro nombre para esta instalación:   npm run setup -- --name=${c.worker_name}-2`,
      "  • Es una instalación antigua tuya y quieres seguir usándola desde esta carpeta:   npm run setup -- --replace",
    ]);
  }

  step("Base de datos y cola de envío", "La base de datos guarda tus conversaciones y automatizaciones. La cola envía los mensajes en orden.");
  ensureDatabase(c);
  saveConfig(c);
  build(c);
  ensureQueue(c);
  migrate(c);

  step("Contraseñas y claves", "Se crean en este ordenador, se guardan en .env y se almacenan cifradas en tu Worker.");
  const env = readEnv();
  let made = 0;
  for (const [k, make] of [["INBOUND_SECRET", () => hex(16)], ["META_VERIFY_TOKEN", () => hex(16)], ["ADMIN_PASSWORD", password]]) {
    if (!env[k]) {
      setEnv(k, make());
      made++;
    }
  }
  ok(made ? `Creadas ${made} y guardadas en .env` : "Ya estaban en .env");

  step("Publicando Creator Lab DM");
  const first = !c.url;
  const url = await deploy(c, "primera publicación");
  if (url && url !== c.url) {
    c.url = url;
    saveConfig(c);
    build(c);
  }
  if (!c.url) {
    if (!TTY) throw fail(["Se publicó, pero no pude leer su dirección en Cloudflare.", 'Búscala en dash.cloudflare.com → Workers & Pages → tu Worker (termina en .workers.dev), ponla en fewchat.config.json como "url" y vuelve a ejecutar `npm run setup`.']);
    c.url = await ask("Ya está publicado, pero no pude leer su dirección. Pégala desde dash.cloudflare.com → Workers & Pages (termina en .workers.dev).", { check: (v) => (/^https:\/\/[a-z0-9.-]+$/i.test(v) ? null : "Pega la dirección completa, empezando por https://") });
    saveConfig(c);
    build(c);
  }
  pushSecrets(c);
  if (first) await deploy(c, "segunda publicación"); // the first one told us the address; this one puts it into FewChat's own links
  ok(`Publicado en ${bold(c.url)}`);
  writeSheet(c);
  if (await webhookAnswers(c)) ok("Responde a la comprobación del webhook de Instagram");
  else warn("Aún no responde a la comprobación del webhook. Una dirección workers.dev nueva puede tardar unos minutos: ejecuta `npm run check` en un rato.");

  step("La app de Meta", "La parte que solo puedes hacer tú: unas pantallas en la web de desarrolladores de Meta.");
  await metaApp(c);
  pushSecrets(c);
  const left = placeholders();
  if (left.length) throw fail(["Todavía falta algo por rellenar:", ...left.map((l) => `  ${l}`)]);
  await deploy(c, "publicación final");
  writeSheet(c);
  ok("App de Meta conectada");
  await connectWebhook(c);

  step("Conecta tu cuenta de Instagram");
  await connectInstagram(c);

  say();
  say(bold(green("🎉 Creator Lab DM está instalado.")));
  say(`   Consola:        ${c.url}/admin/dashboard`);
  say(`   Siguiente:      crea tu primera automatización → README.md, "Tu primera automatización"`);
  say(`   Cuando quieras: npm run check   ${dim("(¿funciona todo?)")}`);
  if (!aiScriptReady()) say(dim("   Las respuestas con IA (beta) siguen apagadas hasta que escribas su guion: mira docs/AI.md. Todo lo demás funciona sin ellas."));
}

// ----------------------------------------------------------------------------------------------------------- check

async function check() {
  say();
  say(bold("🧪 Revisión de Creator Lab DM"));
  const c = readConfig();
  build(c);
  let problems = 0;
  const no = (what, fix) => {
    problems++;
    bad(what);
    info(fix);
  };

  const left = placeholders();
  if (left.length) no("La instalación no ha terminado", "Ejecuta `npm run setup`: sigue donde se quedó.");
  else ok(`Configurado para @${c.instagram_handle}`);

  const who = wrangler(["whoami"]);
  if (!who.ok || /not authenticated|not logged in/i.test(who.out)) {
    no("No has iniciado sesión en Cloudflare en este ordenador", "Ejecuta `npm run setup` y haz clic en Allow en la pestaña del navegador.");
    return done(problems);
  }
  ok("Sesión iniciada en Cloudflare");
  if (!c.url || !c.database_id) {
    no("Todavía no está publicado", "Ejecuta `npm run setup`.");
    return done(problems);
  }

  const page = await get(`${c.url}/privacy`);
  if (page.status === 200) ok(`Publicado en ${c.url}`);
  else no(`${c.url} no responde (${page.status || "sin conexión"})`, "Ejecuta `npm run setup` para volver a publicarlo. Si no tienes internet, esa es la causa.");

  if (await webhookAnswers(c)) ok("Responde a la comprobación del webhook de Instagram");
  else no("Falla la comprobación del webhook", "A tu Worker le faltan sus claves. Ejecuta `npm run setup`: las vuelve a guardar.");

  const env = readEnv();
  const listed = wrangler(["secret", "list", "--name", c.worker_name]);
  const missing = ["INBOUND_SECRET", "ADMIN_PASSWORD", "META_VERIFY_TOKEN", "META_APP_SECRET"].filter((k) => !listed.out.includes(`"${k}"`));
  if (listed.ok && missing.length) no(`Faltan en el Worker: ${missing.join(", ")}`, missing.includes("META_APP_SECRET") && !env.META_APP_SECRET ? "La app de Meta no está terminada. Ejecuta `npm run setup`." : "Ejecuta `npm run setup`: las vuelve a guardar.");
  else if (listed.ok) ok("Contraseñas y claves guardadas");

  const pending = (() => {
    const t = sql(c, `SELECT name FROM ${TRACK}`);
    return t.ok ? migrationFiles().filter((f) => !t.rows.some((r) => r.name === f)) : null;
  })();
  if (pending === null) no("No pude leer la base de datos", "Ejecuta `npm run setup`.");
  else if (pending.length) no(`A la base de datos le falta${pending.length === 1 ? "" : "n"} ${pending.length} cambio${pending.length === 1 ? "" : "s"} de esta carpeta`, "Ejecuta `npm run update`.");
  else ok("La base de datos está al día");

  // The Meta app's webhook needs only the app's own id and secret, so it's checked before Instagram is connected too.
  if (c.login === "unified" && c.instagram_app_id && env.META_APP_SECRET) {
    const hook = await graphApp(c, "GET", `/${c.instagram_app_id}/subscriptions`);
    const mine = (hook?.data ?? []).find((x) => x.object === "instagram")?.callback_url === `${c.url}/meta`;
    if (webhookSet(hook) && mine) ok("El webhook de la app de Meta apunta aquí");
    else if (hook?.error) no(`No pude leer el webhook de la app de Meta (${hook.error.message})`, "Revisa el App ID en fewchat.config.json y el App secret en .env, y vuelve a ejecutar `npm run check`.");
    else no("El webhook de la app de Meta no apunta a esta dirección", "Ejecuta `npm run setup`: lo vuelve a configurar.");
  }

  const s = settings(c);
  if (!s?.ig_token) {
    no("Instagram no está conectado", `Abre ${c.url}/login en un ordenador y haz clic en Iniciar sesión con Instagram.`);
    return done(problems);
  }
  const me = await instagram(c, s, "/me?fields=username");
  if (me?.username) ok(`Instagram conectado como @${me.username}`);
  else no("Instagram rechazó el acceso guardado", `Caducó o se revocó. Abre ${c.url}/auth/start y vuelve a aprobarlo.`);

  const subs = await instagram(c, s, "/me/subscribed_apps");
  const fields = subs?.data?.[0]?.subscribed_fields ?? [];
  if (fields.includes("messages") && fields.includes("comments")) ok("Suscrito a tus DMs y comentarios");
  else if (subs) no("Instagram no está enviando aquí tus DMs y comentarios", `Abre ${c.url}/auth/start y vuelve a aprobar: eso los activa.`);

  if (!s.webhook_at) {
    no("Nunca ha llegado nada de Instagram", `Envía un DM a tu cuenta desde otra cuenta. ¿Sigue sin llegar? La app de Meta no está publicada (${notLive(c)} de MY-SETUP.md), o ${noHook(c)}.`);
  } else if (Date.now() - Number(s.webhook_at) > 24 * 3600_000) {
    warn(`No ha llegado nada de Instagram desde ${ago(Number(s.webhook_at))}`);
    info("Normal en una cuenta tranquila. Si alguien sí te escribió, comprueba que la app de Meta sigue en Live y que su webhook apunta a tu dirección.");
  } else ok(`Última entrega de Instagram: ${ago(Number(s.webhook_at))}`);

  const errors = sql(c, `SELECT kind, COUNT(*) n FROM errors WHERE created_at > ${Date.now() - 24 * 3600_000} GROUP BY kind ORDER BY n DESC LIMIT 5`);
  if (errors.ok && errors.rows.length) {
    warn(`Problemas registrados en las últimas 24 horas: ${errors.rows.map((r) => `${r.kind} (${r.n})`).join(", ")}`);
    info("Unos pocos es normal (comentarios borrados, cuentas que desaparecieron). Muchos de un mismo tipo: mira docs/TROUBLESHOOTING.md.");
  } else if (errors.ok) ok("Ningún problema registrado en las últimas 24 horas");

  if (aiScriptReady() && env.ANTHROPIC_API_KEY) ok("Las respuestas con IA (beta) están listas para activarse en la consola");
  else info("Las respuestas con IA (beta) están apagadas: son opcionales, mira docs/AI.md.");
  done(problems);
}
function done(problems) {
  say();
  say(problems ? bold(red(`${problems} cosa${problems === 1 ? "" : "s"} por arreglar (arriba).`)) : bold(green("Todo está en orden.")));
  process.exitCode = problems ? 1 : 0;
}

// ---------------------------------------------------------------------------------------------------------- update

async function update() {
  say();
  say(bold("🧪 Actualización de Creator Lab DM"));
  const c = readConfig();
  build(c);
  if (!c.url || !c.database_id || placeholders().length) throw fail("Todavía no está instalado en esta carpeta. Ejecuta `npm run setup`.");
  step("Base de datos");
  migrate(c);
  step("Publicando la nueva versión");
  await deploy(c, "actualización");
  ok(`Publicado en ${c.url}`);
  say();
  say(bold(green("Actualizado.")) + dim("  Ejecuta `npm run check` si quieres asegurarte."));
}

// ------------------------------------------------------------------------------------------------------------ main

const major = Number(process.versions.node.split(".")[0]);
if (major < 22) {
  console.error(`Creator Lab DM necesita Node 22 o más nuevo (tienes ${process.versions.node}). Instala la versión actual desde https://nodejs.org y vuelve a ejecutar esto.`);
  process.exit(1);
}

try {
  if (MODE === "prepare") {
    // Runs after every `npm install`: makes sure the built files exist, so tests, typecheck and the preview work on a
    // fresh copy. Never asks anything, never touches the network.
    build(readConfig());
  } else {
    if (!existsSync(WRANGLER)) {
      say("Instalando las herramientas (un minuto, solo la primera vez)…");
      // `npm ci` installs exactly what package-lock.json lists and never rewrites it, so the folder stays clean for updates.
      const r = spawnSync(existsSync(at("package-lock.json")) ? "npm ci --no-audit --no-fund" : "npm install --no-audit --no-fund", { cwd: ROOT, stdio: "inherit", shell: true });
      if (r.status !== 0) throw fail("Falló la instalación de las herramientas (mira arriba). Revisa tu conexión a internet y vuelve a ejecutar `npm run setup`.");
    }
    if (MODE === "setup") await setup();
    else if (MODE === "check") await check();
    else if (MODE === "update") await update();
    else if (MODE === "preflight") {
      build(readConfig());
      const left = placeholders();
      if (left.length) throw fail(["La instalación no ha terminado, así que no se publicó nada. Ejecuta `npm run setup`.", ...left.map((l) => `  ${l}`)]);
    } else throw fail(`Comando desconocido "${MODE}". Usa: npm run setup, npm run check o npm run update.`);
  }
} catch (e) {
  if (!(e instanceof Stop)) throw e;
  say();
  say(e.failed ? red(bold("Detenido: ")) + e.message : yellow(bold("En pausa: ")) + e.message);
  if (e.failed) say(dim("\nNo se pierde nada. Corrige lo de arriba y vuelve a ejecutar `npm run setup`: sigue desde aquí."));
  process.exitCode = e.failed ? 1 : 0;
} finally {
  rl?.close();
}
