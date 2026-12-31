-- migrate:up
-- Uma linha por login. O refresh token muda a cada renovacao e so o hash e guardado.
CREATE TABLE user_sessions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  token_hash char(64) NOT NULL,
  previous_token_hash char(64),
  rotated_at timestamptz NOT NULL DEFAULT current_timestamp,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT current_timestamp
);
CREATE INDEX user_sessions_user_id_idx ON user_sessions (user_id);

-- migrate:down
DROP TABLE user_sessions;
