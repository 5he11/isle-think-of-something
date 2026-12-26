-- A claim is separate from a displayed topic. No writing, dates or observations.
CREATE TABLE probe_reservations (
  profile TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  prompt TEXT NOT NULL, round_id TEXT NOT NULL UNIQUE, PRIMARY KEY(profile, prompt)
);
