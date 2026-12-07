const express = require('express');
const passport = require('passport');
const OAuth2Strategy = require('passport-oauth2');

const DISCORD_API = 'https://discord.com/api/v10';
const SCOPES = ['identify', 'guilds'];

// only same-site paths may be used as a post-login redirect, resolving against a
// fixed origin catches the tricks browsers accept such as '//host' and '/\\host'
function safeRedirectPath(path) {
    if (typeof path !== 'string' || !path.startsWith('/')) return '/';

    const origin = 'http://botomir.invalid';
    const url = new URL(path, origin);
    if (url.origin !== origin) return '/';

    // dot segments can normalise to a protocol relative path ('/.//host' -> '//host')
    return `${url.pathname.replace(/^[/\\]+/, '/')}${url.search}`;
}

async function discordGet(endpoint, accessToken) {
    const res = await fetch(`${DISCORD_API}${endpoint}`, {
        headers: {
            Authorization: `Bearer ${accessToken}`,
        },
    });

    if (!res.ok) throw new Error(`Discord API ${endpoint} responded with ${res.status}`);
    return res.json();
}

// passport-oauth2 against the versioned discord API,
// passport-discord still uses the unversioned one
class DiscordStrategy extends OAuth2Strategy {
    constructor(options, verify) {
        super({
            authorizationURL: 'https://discord.com/oauth2/authorize',
            tokenURL: `${DISCORD_API}/oauth2/token`,
            ...options,
        }, verify);
        this.name = 'discord';
    }

    // eslint-disable-next-line class-methods-use-this
    userProfile(accessToken, done) {
        Promise.all([discordGet('/users/@me', accessToken), discordGet('/users/@me/guilds', accessToken)])
            .then(([user, guilds]) => done(null, {
                ...user,
                guilds,
            }))
            .catch((err) => done(new OAuth2Strategy.InternalOAuthError('Failed to fetch the Discord profile.', err)));
    }

    // eslint-disable-next-line class-methods-use-this
    authorizationParams() {
        return {
            prompt: 'none',
        };
    }
}

// keep the session small, just enough to identify the user and the servers they are in
function toSessionUser(profile) {
    return {
        id: profile.id,
        username: profile.username,
        globalName: profile.global_name,
        avatar: profile.avatar,
        guildIDs: profile.guilds.map((g) => g.id),
    };
}

function configurePassport() {
    passport.serializeUser((user, done) => done(null, user));
    passport.deserializeUser((user, done) => done(null, user));

    passport.use(new DiscordStrategy({
        clientID: process.env.DISCORD_CLIENT_ID,
        clientSecret: process.env.DISCORD_CLIENT_SECRET,
        callbackURL: `${process.env.BASE_URL}/discord/authorize`,
        scope: SCOPES,
        state: true,
    }, (accessToken, refreshToken, profile, done) => done(null, toSessionUser(profile))));

    return passport;
}

const router = express.Router();

router.get('/login', passport.authenticate('discord'));

router.get(
    '/discord/authorize',
    passport.authenticate('discord', {
        failureRedirect: '/',
    }),
    (req, res) => {
        const redirectUri = safeRedirectPath(req.cookies.redirect_uri);
        res.clearCookie('redirect_uri');
        res.redirect(redirectUri);
    },
);

router.get('/logout', (req, res, next) => {
    req.logout((err) => {
        if (err) return next(err);
        return res.redirect('/');
    });
});

module.exports = {
    configurePassport,
    authRouter: router,
    safeRedirectPath,
};
