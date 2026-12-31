-- migrate:up
-- auditor: administra a propria conta e consulta os logs de todas as contas.
-- So pode ser atribuido por SQL, nunca pela API.
ALTER TABLE users
  ADD COLUMN role varchar(20) NOT NULL DEFAULT 'operator',
  ADD CONSTRAINT users_role_chk CHECK (role IN ('operator', 'admin', 'auditor'));

-- O usuario mais antigo de cada conta comeca como administrador
UPDATE users SET role = 'admin'
WHERE id IN (
  SELECT DISTINCT ON (account_id) id
  FROM users
  ORDER BY account_id, created_at, id
);

-- Mantem o acesso a auditoria de quem ja o tinha, antes fixo no codigo
UPDATE users SET role = 'auditor'
WHERE lower(email) = 'humberto.obarbosa@gmail.com';

-- migrate:down
ALTER TABLE users
  DROP CONSTRAINT users_role_chk,
  DROP COLUMN role;
