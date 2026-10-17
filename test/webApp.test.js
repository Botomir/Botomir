const mongoose = require('mongoose');

process.env.DATABASE_URL = process.env.MONGO_URL;
process.env.SESSION_SECRET = 'test-secret';
process.env.BASE_URL = 'http://localhost:8300';
process.env.DISCORD_CLIENT_ID = 'client-id';
process.env.DISCORD_CLIENT_SECRET = 'client-secret';

const { createApp } = require('../app');
const { safeRedirectPath } = require('../routes/auth');
const { assertRequiredEnv } = require('../config');

describe('web app', () => {
    let server;
    let baseURL;

    beforeAll(async () => {
        await mongoose.connect(process.env.MONGO_URL);
        await new Promise((resolve) => {
            server = createApp().listen(0, resolve);
        });
        baseURL = `http://127.0.0.1:${server.address().port}`;
    });

    afterAll(async () => {
        await new Promise((resolve) => { server.close(resolve); });
        await mongoose.connection.close();
    });

    test('login redirects to the discord authorize page', async () => {
        const res = await fetch(`${baseURL}/login`, {
            redirect: 'manual',
        });

        expect(res.status).toBe(302);

        const location = new URL(res.headers.get('location'));
        expect(location.origin + location.pathname).toBe('https://discord.com/oauth2/authorize');
        expect(location.searchParams.get('client_id')).toBe('client-id');
        expect(location.searchParams.get('scope')).toBe('identify guilds');
        expect(location.searchParams.get('redirect_uri')).toBe('http://localhost:8300/discord/authorize');
        expect(location.searchParams.get('state')).toBeTruthy();
    });

    test('settings require a login', async () => {
        const res = await fetch(`${baseURL}/settings/123/webhooks`, {
            redirect: 'manual',
        });

        expect(res.status).toBe(302);
        expect(res.headers.get('location')).toBe('/login');
        expect(res.headers.get('set-cookie')).toContain('redirect_uri=%2Fsettings%2F123%2Fwebhooks');
    });

    test('unknown pages are a 404', async () => {
        const res = await fetch(`${baseURL}/does-not-exist`);
        expect(res.status).toBe(404);
    });
});

test('safeRedirectPath only allows same-site paths', () => {
    expect(safeRedirectPath('/settings/1')).toBe('/settings/1');
    expect(safeRedirectPath('//evil.example')).toBe('/');
    expect(safeRedirectPath('https://evil.example')).toBe('/');
    expect(safeRedirectPath(undefined)).toBe('/');
});

test('assertRequiredEnv lists every missing variable', () => {
    expect(() => assertRequiredEnv({
        DISCORD_TOKEN: 'x',
    })).toThrow(/DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET, DATABASE_URL, BASE_URL, SESSION_SECRET/);
});
