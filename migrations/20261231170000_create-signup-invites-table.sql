-- migrate:up
-- Cada convite libera um cadastro. O codigo do link nao e guardado, so o hash.
CREATE TABLE signup_invites (
  id uuid PRIMARY KEY,
  token_hash char(64) NOT NULL UNIQUE,
  description varchar(120) NOT NULL,
  created_by uuid REFERENCES users ON DELETE SET NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  account_id uuid REFERENCES accounts ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT current_timestamp
);
CREATE INDEX signup_invites_created_at_idx ON signup_invites (created_at);

-- migrate:down
DROP TABLE signup_invites;
