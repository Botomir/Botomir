// environment variables the app can not start without
const REQUIRED_ENV = [
    'DISCORD_TOKEN',
    'DISCORD_CLIENT_ID',
    'DISCORD_CLIENT_SECRET',
    'DATABASE_URL',
    'BASE_URL',
    'SESSION_SECRET',
];

function assertRequiredEnv(env = process.env) {
    const missing = REQUIRED_ENV.filter((name) => !env[name]);
    if (missing.length > 0) {
        throw new Error(`Missing required environment variables: ${missing.join(', ')}. See template.env`);
    }
}

module.exports = {
    REQUIRED_ENV,
    assertRequiredEnv,
};
