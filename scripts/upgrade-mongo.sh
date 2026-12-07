#!/usr/bin/env bash
# Upgrade the MongoDB data volume of a docker compose deployment to MongoDB 9.0.
#
# MongoDB only supports upgrading one major version at a time, so the SAME data
# volume is stepped through mongo:6.0 -> 7.0 -> 8.0 -> 9.0. At each step a
# temporary container is started on the volume, the featureCompatibilityVersion
# (FCV) is raised to that version and verified, and the container is stopped.
#
# Before anything is changed a full `mongodump` archive is written to the
# backup directory; the script aborts if the dump fails.
#
# The script is idempotent: it probes the volume to find the current FCV and
# skips the steps that are already done. Probing starts with the newest image:
# a binary that is too new for the data refuses to start (exit code 62) without
# touching it, whereas an older binary on newer data reports WiredTiger errors.
#
# Temporary containers run mongod without --auth, bound to 127.0.0.1 inside
# the container and with no published ports, so no credentials are needed and
# the database is only reachable through `docker exec`.
#
# Usage:
#   scripts/upgrade-mongo.sh --project <compose project> [options]
#   scripts/upgrade-mongo.sh --volume <docker volume name> [options]
#
# Options:
#   -p, --project NAME     compose project name (default: none)
#       --volume-key KEY   volume key in the compose file (default: mongo_data)
#       --volume NAME      docker volume name; overrides --project/--volume-key
#       --backup-dir DIR   where to write the mongodump archive (default: ./mongo-backups)
#       --from VERSION     oldest MongoDB version to probe the volume with (default: 5.0)
#       --dry-run          print the plan without starting any containers
#   -h, --help             show this help
#
# Stop the stack (`docker compose stop`) before running. Afterwards make sure the
# compose file uses `mongo:9.0` and run `docker compose up -d`.
#
# Alternative: instead of stepping the volume, start a fresh mongo:9.0 volume
# and restore the dump into it:
#   docker compose down                      # keep the old volume as a fallback
#   docker volume create <new volume>        # point the compose file at it
#   docker compose up -d mongo
#   docker exec -i mongo mongorestore --archive --gzip --drop < <dump file>
# The dump includes the `admin` database, so existing users are restored.
set -euo pipefail

STEPS=(6.0 7.0 8.0 9.0)
PROBE_VERSIONS=(9.0 8.0 7.0 6.0 5.0)
TARGET=9.0
READY_TIMEOUT=120

project=''
volume_key='mongo_data'
volume=''
backup_dir='./mongo-backups'
from_version='5.0'
dry_run=false
container=''

log() { printf '[upgrade-mongo] %s\n' "$*" >&2; }
die() { log "ERROR: $*"; exit 1; }
usage() { sed -n '2,/^set -euo pipefail/p' "$0" | sed '$d' | sed 's/^# \{0,1\}//'; }

major() { echo "${1%%.*}"; }

while [ $# -gt 0 ]; do
    case "$1" in
        -p|--project) project="${2:?--project needs a value}"; shift 2 ;;
        --volume-key) volume_key="${2:?--volume-key needs a value}"; shift 2 ;;
        --volume) volume="${2:?--volume needs a value}"; shift 2 ;;
        --backup-dir) backup_dir="${2:?--backup-dir needs a value}"; shift 2 ;;
        --from) from_version="${2:?--from needs a value}"; shift 2 ;;
        --dry-run) dry_run=true; shift ;;
        -h|--help) usage; exit 0 ;;
        *) usage; die "unknown argument: $1" ;;
    esac
done

command -v docker >/dev/null 2>&1 || die 'docker is not installed'

# --- resolve the data volume -------------------------------------------------
if [ -z "$volume" ]; then
    [ -n "$project" ] || die 'pass --project or --volume'
    volume="$(docker volume ls -q \
        --filter "label=com.docker.compose.project=$project" \
        --filter "label=com.docker.compose.volume=$volume_key")"
    [ -n "$volume" ] || volume="${project}_${volume_key}"
fi
docker volume inspect "$volume" >/dev/null 2>&1 || die "volume '$volume' does not exist"
log "data volume: $volume"

in_use="$(docker ps -q --filter "volume=$volume")"
[ -z "$in_use" ] || die "volume '$volume' is in use by running container(s) $in_use; stop the stack first (docker compose stop)"

# --- temporary container helpers ----------------------------------------------
cleanup() {
    if [ -n "$container" ]; then
        docker rm -f "$container" >/dev/null 2>&1 || true
    fi
}
trap cleanup EXIT

# mongo:5.0 ships the legacy `mongo` shell; newer images only have `mongosh`
mongo_eval() {
    docker exec "$container" sh -c \
        'if command -v mongosh >/dev/null 2>&1; then exec mongosh --quiet --eval "$1"; else exec mongo --quiet --eval "$1"; fi' \
        sh "$1"
}

# start mongo:<version> on the volume; returns non-zero if mongod does not come up
start_mongo() {
    local version="$1" waited=0
    container="botomir-mongo-upgrade-${version/./-}-$$"
    log "starting temporary mongo:$version container $container"
    docker run -d --name "$container" -v "$volume:/data/db" "mongo:$version" \
        --bind_ip 127.0.0.1 >/dev/null
    until [ "$(mongo_eval 'db.adminCommand({ ping: 1 }).ok' 2>/dev/null | tail -n1)" = '1' ]; do
        if [ "$(docker inspect -f '{{.State.Running}}' "$container")" != 'true' ]; then
            log "mongo:$version exited during startup (exit code $(docker inspect -f '{{.State.ExitCode}}' "$container")):"
            docker logs "$container" 2>&1 | grep -E '"s":"(E|F)"' | tail -n 2 | sed 's/^/    /' >&2 || true
            docker rm -f "$container" >/dev/null 2>&1 || true
            container=''
            return 1
        fi
        [ "$waited" -lt "$READY_TIMEOUT" ] || die "mongo:$version did not become ready within ${READY_TIMEOUT}s"
        sleep 2
        waited=$((waited + 2))
    done
    log "mongo:$version is ready"
}

stop_mongo() {
    [ -n "$container" ] || return 0
    log "stopping $container"
    docker stop -t 60 "$container" >/dev/null
    docker rm "$container" >/dev/null
    container=''
}

get_fcv() {
    mongo_eval 'db.adminCommand({ getParameter: 1, featureCompatibilityVersion: 1 }).featureCompatibilityVersion.version' \
        | tail -n1 | tr -d '[:space:]'
}

# --- plan ---------------------------------------------------------------------
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
dump_file="$backup_dir/${volume}-${timestamp}.archive.gz"

if "$dry_run"; then
    log "DRY-RUN: would probe the volume with mongo:$TARGET down to mongo:$from_version to find the current FCV"
    log "DRY-RUN: would dump all databases to $dump_file (abort on failure)"
    for v in "${STEPS[@]}"; do
        confirm=''
        [ "$(major "$v")" -lt 7 ] || confirm=', confirm: true'
        log "DRY-RUN: docker run -d -v $volume:/data/db mongo:$v --bind_ip 127.0.0.1"
        log "DRY-RUN: db.adminCommand({ setFeatureCompatibilityVersion: '$v'$confirm }) (skipped if FCV >= $v)"
        log "DRY-RUN: verify FCV == $v, then docker stop"
    done
    exit 0
fi

# --- 1. find a binary that can open the data and read the current FCV ----------
current_image=''
for v in "${PROBE_VERSIONS[@]}"; do
    [ "$(major "$v")" -ge "$(major "$from_version")" ] || break
    if start_mongo "$v"; then
        current_image="$v"
        break
    fi
done
[ -n "$current_image" ] || die "no mongo image between $from_version and $TARGET could open the volume"

fcv="$(get_fcv)"
[ -n "$fcv" ] || die 'could not read featureCompatibilityVersion'
log "current featureCompatibilityVersion: $fcv (opened with mongo:$current_image)"

# --- 2. back up before changing anything --------------------------------------
mkdir -p "$backup_dir" || die "cannot create backup directory $backup_dir"
log "dumping all databases to $dump_file"
if ! docker exec "$container" mongodump --archive --gzip --quiet > "$dump_file"; then
    rm -f "$dump_file"
    die 'mongodump failed; nothing was changed'
fi
[ -s "$dump_file" ] || die "mongodump produced an empty archive ($dump_file)"
log "backup written: $dump_file ($(wc -c < "$dump_file" | tr -d ' ') bytes)"

if [ "$(major "$fcv")" -ge "$(major "$TARGET")" ]; then
    stop_mongo
    log "already at featureCompatibilityVersion $fcv; nothing to do"
    exit 0
fi

# --- 3. step through each major version ---------------------------------------
for v in "${STEPS[@]}"; do
    if [ "$(major "$fcv")" -ge "$(major "$v")" ]; then
        log "step $v: already done (FCV $fcv), skipping"
        continue
    fi

    if [ "$current_image" != "$v" ]; then
        stop_mongo
        start_mongo "$v" || die "mongo:$v could not open the volume (FCV $fcv)"
        current_image="$v"
    fi

    confirm=''
    [ "$(major "$v")" -lt 7 ] || confirm=', confirm: true'
    log "step $v: setting featureCompatibilityVersion to $v"
    result="$(mongo_eval "db.adminCommand({ setFeatureCompatibilityVersion: '$v'$confirm }).ok" | tail -n1)"
    [ "$result" = '1' ] || die "setFeatureCompatibilityVersion $v failed (ok=$result)"

    fcv="$(get_fcv)"
    [ "$fcv" = "$v" ] || die "step $v: expected FCV $v but found '$fcv'"
    log "step $v: verified featureCompatibilityVersion $fcv"
done

stop_mongo
log "done: volume '$volume' is at featureCompatibilityVersion $fcv"
log "backup: $dump_file"
log "next: make sure the compose file uses mongo:9.0, then run 'docker compose up -d'"
