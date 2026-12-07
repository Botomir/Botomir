## Deploying Botomir 3.0

Operator checklist for moving a docker compose deployment of Botomir to 3.0. Work through it top
to bottom.

3.0 has breaking deploy changes:

- the image runs on Node 26
- MongoDB must be 9.0. The data has to be stepped up one major version at a time from 5.0
- the app refuses to start without `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`,
  `DATABASE_URL`, `BASE_URL` and `SESSION_SECRET`
- the bot invite permissions are now `469888064`, and both privileged intents (Server Members,
  Message Content) are required
- the dashboard session format changed, so old sessions have to be dropped

Deploys work like this: merging to `main` runs CI (`lint`, `test`), then
[`deploy.yaml`](../.github/workflows/deploy.yaml) pushes `marshallasch/botomir:latest` (and `:main`)
to DockerHub. Nothing changes on the server until you pull and restart it.

The commands below assume the compose file is in the current directory, the services are named
`mongo` and `botomir` as in [`docker-compose.yml`](../docker-compose.yml), and the database is
`discordbot`. Change them if your setup is different.

### 1. Prerequisites

- [ ] **Branch protection on `main`** requires the `lint` and `test` status checks, so a red build
  can't be merged and published.
- [ ] **DockerHub credentials** are set in the `deployment` environment as `DOCKERHUB_USERNAME`
  and `DOCKERHUB_TOKEN`. The token must be a DockerHub access token with *Read & Write* scope that
  hasn't expired.
- [ ] The server has Docker with the compose plugin, can pull `mongo:6.0`, `mongo:7.0`,
  `mongo:8.0` and `mongo:9.0`, and has enough free disk space for a full database dump.
- [ ] You have a copy of [`scripts/upgrade-mongo.sh`](../scripts/upgrade-mongo.sh) on the server
  (a checkout of this branch, or copy the file over).
- [ ] You have access to the Discord Developer Portal for the Botomir application.

### 2. Record the current state and back up

1. Record the image that is running now so you can roll back to it exactly:

   ```bash
   docker compose images
   docker image inspect marshallasch/botomir:latest --format '{{index .RepoDigests 0}}'
   cp .env .env.pre-3.0
   ```

2. Stop the stack. The upgrade script won't touch a volume that a running container is using:

   ```bash
   docker compose stop
   ```

3. Optional, but recommended: take a cold copy of the data volume as well. A dump can only be
   restored into a running server, but this copy can be mounted straight back under `mongo:5.0`.
   Docker compose names the volume `<project>_mongo_data`:

   ```bash
   docker run --rm -v <project>_mongo_data:/data:ro -v "$PWD":/backup alpine \
     tar czf /backup/mongo_data-pre-3.0.tar.gz -C /data .
   ```

### 3. Upgrade MongoDB 5.0 → 9.0

Use [`scripts/upgrade-mongo.sh`](../scripts/upgrade-mongo.sh). It writes a `mongodump` archive
first and aborts if that fails. Then it steps the same volume through `mongo:6.0`, `7.0`, `8.0`
and `9.0`, setting and checking the featureCompatibilityVersion at each step. If a run is
interrupted, re-run it: it finds the current version and skips the steps that are already done.
It needs no database credentials, because its temporary containers can only be reached through
`docker exec`.

```bash
scripts/upgrade-mongo.sh --project <project> --backup-dir ./mongo-backups --dry-run
scripts/upgrade-mongo.sh --project <project> --backup-dir ./mongo-backups
```

`--project` is the compose project name, which defaults to the name of the compose file's
directory. You can also pass the volume name directly with `--volume <name>`. Keep the dump
written to `./mongo-backups/` until the deploy has been verified.

Then make sure the `mongo` service in the compose file uses `image: mongo:9.0`.

**Alternative: fresh 9.0 volume plus restore.** Use this if stepping the volume fails, or if you'd
rather keep the old volume untouched. You still need a dump, taken with the old server running
(for example `docker compose exec -T mongo mongodump --archive --gzip > dump.archive.gz` before
step 2.2):

1. Point the `mongo` service at a new volume name and set `image: mongo:9.0`. Keep the old volume
   as a fallback.
2. `docker compose up -d mongo` and wait until it is healthy. The init script creates the
   `bot_account` user on the empty volume.
3. `docker compose exec -T mongo mongorestore --archive --gzip --drop < dump.archive.gz`

### 4. Environment variables

Update `.env` (or wherever the compose file reads its environment from). Use
[`template.env`](../template.env) as the reference.

- Required. The app exits on startup and names the variable if one is missing:
  `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DATABASE_URL`, `BASE_URL`,
  `SESSION_SECRET`.
- `BASE_URL` must not end with `/`.
- Keep `SESSION_SECRET` the same on future deploys. Changing it logs everyone out.
- `DICTIONARY_FILE` no longer needs to be set. The word list is built into the image at
  `/usr/share/botomir/words.txt`, and the `/config` volume isn't used any more, so you can remove
  any mount for it.

### 5. Discord portal and re-authorisation

Follow [ReconnectingDiscord.md](ReconnectingDiscord.md), sections 1–4: reset the token, turn on
both privileged intents, check the OAuth2 redirect, review the installation settings, and
re-authorise every server with the new permissions (`469888064`). Put the new token and secret
into `.env` (step 4).

### 6. Drop old dashboard sessions

The session format changed, and old sessions still hold a Discord access token. Start only
MongoDB and drop the collection:

```bash
docker compose up -d mongo
docker compose exec mongo mongosh discordbot --quiet --eval 'db.sessions.drop()'
```

### 7. Merge and confirm the image push

You can do this step before step 2 to shorten the downtime, because merging doesn't change the
server.

1. Merge the PR into `main` once `lint` and `test` are green.
2. Wait for the **Publish to DockerHub** workflow on `main` to pass:

   ```bash
   gh run list --workflow deploy.yaml --branch main --limit 1
   ```

3. Check that the published image was built from the merge commit:

   ```bash
   docker pull marshallasch/botomir:latest
   docker image inspect marshallasch/botomir:latest \
     --format '{{index .Config.Labels "org.opencontainers.image.revision"}}'
   ```

   Every main build is also tagged `:sha-<short sha>`, a fixed tag to roll back to.

4. Tag the release on the merge commit. The `deployment` environment must allow `v*` tags
   (Settings → Environments → deployment → Deployment branches and tags), or the tag build is rejected.

   ```bash
   git fetch origin
   git tag -a v3.0.0 origin/main -m 'Botomir 3.0.0'
   git push origin v3.0.0
   ```

   The tag build publishes `:3.0.0`, `:3.0` and `:latest`.

### 8. Pull and restart

```bash
docker compose pull
docker compose up -d
```

### 9. Verify

- [ ] `docker compose ps` shows `mongo` healthy and `botomir` running.
- [ ] `docker compose logs botomir` shows, in this order: `Connected to MongoDB`,
  `Bot is connected to Discord!`, `agenda is now ready`, `Server started on port 8300`.
- [ ] MongoDB reports 9.0 and FCV 9.0:
  `docker compose exec mongo mongosh --quiet --eval 'db.version() + " / " + db.adminCommand({ getParameter: 1, featureCompatibilityVersion: 1 }).featureCompatibilityVersion.version'`
- [ ] `curl -fsS "$BASE_URL/"` returns the home page.
- [ ] The existing data is there. For example, scheduled messages and reminders still show up in
  `!list-jobs` / `!list-reminders`.
- [ ] `!missing-letters c.t` replies with words. This shows the built-in dictionary works.
- [ ] The checks in [ReconnectingDiscord.md section 6](ReconnectingDiscord.md#6-verify): `!ping`,
  dashboard login, the channel list, role reactions and the audit log.

### 10. Rollback

- **App only.** Pin the `botomir` service to the digest recorded in step 2
  (`image: marshallasch/botomir@sha256:…`) and run `docker compose up -d`. The data stays on
  Mongo 9, which works with any image built with the 7.x MongoDB driver (from the Node 24 / #426
  dependency move onward). Images older than that use mongoose 6 (driver 4.x), which MongoDB
  doesn't list as compatible with 9.0. To go back that far, roll back the database as well. The
  Discord token was reset in step 5, so keep the new `DISCORD_TOKEN` in `.env` either way.
- **Database.** You can't downgrade the data in place: once the FCV is 9.0, older `mongod`
  binaries won't open the volume. The only way back is the dump from step 3, or the cold copy
  from step 2.3:
  1. `docker compose down`, and set the `mongo` service back to the old image (`mongo:5.0`) with a
     new, empty volume.
  2. `docker compose up -d mongo`, then
     `docker compose exec -T mongo mongorestore --archive --gzip --drop < mongo-backups/<file>.archive.gz`.
     Or extract the cold copy tarball into the new volume before you start it.
  3. Start the old app image (see *App only*).
