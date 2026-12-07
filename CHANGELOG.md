# Changelog
All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [3.0.0] - unreleased
### Breaking / upgrade notes
Follow [docs/Deploying.md](docs/Deploying.md) to upgrade an existing deployment.
- requires Node 26 (`engines.node >=26.14.0`); the Docker image is built on `node:26`
- requires MongoDB 9.0; existing 5.0 data must be stepped through 6.0, 7.0 and 8.0 first (`scripts/upgrade-mongo.sh`)
- the app refuses to start unless `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DATABASE_URL`, `BASE_URL` and `SESSION_SECRET` are set
- the bot invite now asks for permissions `469888064` (adds View Channels, drops Manage Server and Manage Channels); existing servers have to re-authorise, see [docs/ReconnectingDiscord.md](docs/ReconnectingDiscord.md)
- the Server Members and Message Content privileged intents must be enabled
- the dashboard session format changed; drop the `sessions` collection
- the Docker image no longer has an entrypoint script or a `/config` volume; the dictionary is built in at `/usr/share/botomir/words.txt`

### Added
- `scripts/upgrade-mongo.sh` to upgrade a compose deployment's MongoDB volume from 5.0 to 9.0, with a dump first, idempotent steps and `--dry-run`
- `docs/Deploying.md` operator runbook and `docs/ReconnectingDiscord.md` Discord reconnect guide
- `npm run dictionary` to download the `missing-letters` word list for non-Docker runs
- OAuth `state` check on the dashboard login
- GitHub webhook signatures are verified (HMAC over the raw body)

### Changed
- moved to Node 26, Express 5, mongoose 9 / MongoDB driver 7, agenda 6, discord.js 14.28, express-handlebars 10 and the latest versions of the other dependencies (#426)
- dashboard login uses Discord API v10 via `passport-oauth2` instead of `passport-discord`; sessions only store ids
- the invite link is built server side with least-privilege permissions
- startup runs in order (MongoDB, Discord login, scheduler, HTTP server) and exits with a clear error if any step fails; `SIGINT`/`SIGTERM` shut everything down cleanly
- the scheduler starts after Discord is ready, and scheduled jobs fail loudly when their server or channel is gone instead of silently completing
- webhook routes require the server's Botomir admin role and validate the target channel
- the dictionary is downloaded and checksum-verified when the Docker image is built instead of at container startup
- CI runs `lint` and `test` as one reusable workflow that the DockerHub publish job depends on
- docker compose and the test database use MongoDB 9.0

### Fixed
- post-login redirect can no longer be pointed at another host
- server settings showed an empty channel list
- `/logout`, the Spotify token refresh crashing the process, `/statistics` never responding on error, the nickname permission check, and the agenda instance name

### Removed
- leftover Heroku configuration
- the manual Discord re-login on client errors (discord.js reconnects on its own)

## [Latest]
### Added
- added support for the bot to be on multiple discord servers
- added support for bot admin commands to configure the bot settings
- added the ability to automatically parse the role reaction emojis
- added the ability to watch multiple role reaction messages
- added the ability to update a role reaction message
- added the ability to list all the role reaction messages that botomir is currently watching
- added the ability to remove a role reaction message without just updating it
- added a bunch of new commands
- added moderation tools to keep message logs
- added the ability to handle webhooks from github and gitlab
- added the ability to roll dice
- added coin flips
- added scheduling recurring messages using crontab formatted strings
- added scheduling reminder messages to be sent
- added listing the scheduled recurring messages
- added listing the reminder messages
- added removing a scheduled recurring message
- added get version command to check the version of the running code
- can automatically render message links
- can automatically assign roles based on reactions to a message
- can generate Spotify playlists
- added TypeScript compilation to the project
- can keep track of message updates
- can keep track of message deletion
- can send message edits and deletions to a configurable audit channel
- can configure the server timezone
- added a warning to be shown if a command name and a command category share the same name, this would cause issues for the help command
- Added message response to whenever botomir gets mentioned
- Added support for custom webhooks
- Added support for webhooks using GET or POST requests

### Changed
- now uses a database for the bot configuration and not config file
- help command is split into categories
- mental health links are now configurable
- server weather command location can be configured
- DMs no longer cause the app to crash
- docker image now uses TypeScript compiled application and minimum set of files
- delete now mentions the user that deleted the messages
- message link rendering is now also shown for bot users
- message logging happens for bot users as well
- Audit messages now include the user tag
- Changed the `schedule` command group name to `scheduled`
- Renamed the `reddit` command to `image` because it just gets an image from reddit.
- Moved the `list-reminders` command into the `scheduled` group

## [2.0.1] - 2020-12-20
### Changed
- fixed a deployment bug where heroku would try to start the wrong start file.


## [2.0.0] - 2020-12-20
### Added
- some unit tests
- github actions CI/CD pipelines
- added support for generating Spotify playlists
- this changelog
- added style guideline for the project

### Changed
- removed and condensed some duplicate code in different modules

## [1.0.0] - 2020-12-14
### Added
- Inital version  (no notes here)
