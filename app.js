require('dotenv').config({
    quiet: true,
});
const path = require('path');
const express = require('express');
const exphbs = require('express-handlebars');
const helmet = require('helmet');
const mongoose = require('mongoose');
const { Events } = require('discord.js');
const session = require('express-session');
const cookieParser = require('cookie-parser');
const { MongoStore } = require('connect-mongo');

const { assertRequiredEnv } = require('./config');
const logger = require('./bot/utils/logger');
const router = require('./routes');
const { configurePassport, authRouter } = require('./routes/auth');

const Bot = require('./bot');
const { getAgenda } = require('./scheduler');

function createApp() {
    const passport = configurePassport();
    const app = express();

    // express 5 defaults to the 'simple' query parser, keep the express 4 behaviour
    app.set('query parser', 'extended');

    app.use(helmet({
        crossOriginEmbedderPolicy: true,
        strictTransportSecurity: {
            maxAge: 15552000,
        },
    }));
    app.engine('handlebars', exphbs.engine());
    app.set('view engine', 'handlebars');
    app.set('views', path.join(__dirname, 'views'));
    app.use(express.static(path.join(__dirname, 'static')));
    app.use(cookieParser());
    app.use(session({
        secret: process.env.SESSION_SECRET,
        saveUninitialized: false,
        resave: false,
        cookie: {
            httpOnly: true,
            sameSite: 'lax',
            secure: 'auto',
        },
        // reuse mongoose's client so closing mongoose also closes the session store
        store: MongoStore.create({
            clientPromise: mongoose.connection.asPromise().then((conn) => conn.getClient()),
        }),
    }));

    app.use(express.json({
        // keep the raw bytes around so webhook signatures can be verified
        verify: (req, res, buf) => {
            req.rawBody = buf;
        },
    }));
    app.use(express.urlencoded({
        extended: true,
    }));

    app.use((req, res, next) => {
        if (req.body === undefined) {
            req.body = {
            };
        }
        next();
    });

    app.use(passport.initialize());
    app.use(passport.session());

    app.use(authRouter);
    app.use(router);

    return app;
}

function listen(app, port) {
    return new Promise((resolve, reject) => {
        const server = app.listen(port, (err) => (err ? reject(err) : resolve(server)));
    });
}

// resolves once the gateway session is ready and the guild cache is populated,
// login() alone resolves before that
async function loginAndWaitUntilReady(client, token) {
    const ready = new Promise((resolve) => { client.once(Events.ClientReady, resolve); });
    await client.login(token);
    if (!client.isReady()) await ready;
}

async function closeStep(name, fn) {
    try {
        await fn();
        logger.info(`${name} closed.`);
        return true;
    } catch (err) {
        logger.error(`failed to close ${name}:`, err);
        return false;
    }
}

async function main() {
    assertRequiredEnv();

    await mongoose.connect(process.env.DATABASE_URL);
    logger.info('Connected to MongoDB');

    await loginAndWaitUntilReady(Bot.client, process.env.DISCORD_TOKEN);
    logger.info('Discord client is ready');

    // jobs look up guilds in the client cache, so only start processing
    // (including any overdue jobs) once the bot is ready
    const agenda = getAgenda();
    await agenda.start();
    logger.info('agenda is now ready');

    const port = process.env.PORT || 8300;
    const server = await listen(createApp(), port);
    logger.info(`Server started on port ${port}`);

    let shuttingDown = false;
    const shutdown = async (signal) => {
        if (shuttingDown) return;
        shuttingDown = true;
        logger.info(`${signal} signal received: shutting down`);

        let ok = true;
        try {
            ok = await closeStep('Http server', () => new Promise((resolve, reject) => {
                server.close((err) => (err ? reject(err) : resolve()));
            })) && ok;
            ok = await closeStep('agenda', () => agenda.stop()) && ok;
            ok = await closeStep('Discord client', () => Bot.client.destroy()) && ok;
            ok = await closeStep('MongoDb connection', () => mongoose.connection.close()) && ok;
        } catch (err) {
            ok = false;
            logger.error('shutdown failed:', err);
        } finally {
            process.exit(ok ? 0 : 1);
        }
    };

    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
}

process.on('unhandledRejection', (reason) => logger.error('unhandled promise rejection:', reason));

if (require.main === module) {
    main().catch((err) => {
        logger.error('failed to start Botomir:', err);
        process.exit(1);
    });
}

module.exports = {
    createApp,
};
