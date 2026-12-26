-- v1.1.0: independent writing attempts with no linked game round.
CREATE TABLE paper (
  profile TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  record TEXT NOT NULL CHECK(json_valid(record))
);
