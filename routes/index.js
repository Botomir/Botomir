const express = require('express');

const HomeController = require('./controllers/homeController');
const DocsController = require('./controllers/docsController');
const StatisticsController = require('./controllers/statisticsController');
const SpotifyController = require('./controllers/spotifyController');
const AboutController = require('./controllers/aboutController');
const {
    settingsMiddleware,
    requireBotAdmin,
    SettingsController,
    ConfigController,
    ServerSettingsController,
} = require('./controllers/settingsController');
const { WebhookController, WebhookNewController, HookHandlerController } = require('./controllers/webhookController');
const {
    catchNotFound,
    logErrors,
    notImplemented,
    errorHandler,
} = require('./errorHandler');

const logger = require('../bot/utils/logger');

const router = express.Router();

function checkAuth(req, res, next) {
    if (req.isAuthenticated()) return next();

    res.cookie('redirect_uri', req.originalUrl, {
        httpOnly: true,
        sameSite: 'lax',
    });
    return res.redirect('/login');
}

// do logging
router.use((req, res, next) => {
    logger.http(`${req.method} ${req.originalUrl} ${req.ip}`);
    next();
});

router.get('/', HomeController.get);
router.get('/documentation', DocsController.get);
router.get('/statistics', StatisticsController.get);
router.get('/authorize', SpotifyController.get);
router.get('/about', AboutController.get);

router.post('/hooks/github/:hookID', HookHandlerController.github);
router.post('/hooks/gitlab/:hookID', HookHandlerController.gitlab);
router.post('/hooks/custom/:hookID', HookHandlerController.custom);
router.get('/hooks/custom/:hookID', HookHandlerController.custom);

router.get('/settings', checkAuth, SettingsController.get);
router.get('/settings/:serverID', checkAuth, settingsMiddleware, ServerSettingsController.get);

const serverAdmin = [checkAuth, settingsMiddleware, requireBotAdmin];
router.get('/settings/:serverID/configure', serverAdmin, ConfigController.get);
router.post('/settings/:serverID/configure', serverAdmin, notImplemented);
router.get('/settings/:serverID/webhooks', serverAdmin, WebhookController.get);
router.get('/settings/:serverID/webhooks/new', serverAdmin, WebhookNewController.get);
router.post('/settings/:serverID/webhooks/new', serverAdmin, WebhookNewController.post);

router.get('/info', (req, res, next) => {
    next({
        status: 403, message: 'not authorized',
    });
});

// error handlers, these MUST be last in the chain
router.use(catchNotFound);
router.use(logErrors);
router.use(errorHandler);

module.exports = router;
