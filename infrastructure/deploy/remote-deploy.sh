#!/usr/bin/env bash
#
# Executado na VPS pela esteira (GitHub Actions). Instalado em
# /opt/cantina/bin/deploy (root:root, 700). O CI entra como o usuario `deploy`
# (sem senha e fora do grupo docker):
#   /home/deploy/.ssh/authorized_keys (pertence ao root):
#     restrict,command="sudo -n /opt/cantina/bin/deploy \"$SSH_ORIGINAL_COMMAND\"" ssh-ed25519 AAAA...
#   /etc/sudoers.d/cantina-deploy:
#     deploy ALL=(root) NOPASSWD: /opt/cantina/bin/deploy
#
# Os pacotes no ghcr.io precisam ser publicos; se forem privados, e necessario
# `docker login ghcr.io` (token com read:packages) feito pelo root.
#
# Uso (pelo CI): ssh deploy@vps "v1.2.3"
# Alteracoes neste arquivo NAO sao aplicadas pela esteira: reinstale na VPS.

set -Eeuo pipefail
umask 077

VERSION="${SSH_ORIGINAL_COMMAND:-${1:-}}"
if [[ ! "$VERSION" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "ERRO: versao invalida (esperado vX.Y.Z)." >&2
  exit 1
fi

API_IMAGE="ghcr.io/h1bertobarbosa/cantina-backend:$VERSION"
MIGRATIONS_IMAGE="ghcr.io/h1bertobarbosa/cantina-backend-migrations:$VERSION"
API_SERVICE="cantina-api_cantinabackend"
ENV_FILE="/opt/cantina/config/backend.env"
BACKUP_DIR="/opt/cantina/backups"
JOB_TIMEOUT=300
UPDATE_TIMEOUT=180

exec 9>/run/lock/cantina-deploy.lock
flock -n 9 || { echo "ERRO: outro deploy em andamento." >&2; exit 1; }

echo "==> Baixando imagens $VERSION"
docker pull -q "$MIGRATIONS_IMAGE"
docker pull -q "$API_IMAGE"

digest() {
  docker image inspect "$1" --format '{{index .RepoDigests 0}}'
}
MIGRATIONS_DIGEST="$(digest "$MIGRATIONS_IMAGE")"
API_DIGEST="$(digest "$API_IMAGE")"

echo "==> Backup do banco"
DB_CONTAINER="$(docker ps -q --filter label=com.docker.swarm.service.name=cantina_db)"
[[ -n "$DB_CONTAINER" ]] || { echo "ERRO: container do banco nao encontrado." >&2; exit 1; }
mkdir -p "$BACKUP_DIR"
BACKUP="$BACKUP_DIR/pre-deploy-$(date +%Y%m%d-%H%M%S)-$VERSION.dump"
docker exec -u postgres "$DB_CONTAINER" pg_dump -Fc -d cantina >"$BACKUP.tmp"
mv "$BACKUP.tmp" "$BACKUP"
echo "Backup: $BACKUP"
# mantem os 10 backups de deploy mais recentes
ls -1t "$BACKUP_DIR"/pre-deploy-*.dump | tail -n +11 | xargs -r rm --

echo "==> Migrations"
JOB="cantina-migrations-$(date +%s)"
docker service create \
  --detach \
  --with-registry-auth \
  --name "$JOB" \
  --mode replicated-job \
  --replicas 1 \
  --max-concurrent 1 \
  --restart-condition none \
  --constraint 'node.role==manager' \
  --network cantina_db_network \
  --env-file "$ENV_FILE" \
  --limit-memory 256M \
  "$MIGRATIONS_DIGEST" \
  --wait up

STATE=""
for ((elapsed = 0; elapsed < JOB_TIMEOUT; elapsed += 3)); do
  STATE="$(docker service ps "$JOB" --format '{{.CurrentState}}' | head -n 1)"
  case "$STATE" in
    Complete* | Failed* | Rejected*) break ;;
  esac
  sleep 3
done

docker service logs "$JOB" --tail 100 || true

if [[ "$STATE" != Complete* ]]; then
  echo "ERRO: migrations nao concluidas (estado: $STATE). Job preservado: $JOB" >&2
  exit 1
fi
docker service rm "$JOB"

# O Swarm copia o env_file para o servico so no `docker stack deploy`. Sem
# reaplicar aqui, uma variavel nova ou alterada no arquivo nao chegaria a API.
# Uma variavel apagada do arquivo continua no servico: remova com --env-rm.
ENV_ARGS=()
while IFS= read -r line || [[ -n "$line" ]]; do
  [[ "$line" =~ ^[A-Za-z_][A-Za-z0-9_]*= ]] || continue
  ENV_ARGS+=(--env-add "$line")
done <"$ENV_FILE"
[[ ${#ENV_ARGS[@]} -gt 0 ]] || { echo "ERRO: $ENV_FILE sem variaveis." >&2; exit 1; }

echo "==> Atualizando $API_SERVICE"
docker service update --detach=false --with-registry-auth \
  "${ENV_ARGS[@]}" --image "$API_DIGEST" "$API_SERVICE"

# `service update` pode retornar 0 mesmo quando o Swarm faz rollback, e retorna
# antes do fim do periodo de monitoramento (estado ainda `updating`).
update_state() {
  docker service inspect "$API_SERVICE" \
    --format '{{if .UpdateStatus}}{{.UpdateStatus.State}}{{end}}'
}
UPDATE_STATE="$(update_state)"
for ((elapsed = 0; elapsed < UPDATE_TIMEOUT; elapsed += 3)); do
  [[ "$UPDATE_STATE" == updating || "$UPDATE_STATE" == rollback_started ]] || break
  sleep 3
  UPDATE_STATE="$(update_state)"
done
RUNNING_IMAGE="$(docker service inspect "$API_SERVICE" \
  --format '{{.Spec.TaskTemplate.ContainerSpec.Image}}')"

if [[ "$RUNNING_IMAGE" != *"${API_DIGEST##*@}" ]] ||
  [[ -n "$UPDATE_STATE" && "$UPDATE_STATE" != "completed" ]]; then
  echo "ERRO: deploy nao aplicado (estado: $UPDATE_STATE, imagem: $RUNNING_IMAGE)." >&2
  docker service ps "$API_SERVICE" --no-trunc | head -n 10 >&2
  exit 1
fi

echo "==> Deploy $VERSION concluido."
