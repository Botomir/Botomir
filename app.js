require('dotenv').config({
    quiet: true,
});
const path = require('path');
const express = require('express');
const exphbs = require('express-handlebars');
const helmet = require('helmet');
const mongoose = require('mongoose');
const session = require('express-session');
const cookieParser = require('cookie-parser');
const { MongoStore } = require('connect-mongo');

const { assertRequiredEnv } = require('./config');
const logger = require('./bot/utils/logger');
const router = require('./routes');
const { configurePassport, authRouter } = require('./routes/auth');

const Bot = require('./bot');
const agenda = require('./scheduler');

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
        store: MongoStore.create({
            mongoUrl: process.env.DATABASE_URL,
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

async function main() {
    assertRequiredEnv();

    await mongoose.connect(process.env.DATABASE_URL);
    logger.info('Connected to MongoDB');

    await agenda.start();
    logger.info('agenda is now ready');

    await Bot.client.login(process.env.DISCORD_TOKEN);

    const port = process.env.PORT || 8300;
    const server = await listen(createApp(), port);
    logger.info(`Server started on port ${port}`);

    let shuttingDown = false;
    const shutdown = async (signal) => {
        if (shuttingDown) return;
        shuttingDown = true;
        logger.info(`${signal} signal received: shutting down`);

        await new Promise((resolve) => { server.close(resolve); });
        logger.info('Http server closed.');

        await agenda.stop();
        await Bot.client.destroy();
        await mongoose.connection.close();
        logger.info('MongoDb connection closed.');
        process.exit(0);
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
