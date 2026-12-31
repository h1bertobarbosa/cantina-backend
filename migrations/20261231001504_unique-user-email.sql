-- migrate:up
-- O login busca o usuario so pelo e-mail, entao ele precisa ser unico entre contas.
-- Se houver repetidos, a criacao do indice falha e nada e alterado.
CREATE UNIQUE INDEX users_email_lower_idx ON users (lower(email));

-- migrate:down
DROP INDEX users_email_lower_idx;
