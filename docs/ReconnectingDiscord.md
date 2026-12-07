## Reconnecting Botomir to Discord

This is the operator checklist for getting a self-hosted Botomir back online with Discord after
the 2025–2026 Discord platform permission changes and the auth refactor in Botomir. Work through
it top to bottom. Each step says which environment variable or setting it feeds.

### 1. Bot token and privileged intents

Go to the [Developer Portal](https://discord.com/developers/applications), pick the Botomir
application, then open **Bot**.

1. Click **Reset Token**, copy the new token, and put it in `DISCORD_TOKEN`.
   The old token stops working as soon as you reset it.
2. Under **Privileged Gateway Intents**, turn on both of these:
   - **Server Members Intent**, used for role reactions, nicknames and member lookups.
   - **Message Content Intent**, used for every `!` prefix command, the message audit log, the
     Spotify channel and message links.

   If either one is off, the gateway closes with `4014 Disallowed intent(s)` and the bot never
   comes online.
3. If the bot can be seen by **10,000 or more unique users** across all its servers, you can't
   just flip these toggles. You have to apply for privileged intent access, and approval has to be
   renewed every year. Discord moved to this rule on June 10, 2026; before that the limit was
   100 servers. Under 10k users, the toggles are enough.
4. Optional: turn off **Public Bot** if only you should be able to invite it.

### 2. OAuth2, used by the web dashboard login

Open **OAuth2**.

1. Copy the **Client ID** into `DISCORD_CLIENT_ID`.
2. Click **Reset Secret** and put the new value in `DISCORD_CLIENT_SECRET`.
3. Under **Redirects**, add the callback URL exactly as Botomir builds it. Discord rejects any
   mismatch, including a trailing `/` or `http` instead of `https`:

   ```
   ${BASE_URL}/discord/authorize
   ```

   Examples: `https://botomir.com/discord/authorize` and `http://localhost:8300/discord/authorize`.
   `BASE_URL` must not end with `/`.

The dashboard only asks for the `identify` and `guilds` scopes. Discord hasn't changed either of
them.

### 3. Installation settings

Open **Installation**.

1. **Installation Contexts**: keep **Guild Install** on and turn **User Install** off. Botomir only
   has prefix commands, so a user install does nothing.
2. **Install Link**: choose **None**, or keep the Discord-provided link and set its default
   install settings to scope `bot` with the permissions in step 4. The **Add to Server** button
   on the Botomir website builds its own link, so it ignores these defaults.

### 4. Bot permissions in each server

The permissions Botomir asks for have changed:

| Permission | Why | Change |
|---|---|---|
| View Channels | see channels and get unredacted channel data | **added** |
| Send Messages | replies | |
| Manage Messages | `purge` and cleaning up role-reaction messages | |
| Embed Links | help, docs, reddit and xkcd embeds | |
| Attach Files | images | |
| Read Message History | message links, role-watch edits, purge | |
| Add Reactions | role-reaction messages | |
| Manage Roles | giving and removing roles | |
| Manage Nicknames / Change Nickname | `nickname` command | |
| Manage Server | not used | **removed** |
| Manage Channels | not used | **removed** |

The permissions integer is `469888064`. To update a server that already has the bot:

- **Easiest:** a server admin opens the new **Add to Server** link from the Botomir website and
  authorizes it again for the same server. Discord updates the bot's managed role in place.
- **By hand:** go to *Server Settings → Roles → Botomir*, turn on **View Channels**, and turn off
  **Manage Server** and **Manage Channels**.

Then check these two things in every server:

- **Role order:** the Botomir role must be **above** every role it should give out. Otherwise you
  get `Missing Permissions` on role reactions.
- **Channel overrides:** the bot needs View Channel, Send Messages and Read Message History in the
  audit channel, the role channel and the music channel. From **November 16, 2026**, Discord
  redacts the details of any channel the bot can't view. That means a hidden audit or role channel
  looks unnamed and empty to Botomir, and logging or role reactions stop working there without any
  error message.

### 5. Update the environment and restart

1. Put the new values into `.env` for local runs, or into your deployment secrets:
   `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `BASE_URL`, `SESSION_SECRET`.
   Botomir now **refuses to start** if a required variable is missing, and the error names the
   variable.
2. Clear out old dashboard sessions. The session format changed, and old sessions still contain a
   Discord access token. Either drop the `sessions` collection or tell users to log out and back in:

   ```bash
   mongosh "$DATABASE_URL" --eval 'db.sessions.drop()'
   ```

3. Restart the container or process. Startup now runs in this order: MongoDB, then the Discord login (waiting until the
   client is ready), then the scheduler, then the HTTP server. A failure at any step exits with a clear log line
   instead of half-starting.

### 6. Verify

- [ ] The logs show `Bot is connected to Discord!` and `Server started on port 8300`.
- [ ] `!ping` replies `Pong` in a test server, which proves Message Content is working.
- [ ] Go to `${BASE_URL}/login`. Discord shows the consent screen and sends you back to
  `/settings`, where your servers are listed.
- [ ] *Settings → (server) → Settings* lists the server's text channels. This list was always empty
  before this release.
- [ ] Reacting to a role-reaction message gives you the role.
- [ ] Editing or deleting a message shows up in the audit channel.

### Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `Used disallowed intents` / close code 4014 | privileged intents are off, or not approved at 10k+ users | step 1.2 / 1.3 |
| `An invalid token was provided` | the token was reset or copied wrong | step 1.1 |
| `Invalid OAuth2 redirect_uri` on login | the redirect isn't registered or doesn't match exactly | step 2.3 |
| Login loops back to `/login` | sessions can't be stored, or `SESSION_SECRET` changed | check `DATABASE_URL` and keep `SESSION_SECRET` the same |
| `/settings` lists no servers | an old session from before the upgrade | log out and back in, or step 5.2 |
| `403` on a server's settings or webhooks | you don't have the server's Botomir admin role | give yourself the role set by `set-botomir-admin-role` (default `botomir-admin`) |
| `Missing Permissions` when giving roles | the bot's role is below the target role | step 4, role order |
| Audit log or role channel does nothing | the bot can't view the channel (redaction) | step 4, channel overrides |

### Discord changes behind this guide

| Date | Change | Effect on Botomir |
|---|---|---|
| Aug 2025 → Feb 23, 2026 | `PIN_MESSAGES` split out of Manage Messages | none, Botomir doesn't pin |
| Feb 23, 2026 | `BYPASS_SLOWMODE` split out (users only) | none |
| Jun 10, 2026 | privileged intent review applies at 10k users instead of 100 servers | step 1.3 |
| Aug 12, 2026 (opt-in) → **Nov 16, 2026** (mandatory) | channels the bot can't view are redacted | View Channels added, step 4 |
| Oct 14, 2026 | OAuth redirects include `iss=https://discord.com` | handled, extra query parameters are ignored |
| ongoing | unversioned `/api` (v6) is deprecated | the dashboard login now uses API v10 |

Sources: the [Discord developer changelog](https://docs.discord.com/developers/change-log),
the [privileged intent review](https://docs.discord.com/developers/gateway/getting-started-with-privileged-intent-review)
and [OAuth2](https://docs.discord.com/developers/topics/oauth2) docs.
