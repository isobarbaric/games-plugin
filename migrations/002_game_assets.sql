CREATE TABLE game_uploads (
  id uuid PRIMARY KEY,
  game_id uuid NOT NULL REFERENCES game_listings(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('thumbnail','cartridge')),
  mime text NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes > 0),
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  min_players integer,
  max_players integer,
  CHECK ((role='thumbnail' AND min_players IS NULL AND max_players IS NULL)
      OR (role='cartridge' AND min_players IS NOT NULL AND max_players IS NOT NULL
          AND min_players BETWEEN 1 AND 4 AND max_players BETWEEN min_players AND 4)),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '15 minutes',
  object_key text,
  committed_version integer,
  active boolean NOT NULL DEFAULT false,
  CHECK (NOT active OR (object_key IS NOT NULL AND committed_version IS NOT NULL))
);
CREATE UNIQUE INDEX game_active_asset ON game_uploads(game_id, role) WHERE active;
