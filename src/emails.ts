// Creator Lab DM's own features, on top of FewChat:
//
// 1. Email capture. A link button in an automation can "ask for an email first" (Button.gate in src/graph.ts). Its
//    /f/<send>/<button> link then opens a short page of ours (name, email, consent) instead of the link; the answer is
//    kept in the `emails` table, sent on to the owner's email tool by webhook if they set one, and only then does the
//    person land on the real link. Someone who already left an email skips the form. The console lists them at
//    /admin/emails, with a CSV download.
// 2. The reel ranking (/admin/reels): for every post or reel, how many people commented, how many asked with a
//    keyword, got the DM, opened the link and left an email. Which content brings leads, not just views.
//
// Texts are the owner's to change in Settings (email_page_title, email_page_text, email_webhook in D1 `settings`).

import { esc, page, type Role } from "./admin";
import { BUSINESS } from "./brand";
import { avatar, RANGE_LABEL, RANGES, type Range } from "./dashboard";
import * as db from "./db";
import { logError } from "./health";
import { recentMedia, type Media } from "./meta";
import type { Env } from "./setter";
import { FAVICON, icon } from "./theme";

const DEFAULT_TITLE = "¡Ya casi lo tienes! 🎁";
const DEFAULT_TEXT = "Déjame tu email y te llevo directo a tu recurso. Así también te aviso cuando saque algo nuevo.";
const EMAIL_RE = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/i;

export interface EmailSettings {
  title: string;
  text: string;
  webhook: string;
}
export async function emailSettings(d1: D1Database): Promise<EmailSettings> {
  return {
    title: (await db.getSetting(d1, "email_page_title")) || DEFAULT_TITLE,
    text: (await db.getSetting(d1, "email_page_text")) || DEFAULT_TEXT,
    webhook: (await db.getSetting(d1, "email_webhook")) ?? "",
  };
}
export async function saveEmailSettings(d1: D1Database, form: FormData): Promise<void> {
  const title = String(form.get("email_page_title") ?? "").trim().slice(0, 120);
  const text = String(form.get("email_page_text") ?? "").trim().slice(0, 600);
  const hook = String(form.get("email_webhook") ?? "").trim();
  await db.setSetting(d1, "email_page_title", title);
  await db.setSetting(d1, "email_page_text", text);
  await db.setSetting(d1, "email_webhook", /^https:\/\/\S+$/.test(hook) ? hook : "");
}

// ---------- the page people see ----------

function formPage(s: EmailSettings, error: string | null, values: { name: string; email: string }, status = 200): Response {
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(s.title)}</title>${FAVICON}
<meta name="robots" content="noindex">
<style>
:root{--bg:#fafafa;--panel:#fff;--ink:#111;--mut:#6b6b6b;--line:#e2e2e2;--pri:#5764fa}
@media (prefers-color-scheme:dark){:root{--bg:#0b0b0b;--panel:#161616;--ink:#f3f3f3;--mut:#a3a3a3;--line:#2b2b2b}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--ink);font:16px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;padding:20px}
main{width:min(400px,100%);background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:28px 24px}
h1{font-size:22px;line-height:28px;margin:0 0 8px}p{margin:0 0 20px;color:var(--mut)}
label{display:block;font-size:13px;font-weight:600;margin:0 0 6px}
input[type=text],input[type=email]{width:100%;height:46px;border:1px solid var(--line);border-radius:10px;background:transparent;color:var(--ink);padding:0 14px;font:inherit;margin:0 0 14px}
input:focus{outline:2px solid var(--pri);outline-offset:-1px}
.ok{display:flex;gap:10px;align-items:flex-start;font-size:13px;line-height:18px;color:var(--mut);margin:4px 0 18px;font-weight:400}.ok input{margin:2px 0 0;width:18px;height:18px;flex:none}
.ok a{color:inherit}
button{width:100%;height:48px;border:0;border-radius:10px;background:var(--pri);color:#fff;font:600 16px/1 inherit;cursor:pointer}
.err{color:#e5484d;font-size:14px;margin:0 0 14px}
</style></head><body><main>
<h1>${esc(s.title)}</h1><p>${esc(s.text)}</p>
${error ? `<div class="err" role="alert">${esc(error)}</div>` : ""}
<form method="post">
<label for="n">Tu nombre</label><input id="n" type="text" name="name" autocomplete="given-name" maxlength="80" value="${esc(values.name)}">
<label for="e">Tu email</label><input id="e" type="email" name="email" autocomplete="email" inputmode="email" maxlength="200" required value="${esc(values.email)}">
<label class="ok"><input type="checkbox" name="consent" value="yes" required><span>Acepto recibir emails de ${esc(BUSINESS)}. Puedo darme de baja cuando quiera. <a href="/privacy" target="_blank">Privacidad</a></span></label>
<button>Continuar</button>
</form></main></body></html>`;
  return new Response(html, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

// GET of a gated button: the form, unless this person already left an email (then straight to the link).
export async function emailForm(env: Env, subscriberId: string, url: string): Promise<Response> {
  const known = await env.DB.prepare(`SELECT 1 FROM emails WHERE subscriber_id = ?1 LIMIT 1`).bind(subscriberId).first();
  if (known) return Response.redirect(url, 302);
  return formPage(await emailSettings(env.DB), null, { name: "", email: "" });
}

interface Gate {
  id: number; // flow_sends id
  button: string;
  url: string;
  subscriber_id: string;
  trigger_id: number;
}

// POST of the form: keep the email, pass it on, then the link.
export async function emailSubmit(env: Env, req: Request, g: Gate, now: number): Promise<Response> {
  const form = await req.formData().catch(() => null);
  const name = String(form?.get("name") ?? "").trim().slice(0, 80);
  const email = String(form?.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  const s = await emailSettings(env.DB);
  if (!EMAIL_RE.test(email)) return formPage(s, "Ese email no parece válido. Revísalo y vuelve a intentarlo.", { name, email }, 400);
  if (form?.get("consent") !== "yes") return formPage(s, "Marca la casilla para continuar.", { name, email }, 400);
  const added = await env.DB.prepare(
    `INSERT OR IGNORE INTO emails (email, name, subscriber_id, trigger_id, send_id, button, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
  )
    .bind(email, name || null, g.subscriber_id, g.trigger_id, g.id, g.button, now)
    .run();
  if (added.meta.changes && s.webhook) await sendWebhook(env, s.webhook, { email, name, subscriber_id: g.subscriber_id, trigger_id: g.trigger_id }, now);
  return Response.redirect(g.url, 303);
}

// The owner's email tool (Zapier, Make, a Mailchimp/Kit/ActiveCampaign webhook...): one JSON POST per new email.
// A failure never stops the person from getting their link: it's logged and shows under Delivery problems.
async function sendWebhook(env: Env, url: string, e: { email: string; name: string; subscriber_id: string; trigger_id: number }, now: number): Promise<void> {
  const lead = await env.DB.prepare(`SELECT username FROM leads WHERE subscriber_id = ?1`).bind(e.subscriber_id).first<{ username: string | null }>();
  const t = await env.DB.prepare(`SELECT name, keyword FROM triggers WHERE id = ?1`).bind(e.trigger_id).first<{ name: string | null; keyword: string }>();
  const body = {
    email: e.email,
    name: e.name || null,
    instagram: lead?.username ?? null,
    automation: t ? t.name || t.keyword : null,
    created_at: new Date(now).toISOString(),
    source: "creator-lab-dm",
  };
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`webhook ${res.status}`);
  } catch (err) {
    await logError(env.DB, "email webhook", e.email, err, now);
  }
}

// ---------- the console ----------

interface EmailRow {
  email: string;
  name: string | null;
  subscriber_id: string | null;
  username: string | null;
  first_name: string | null;
  automation: string | null;
  created_at: number;
}
const SCOPE = `(?1 = 'admin' OR l.test = 1)`;
async function emailRows(env: Env, who: Role, search: string, limit: number): Promise<EmailRow[]> {
  const like = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
  const { results } = await env.DB.prepare(
    `SELECT e.email, e.name, e.subscriber_id, l.username, l.first_name, COALESCE(NULLIF(t.name, ''), t.keyword) AS automation, e.created_at
     FROM emails e LEFT JOIN leads l ON l.subscriber_id = e.subscriber_id LEFT JOIN triggers t ON t.id = e.trigger_id
     WHERE ${SCOPE} AND (?2 = '%%' OR e.email LIKE ?2 ESCAPE '\\' OR e.name LIKE ?2 ESCAPE '\\' OR l.username LIKE ?2 ESCAPE '\\')
     ORDER BY e.created_at DESC LIMIT ${limit}`,
  )
    .bind(who, like)
    .all<EmailRow>();
  return results;
}

export async function emailsPage(env: Env, who: Role, q: URLSearchParams, now: number): Promise<Response> {
  const search = (q.get("q") ?? "").trim().replace(/^@/, "").slice(0, 80);
  const rows = await emailRows(env, who, search, 500);
  const total = (await env.DB.prepare(`SELECT COUNT(*) n FROM emails e LEFT JOIN leads l ON l.subscriber_id = e.subscriber_id WHERE ${SCOPE}`).bind(who).first<{ n: number }>())?.n ?? 0;
  const week = (await env.DB.prepare(`SELECT COUNT(*) n FROM emails e LEFT JOIN leads l ON l.subscriber_id = e.subscriber_id WHERE ${SCOPE} AND e.created_at >= ?2`).bind(who, now - 7 * 86400_000).first<{ n: number }>())?.n ?? 0;
  const s = await emailSettings(env.DB);
  const list = rows
    .map((r) => {
      const who2 = r.subscriber_id
        ? `<a class="who" href="/admin/inbox/${esc(r.subscriber_id)}">${avatar({ subscriber_id: r.subscriber_id, username: r.username, first_name: r.first_name })}<span>${esc(r.username ? `@${r.username}` : r.first_name || r.subscriber_id)}</span></a>`
        : "–";
      return `<tr><td><b>${esc(r.email)}</b>${r.name ? `<small>${esc(r.name)}</small>` : ""}</td><td>${who2}</td><td class="wide">${esc(r.automation ?? "–")}</td><td class="r"><time data-t="${r.created_at}" data-day></time></td></tr>`;
    })
    .join("");
  const empty = search
    ? `Ningún email coincide con "${esc(search)}". <a href="/admin/emails">Ver todos</a>`
    : `Aún no hay emails. En una automatización, abre un mensaje, pon un botón en <b>Abrir enlace</b> y marca <b>Pedir email antes de abrir el enlace</b>. Quien lo toque te dejará su email antes de recibir el recurso.`;
  return page(
    "Emails",
    `<style>.em-tbl td b{display:block}.em-tbl td small{color:var(--mut)}.em-tbl .who{display:inline-flex;align-items:center;gap:8px;color:inherit;text-decoration:none;font-weight:400}.em-tbl .av{width:24px;height:24px;font-size:11px}
.em-bar .mc-btn{display:inline-flex;align-items:center;height:38px;background:var(--pri);color:#fff;border-radius:6px;padding:0 14px;font-weight:500;font-size:14px;text-decoration:none}
.em-bar{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin:0 0 16px}.em-bar form{flex:1;min-width:220px}.em-bar .srch{margin:0}.em-bar .srch input{background:var(--panel);border:1px solid var(--line);border-radius:8px;font-size:14px;padding:8px 12px 8px 36px}.em-bar .srch svg{left:12px;top:10px}
@media (max-width:700px){.em-tbl .wide{display:none}}</style>
<p class="meta"><span><b>${total.toLocaleString("es-ES")}</b> emails en total</span><span><b>${week.toLocaleString("es-ES")}</b> en los últimos 7 días</span><span>${s.webhook ? "Se envían a tu herramienta de email" : `<a href="/admin/settings">Conecta tu herramienta de email</a>`}</span></p>
<div class="em-bar"><form method="get" action="/admin/emails" role="search"><div class="srch">${icon("search", 16)}<input type="search" name="q" value="${esc(search)}" placeholder="Buscar por email, nombre o @usuario" aria-label="Buscar emails"></div></form>
${total ? `<a class="mc-btn" href="/admin/emails.csv" download>Descargar CSV</a>` : ""}</div>
<div class="card">${list ? `<table class="tbl em-tbl"><thead><tr><th>Email</th><th>Instagram</th><th class="wide">Automatización</th><th class="r">Fecha</th></tr></thead><tbody>${list}</tbody></table>` : `<p class="none">${empty}</p>`}</div>`,
    who,
    env,
  );
}

const csvCell = (v: string | null | undefined) => {
  const s = String(v ?? "");
  // Quotes doubled; a leading = + - @ is neutralised so a spreadsheet never runs it as a formula.
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};
export async function emailsCsv(env: Env, who: Role): Promise<Response> {
  const rows = await emailRows(env, who, "", 100_000);
  const lines = [
    ["email", "nombre", "instagram", "automatizacion", "fecha"].join(","),
    ...rows.map((r) => [r.email, r.name, r.username ?? "", r.automation, new Date(r.created_at).toISOString()].map(csvCell).join(",")),
  ];
  return new Response(`﻿${lines.join("\r\n")}\r\n`, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="emails-creator-lab-dm.csv"` },
  });
}

// The Settings card: the page's words and where new emails go.
export async function emailSettingsCard(env: Env): Promise<string> {
  const s = await emailSettings(env.DB);
  return `<div class="card sec"><div class="ch"><span class="ic">${icon("user")}</span><div><h2>Captura de email</h2><p>La página que ven antes de recibir el recurso, y adónde se envían los emails</p></div></div>
<label>Título de la página</label><input name="email_page_title" maxlength="120" value="${esc(s.title)}">
<label>Texto</label><textarea name="email_page_text" rows="3" maxlength="600">${esc(s.text)}</textarea>
<label>Webhook de tu herramienta de email (opcional)</label><input type="url" name="email_webhook" value="${esc(s.webhook)}" placeholder="https://hooks.zapier.com/...">
<p class="note" style="margin-top:6px">Cada email nuevo se envía aquí como JSON (email, name, instagram, automation, created_at). Funciona con Zapier, Make o el webhook de tu herramienta de email. Siempre puedes descargar el CSV en Emails.</p></div>`;
}

// The thread's side panel: the email this lead left, if any.
export async function emailOf(env: Env, subscriberId: string): Promise<string | null> {
  return (await env.DB.prepare(`SELECT email FROM emails WHERE subscriber_id = ?1 ORDER BY created_at DESC LIMIT 1`).bind(subscriberId).first<{ email: string }>())?.email ?? null;
}

// ---------- the reel ranking ----------

export interface ReelRow {
  media_id: string;
  comments: number; // everyone who commented
  asked: number; // commented a keyword one of your automations answers
  dms: number; // got the DM
  clicks: number; // opened a link from it
  emails: number; // left their email through it
  last_at: number;
}

export async function reelStats(d1: D1Database, who: Role, since: number): Promise<ReelRow[]> {
  const { results } = await d1
    .prepare(
      `SELECT c.media_id,
         COUNT(DISTINCT c.subscriber_id) AS comments,
         COUNT(DISTINCT CASE WHEN c.trigger_id > 0 THEN c.subscriber_id END) AS asked,
         COUNT(DISTINCT CASE WHEN c.trigger_id > 0 AND c.status = 'sent' THEN c.subscriber_id END) AS dms,
         COUNT(DISTINCT CASE WHEN c.trigger_id > 0 AND EXISTS (SELECT 1 FROM flow_sends s WHERE s.trigger_id = c.trigger_id AND s.subscriber_id = c.subscriber_id AND s.clicked_at IS NOT NULL) THEN c.subscriber_id END) AS clicks,
         COUNT(DISTINCT CASE WHEN c.trigger_id > 0 AND EXISTS (SELECT 1 FROM emails e WHERE e.trigger_id = c.trigger_id AND e.subscriber_id = c.subscriber_id) THEN c.subscriber_id END) AS emails,
         MAX(c.created_at) AS last_at
       FROM comments c
       WHERE c.media_id IS NOT NULL AND c.created_at >= ?1 AND (?2 = 'admin' OR c.text LIKE '%settertest%')
       GROUP BY c.media_id
       HAVING asked > 0
       ORDER BY dms DESC, asked DESC, comments DESC LIMIT 50`,
    )
    .bind(since, who)
    .all<ReelRow>();
  return results;
}

const pct = (n: number, of: number) => (of ? `${Math.round((1000 * n) / of) / 10}%` : "–");

export async function reelsPage(env: Env, who: Role, range: Range, now: number): Promise<Response> {
  const since = range === "all" ? 0 : now - RANGES[range];
  const rows = await reelStats(env.DB, who, since);
  const token = await db.getSetting(env.DB, "ig_token");
  const media: Media[] = token && rows.length ? await recentMedia(token, 50).catch(() => []) : [];
  const byId = new Map(media.map((m) => [m.id, m]));
  const name = (id: string) => {
    const m = byId.get(id);
    const cap = (m?.caption ?? "").replace(/\s+/g, " ").trim();
    return { title: cap ? (cap.length > 70 ? `${cap.slice(0, 70)}…` : cap) : m ? "(sin texto)" : `Post ${id}`, kind: m?.media_product_type === "REELS" ? "Reel" : m ? "Post" : "Post o reel", when: m?.timestamp, link: m?.permalink };
  };
  const best = rows[0];
  const top = best
    ? (() => {
        const n = name(best.media_id);
        return `<div class="card rk-best"><div class="lbl">🏆 Tu contenido que más leads trae ${RANGE_LABEL[range].toLowerCase()}</div><h2>${n.link ? `<a href="${esc(n.link)}" target="_blank" rel="noopener">${esc(n.title)}</a>` : esc(n.title)}</h2>
<p><b>${best.dms.toLocaleString("es-ES")}</b> DMs enviados · <b>${best.clicks.toLocaleString("es-ES")}</b> clics · <b>${best.emails.toLocaleString("es-ES")}</b> emails${rows.length > 1 && rows[1].dms ? ` · ${best.dms >= 2 * rows[1].dms ? "más del doble" : `${pct(best.dms - rows[1].dms, rows[1].dms)} más`} que el siguiente` : ""}</p></div>`;
      })()
    : "";
  const body = rows
    .map((r, i) => {
      const n = name(r.media_id);
      return `<tr><td><span class="rk-t"><span class="rk-n">${i + 1}.</span> ${n.link ? `<a href="${esc(n.link)}" target="_blank" rel="noopener">${esc(n.title)}</a>` : esc(n.title)}</span><small>${n.kind}${n.when ? ` · <time data-t="${Date.parse(n.when)}" data-day></time>` : ""}</small></td>
<td class="r wide">${r.comments.toLocaleString("es-ES")}</td><td class="r">${r.asked.toLocaleString("es-ES")}</td><td class="r">${r.dms.toLocaleString("es-ES")}</td><td class="r">${r.clicks.toLocaleString("es-ES")}<small>${pct(r.clicks, r.dms)}</small></td><td class="r">${r.emails.toLocaleString("es-ES")}<small>${pct(r.emails, r.dms)}</small></td></tr>`;
    })
    .join("");
  const ranges = (Object.keys(RANGES) as Range[])
    .map((r) => `<a href="?range=${r}"${r === range ? ' class="on" aria-current="true"' : ""} aria-label="${RANGE_LABEL[r]}"><span class="w">${r === "all" ? "Todo" : r.replace("d", " días")}</span><span class="n">${r === "all" ? "Todo" : r}</span></a>`)
    .join("");
  return page(
    "Reels",
    `<style>.rk-best{border-left:4px solid var(--pri)}.rk-best .lbl{color:var(--mut);font-size:13px;margin:0 0 6px}.rk-best h2{margin:0 0 6px;font-size:18px}.rk-best h2 a{color:inherit}.rk-best p{margin:0;color:var(--mut)}.rk-best b{color:var(--ink)}
.rk td small{display:block;color:var(--mut);font-size:12px}.rk .rk-n{color:var(--mut);font-weight:600}.rk td:first-child{width:100%}.rk td.r,.rk th.r{white-space:nowrap;padding-left:16px}.rk .rk-t a{color:inherit;text-decoration:none}.rk .rk-t a:hover{text-decoration:underline}
@media (max-width:700px){.rk .wide{display:none}}</style>
<p class="meta"><span>Qué contenido te trae leads, no solo visualizaciones: de cada post o reel, quién comentó, quién pidió el recurso, a quién le llegó el DM, quién abrió el enlace y quién te dejó su email.</span></p>
${top}
<div class="card">${
      body
        ? `<table class="tbl rk"><thead><tr><th>Post o reel</th><th class="r wide">Comentarios</th><th class="r">Pidieron</th><th class="r">DMs</th><th class="r">Clics</th><th class="r">Emails</th></tr></thead><tbody>${body}</tbody></table>`
        : `<p class="none">Aún no hay datos en este periodo. Cuando alguien comente una palabra clave de tus automatizaciones en un post o reel, aparecerá aquí.</p>`
    }</div>`,
    who,
    env,
    { actions: `<nav class="seg" aria-label="Periodo">${ranges}</nav>` },
  );
}
