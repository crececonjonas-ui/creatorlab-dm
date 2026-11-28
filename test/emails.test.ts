// Creator Lab DM: email capture behind a link button, and the reel ranking (src/emails.ts).
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeD1 } from "./d1shim";

import { reelStats } from "../src/emails";
import { buildMessage } from "../src/flows";
import { sanitize } from "../src/graph";
import worker from "../src/index";
import type { Env } from "../src/setter";

const ctx = { waitUntil: () => {}, passThroughOnException: () => {} } as unknown as ExecutionContext;
const LINK = "https://example.com/guia";

function makeEnv(): Env {
  return {
    DB: makeD1(),
    ANTHROPIC_API_KEY: "test",
    MANYCHAT_API_KEY: "mc",
    INBOUND_SECRET: "s",
    ADMIN_PASSWORD: "pw",
    REVIEW_PASSWORD: "rv",
    AI: {} as Ai,
    SKOOL_LINK: LINK,
    AUTOPILOT: "false",
    REPLY_DELAY_MIN_S: "0",
    REPLY_DELAY_MAX_S: "0",
    TRANSPORT: "meta",
    META_IG_APP_ID: "100000000000001",
    META_APP_SECRET: "appsecret",
    META_VERIFY_TOKEN: "vt",
  };
}
const as = (path: string, pw = "pw") => new Request(`https://x${path}`, { headers: { Authorization: `Basic ${btoa(`me:${pw}`)}` } });
const submit = (path: string, fields: Record<string, string>) => new Request(`https://x${path}`, { method: "POST", body: new URLSearchParams(fields) });

// A sent DM whose "guide" button asks for an email first, and whose "site" button doesn't.
async function sent(env: Env, id = 1, lead = "111", trigger = 5) {
  await env.DB.prepare(`INSERT OR IGNORE INTO leads (subscriber_id, username, created_at) VALUES (?1, ?2, 1)`).bind(lead, `user${lead}`).run();
  await env.DB.prepare(`INSERT OR IGNORE INTO triggers (id, source, keyword, name, dm, enabled, created_at, published_at) VALUES (?1, 'comment', 'GUIA', 'Guía gratis', '', 1, 1, 1)`).bind(trigger).run();
  await env.DB.prepare(`INSERT INTO flow_sends (id, trigger_id, subscriber_id, status, urls, gates, created_at) VALUES (?1, ?2, ?3, 'sent', ?4, ?5, 1)`)
    .bind(id, trigger, lead, JSON.stringify({ guide: LINK, site: "https://example.com" }), JSON.stringify(["guide"]))
    .run();
}

afterEach(() => vi.unstubAllGlobals());

describe("email capture", () => {
  it("a gated button keeps its flag through the editor and lands in the send's gates", () => {
    const g = sanitize({ nodes: [{ id: "m1", kind: "message", data: { bubbles: [{ text: "hey", buttons: [{ id: "g", title: "Guía", url: LINK, gate: true }, { id: "n", title: "Siguiente", gate: true }] }] } }] }, {
      source: "dm",
      keyword: "x",
      media_id: null,
      public_reply: null,
    });
    const buttons = (g.nodes.find((n) => n.id === "m1")!.data as { bubbles: { buttons: unknown[] }[] }).bubbles[0].buttons;
    expect(buttons).toEqual([{ id: "g", title: "Guía", url: LINK, gate: true }, { id: "n", title: "Siguiente" }]); // only link buttons can ask
    expect(buildMessage({ text: "hey", buttons: [{ id: "g", title: "Guía", url: LINK, gate: true }] }, [], 3, LINK).gates).toEqual(["g"]);
  });

  it("shows the form, refuses a bad email or no consent, keeps a good one and goes to the link", async () => {
    const env = makeEnv();
    await sent(env);
    const form = await worker.fetch(new Request("https://x/f/1/guide"), env, ctx);
    expect(form.status).toBe(200);
    const html = await form.text();
    expect(html).toContain("Tu email");
    expect(html).toContain('name="consent"');
    expect((await env.DB.prepare(`SELECT clicked_at FROM flow_sends WHERE id = 1`).first<{ clicked_at: number | null }>())!.clicked_at).not.toBeNull(); // opening counts as a click

    const bad = await worker.fetch(submit("/f/1/guide", { email: "no-es-un-email", consent: "yes" }), env, ctx);
    expect(bad.status).toBe(400);
    expect(await bad.text()).toContain("no parece válido");
    const noConsent = await worker.fetch(submit("/f/1/guide", { email: "ana@example.com" }), env, ctx);
    expect(noConsent.status).toBe(400);

    const ok = await worker.fetch(submit("/f/1/guide", { name: "Ana", email: " Ana@Example.com ", consent: "yes" }), env, ctx);
    expect(ok.status).toBe(303);
    expect(ok.headers.get("Location")).toBe(LINK);
    expect(await env.DB.prepare(`SELECT email, name, subscriber_id, trigger_id FROM emails`).all()).toMatchObject({
      results: [{ email: "ana@example.com", name: "Ana", subscriber_id: "111", trigger_id: 5 }],
    });

    // Asked once: next time they go straight to the link. A button that doesn't ask never shows the form.
    const again = await worker.fetch(new Request("https://x/f/1/guide"), env, ctx);
    expect([again.status, again.headers.get("Location")]).toEqual([302, LINK]);
    const plain = await worker.fetch(new Request("https://x/f/1/site"), env, ctx);
    expect([plain.status, plain.headers.get("Location")]).toEqual([302, "https://example.com/"]);
  });

  it("sends each new email to the owner's webhook once; a failing webhook never blocks the link", async () => {
    const env = makeEnv();
    await sent(env);
    await env.DB.prepare(`INSERT INTO settings (key, value) VALUES ('email_webhook', 'https://hooks.example.com/abc')`).run();
    const calls: { url: string; body: Record<string, unknown> }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)) });
      return new Response("nope", { status: 500 });
    });
    const res = await worker.fetch(submit("/f/1/guide", { email: "ana@example.com", consent: "yes" }), env, ctx);
    expect(res.headers.get("Location")).toBe(LINK);
    await worker.fetch(submit("/f/1/guide", { email: "ana@example.com", consent: "yes" }), env, ctx); // the same again: no second call
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ url: "https://hooks.example.com/abc", body: { email: "ana@example.com", instagram: "user111", automation: "Guía gratis" } });
    expect(await env.DB.prepare(`SELECT kind FROM errors`).first()).toEqual({ kind: "email webhook" });
  });

  it("lists the emails in the console, exports a CSV safe for spreadsheets, and shows the email on the thread", async () => {
    const env = makeEnv();
    await sent(env);
    await worker.fetch(submit("/f/1/guide", { name: "=HYPERLINK(1)", email: "ana@example.com", consent: "yes" }), env, ctx);
    const page = await (await worker.fetch(as("/admin/emails"), env, ctx)).text();
    expect(page).toContain("ana@example.com");
    expect(page).toContain("Guía gratis");
    expect(page).toContain('href="/admin/emails.csv"');
    const csv = await worker.fetch(as("/admin/emails.csv"), env, ctx);
    expect(csv.headers.get("Content-Type")).toContain("text/csv");
    const lines = (await csv.text()).replace(/^﻿/, "").trim().split("\r\n");
    expect(lines[0]).toBe("email,nombre,instagram,automatizacion,fecha");
    expect(lines[1]).toMatch(/^"ana@example.com","'=HYPERLINK\(1\)","user111","Guía gratis","/);
    expect(await (await worker.fetch(as("/admin/emails", "rv"), env, ctx)).text()).not.toContain("ana@example.com"); // reviewer: test threads only
    expect(await (await worker.fetch(as("/admin/inbox/111"), env, ctx)).text()).toContain('href="mailto:ana@example.com"');
  });

  it("the page's words and the webhook are set from Settings", async () => {
    const env = makeEnv();
    const save = new Request("https://x/admin/settings", {
      method: "POST",
      headers: { Authorization: `Basic ${btoa("me:pw")}` },
      body: new URLSearchParams({ section: "general", skool_link: LINK, email_page_title: "¡Tu guía!", email_page_text: "Déjame tu email", email_webhook: "http://inseguro.com" }),
    });
    expect((await worker.fetch(save, env, ctx)).status).toBe(303);
    expect(await (await worker.fetch(as("/admin/settings"), env, ctx)).text()).toContain('value="¡Tu guía!"');
    expect(await env.DB.prepare(`SELECT value FROM settings WHERE key = 'email_webhook'`).first()).toEqual({ value: "" }); // https only
    await sent(env);
    expect(await (await worker.fetch(new Request("https://x/f/1/guide"), env, ctx)).text()).toContain("¡Tu guía!");
  });
});

describe("reel ranking", () => {
  it("per post: who commented, who asked, got the DM, clicked and left an email", async () => {
    const env = makeEnv();
    const c = (id: string, lead: string, media: string, trigger: number | null, status: string) =>
      env.DB.prepare(`INSERT INTO comments (comment_id, subscriber_id, media_id, text, trigger_id, status, created_at) VALUES (?1, ?2, ?3, 'x', ?4, ?5, 100)`).bind(id, lead, media, trigger, status).run();
    await sent(env, 1, "111", 5);
    await sent(env, 2, "222", 5);
    await c("a", "111", "reelA", 5, "sent");
    await c("b", "222", "reelA", 5, "sent");
    await c("b2", "222", "reelA", 5, "repeat"); // the same person again counts once
    await c("c", "333", "reelA", null, "ignored"); // commented, no keyword
    await c("d", "444", "reelB", 5, "failed");
    await c("e", "555", "reelC", null, "ignored"); // no keyword at all: not ranked
    await env.DB.prepare(`UPDATE flow_sends SET clicked_at = 1 WHERE id IN (1, 2)`).run();
    await env.DB.prepare(`INSERT INTO emails (email, subscriber_id, trigger_id, created_at) VALUES ('a@x.com', '111', 5, 1)`).run();
    const rows = await reelStats(env.DB, "admin", 0);
    expect(rows.map((r) => [r.media_id, r.comments, r.asked, r.dms, r.clicks, r.emails])).toEqual([
      ["reelA", 3, 2, 2, 2, 1],
      ["reelB", 1, 1, 0, 0, 0],
    ]);
    const html = await (await worker.fetch(as("/admin/reels?range=all"), env, ctx)).text();
    expect(html).toContain("Tu contenido que más leads trae");
    expect(html).toContain("Post reelA");
  });
});
