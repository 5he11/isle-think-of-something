-- One private family per deployment. Only opaque Access subjects occur in the
-- gate tables. They have no foreign key to a child's learning record.
CREATE TABLE pin_attempts (
  subject TEXT PRIMARY KEY, window_end INTEGER NOT NULL, attempts INTEGER NOT NULL
);
CREATE TABLE adult_sessions (
  token_hash TEXT PRIMARY KEY, subject TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE TABLE profiles (
  id TEXT PRIMARY KEY, singleton INTEGER NOT NULL UNIQUE DEFAULT 1 CHECK(singleton=1),
  settings TEXT NOT NULL CHECK(json_valid(settings)),
  adventure TEXT NOT NULL CHECK(json_extract(adventure,'$.profile_id')=id),
  version TEXT NOT NULL
);
-- A stale profile revision aborts the entire D1 batch via this CHECK.
CREATE TABLE transaction_guard (ok INTEGER PRIMARY KEY CHECK(ok=1));
CREATE TABLE rounds (
  id TEXT PRIMARY KEY, profile TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  record TEXT NOT NULL CHECK (
    json_extract(record,'$.round_id')=id AND json_extract(record,'$.profile_id')=profile
    AND json_extract(record,'$.schema_version')='2.0.0'
  )
);
CREATE INDEX by_date ON rounds(profile,json_extract(record,'$.local_date'));
CREATE INDEX by_mode ON rounds(profile,json_extract(record,'$.genre'),json_extract(record,'$.mode'));
CREATE TABLE prompts (
  profile TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  record TEXT NOT NULL CHECK(json_valid(record))
);
CREATE UNIQUE INDEX by_prompt ON prompts(profile,json_extract(record,'$.prompt_id'),json_extract(record,'$.prompt_version'));
-- Keep minimal exposure even when a parent deletes the round.
CREATE TABLE exposure (
  profile TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  prompt TEXT NOT NULL, PRIMARY KEY(profile,prompt)
);
CREATE TABLE reward_events (
  id TEXT PRIMARY KEY, profile TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  round_id TEXT NOT NULL, kind TEXT NOT NULL,
  record TEXT NOT NULL CHECK (
    json_extract(record,'$.reward_event_id')=id AND json_extract(record,'$.profile_id')=profile AND
    json_extract(record,'$.round_id')=round_id AND json_extract(record,'$.event_type')=kind
  )
);
CREATE INDEX by_round ON reward_events(profile,round_id);
CREATE INDEX by_kind ON reward_events(profile,kind);
CREATE TABLE deleted (
  id TEXT PRIMARY KEY, profile TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE
);
CREATE TABLE checkpoints (
  id TEXT PRIMARY KEY, round_id TEXT NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL
);
CREATE INDEX by_checkpoint ON checkpoints(round_id);
