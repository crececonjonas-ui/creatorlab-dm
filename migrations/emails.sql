-- Creator Lab DM: email capture. A link button can ask for an email before it opens its link (Button.gate in
-- src/graph.ts); /f/<send>/<button> then shows a short form (src/emails.ts) and keeps what people leave here.
CREATE TABLE IF NOT EXISTS emails (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  name TEXT,
  subscriber_id TEXT,                       -- the Instagram lead the DM went to
  trigger_id INTEGER,                       -- the automation that sent the button
  send_id INTEGER,
  button TEXT,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS emails_once ON emails (subscriber_id, trigger_id, email);
CREATE INDEX IF NOT EXISTS emails_by_time ON emails (created_at);
ALTER TABLE flow_sends ADD COLUMN gates TEXT; -- JSON [button id] of the link buttons that ask for an email first
