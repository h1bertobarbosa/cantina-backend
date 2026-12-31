-- migrate:up
-- Contagem de tentativas, somada entre as replicas da API. UNLOGGED: e temporaria
-- e pode ser perdida em uma queda do banco. A chave e um hash de IP e e-mail.
CREATE UNLOGGED TABLE rate_limits (
  key char(64) PRIMARY KEY,
  hits integer NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX rate_limits_expires_at_idx ON rate_limits (expires_at);

-- migrate:down
DROP TABLE rate_limits;
