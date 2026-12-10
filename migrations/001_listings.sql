CREATE TABLE game_listings (
  id uuid PRIMARY KEY,
  owner_id text NOT NULL CHECK (length(btrim(owner_id)) > 0),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  description text CHECK (description IS NULL OR length(btrim(description)) BETWEEN 1 AND 20000),
  thumbnail_url text,
  tags text[] NOT NULL DEFAULT '{}',
  play_mode text NOT NULL CHECK (play_mode IN ('solo', 'multiplayer')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'unpublished')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  updated_at timestamptz(3) NOT NULL DEFAULT now(),
  CHECK (status <> 'published' OR description IS NOT NULL)
);
CREATE INDEX game_listings_catalog_idx ON game_listings (created_at DESC, id DESC) WHERE status = 'published';
CREATE INDEX game_listings_owner_idx ON game_listings (owner_id, created_at DESC, id DESC);
CREATE TABLE listing_create_requests (
  owner_id text NOT NULL,
  request_key uuid NOT NULL,
  input_hash text NOT NULL,
  listing_id uuid NOT NULL REFERENCES game_listings(id),
  PRIMARY KEY (owner_id, request_key)
);
