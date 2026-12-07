const Handlebars = require('handlebars');
const { createHmac, timingSafeEqual } = require('crypto');

const Bot = require('../../bot');
const { Webhook } = require('../../models/webhook');

const logger = require('../../bot/utils/logger');
const { sendMessage, textChannels } = require('../../bot/utils/util');

// this will handle the actual hook processing
function handleHook(event, payload, hook) {
    const channel = Bot.client.guilds.cache.get(hook.guildID)?.channels.cache.get(hook.channelID);
    if (!channel) {
        logger.warn(`webhook ${hook.hookID} points to a channel that no longer exists`);
        return Promise.resolve();
    }

    const template = Handlebars.compile(hook.message);

    payload.event = event;
    const message = template(payload);

    return sendMessage(channel, message);
}

const WebhookController = {
    get(req, res) {
        return Webhook.getServerHooks(req.guild.id)
            .then((hooks) => Promise.all(hooks.map((h) => req.guild.members.fetch(h.createdBy)
                .then((member) => member.user.username)
                // the creator may have left the server
                .catch(() => h.createdBy)
                .then((createdBy) => ({
                    id: h.hookID,
                    provider: h.provider,
                    method: h.method,
                    channelName: req.guild.channels.cache.get(h.channelID)?.name ?? 'deleted-channel',
                    channelID: h.channelID,
                    createdBy,
                })))))
            .then((hooks) => {
                res.render('webhookSettings', {
                    hook: hooks,
                    serverID: req.guild.id,
                });
            });
    },
};

const WebhookNewController = {
    get(req, res) {
        const channels = textChannels(req.guild);

        res.render('webhookForm', {
            channels,
            serverID: req.guild.id,
        });
    },

    post(req, res) {
        const { channelID, provider, messageText, method } = req.body;

        const channels = textChannels(req.guild);

        // make sure everything is set and the channel belongs to this server
        if (!channelID || !provider || !messageText || !channels.some((c) => c.id === channelID)) {
            return res.render('webhookForm', {
                errorMessage: 'Error, all of the fields are required',
                channels,
                channelID,
                provider,
                messageText,
                method,
                serverID: req.guild.id,
            });
        }

        // check to see if the template can actually be compiled so it does not crash later
        try {
            const template = Handlebars.compile(messageText);
            template();
        } catch (e) {
            return res.render('webhookForm', {
                errorMessage: 'Error, message template is not valid',
                channels,
                channelID,
                provider,
                messageText,
                method,
                serverID: req.guild.id,
            });
        }

        return new Webhook()
            .setGuild(req.guild.id)
            .setChannel(channelID)
            .setMessage(messageText)
            .setMethod(method)
            .setCreatedBy(req.user.id)
            .setProvider(provider)
            .save()
            .then((hook) => res.render('webhookConfirm', {
                secret: hook.secret,
                method: hook.method,
                url: `${process.env.BASE_URL}/hooks/${provider}/${hook.hookID}`,
                serverID: req.guild.id,
            }));
    },
};

const HookHandlerController = {

    github(req, res) {
        const sig = req.get('X-Hub-Signature-256') || '';
        const eventName = req.get('X-GitHub-Event') || '';
        const signature = Buffer.from(sig.replace('sha256=', ''), 'utf8');
        // the signature is over the exact bytes github sent, not the re-serialized JSON
        const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body));

        return Webhook.getHook(req.params.hookID)
            .then((hook) => {
                if (!hook) {
                    return res.status(404).json({
                        error: `hook not found with ID ${req.params.hookID}`,
                    });
                }

                const hmac2 = createHmac('sha256', hook.secret);
                hmac2.update(rawBody);
                const digest = Buffer.from(hmac2.digest('hex'));

                if (signature.length !== digest.length || !timingSafeEqual(signature, digest)) {
                    return res.status(403).json({
                        error: 'Hash is not correct, are you sure the correct secret was used',
                    });
                }

                handleHook(eventName, req.body, hook);
                return res.status(202).json({
                    message: 'successfully got the request, now processing',
                });
            })
            .catch((e) => {
                logger.error(`failed to handle the webhook: ${e.message}`);
                logger.error(e);

                res.status(500).json({
                    error: `Unknown error handing webhook: ${e.message}`,
                });
            });
    },

    gitlab(req, res) {
        const signature = req.get('X-Gitlab-Token') || '';
        const eventName = req.get('X-Gitlab-Event') || '';
        const signatureBuff = Buffer.from(signature, 'utf8');

        return Webhook.getHook(req.params.hookID)
            .then((hook) => {
                if (!hook) {
                    return res.status(404).json({
                        error: `hook not found with ID ${req.params.hookID}`,
                    });
                }

                // check that the secrets match
                const secretBuff = Buffer.from(hook.secret, 'utf8');
                if (signatureBuff.length !== secretBuff.length
                    || !timingSafeEqual(signatureBuff, secretBuff)) {
                    return res.status(403).json({
                        error: 'Hash is not correct, are you sure the correct secret was used',
                    });
                }

                handleHook(eventName, req.body, hook);
                return res.status(202).json({
                    message: 'successfully got the request, now processing',
                });
            })
            .catch((e) => {
                logger.error(`failed to handle the webhook: ${e.message}`);
                logger.error(e);

                res.status(500).json({
                    error: `Unknown error handing webhook: ${e.message}`,
                });
            });
    },

    custom(req, res) {
        return Webhook.getHook(req.params.hookID, req.method)
            .then((hook) => {
                if (!hook) {
                    return res.status(404).json({
                        error: `${req.method} hook not found with ID ${req.params.hookID}`,
                    });
                }

                const content = req.method === 'GET' ? req.query : req.body;
                handleHook('custom', content, hook);

                return res.status(202).json({
                    message: 'successfully got the request, now processing',
                });
            })
            .catch((e) => {
                logger.error(`failed to handle the webhook: ${e.message}`);
                logger.error(e);

                res.status(500).json({
                    error: `Unknown error handing webhook: ${e.message}`,
                });
            });
    },
};

module.exports = {
    WebhookController,
    WebhookNewController,
    HookHandlerController,
};
