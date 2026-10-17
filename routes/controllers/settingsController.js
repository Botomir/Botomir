const Bot = require('../../bot');
const { Settings } = require('../../models/settings');
const { textChannels } = require('../../bot/utils/util');

// guilds that both the logged in user and the bot are members of
function sharedGuilds(user) {
    const userGuildIDs = new Set(user.guildIDs ?? []);
    return Bot.client.guilds.cache.filter((guild) => userGuildIDs.has(guild.id));
}

function settingsMiddleware(req, res, next) {
    const { serverID } = req.params;

    if (!serverID || !req.user.guildIDs?.includes(serverID)) {
        return res.redirect('/settings');
    }

    const guild = Bot.client.guilds.cache.get(serverID);
    if (!guild) {
        return next({
            status: 500,
            message: 'Failed to get lookup the discord server, the app is probably not ready yet',
        });
    }

    req.guild = guild;
    return next();
}

// only members with the server's botomir admin role may change things
async function requireBotAdmin(req, res, next) {
    const [member, config] = await Promise.all([
        req.guild.members.fetch({
            user: req.user.id, force: true,
        }),
        Settings.getServerSettings(req.guild.id),
    ]);

    if (!member.roles.cache.some((r) => r.name === config.botAdminRole)) {
        return next({
            status: 403, message: 'not authorized',
        });
    }

    req.serverConfig = config;
    return next();
}

// list options for specific server
const ServerSettingsController = {
    get(req, res) {
        res.render('serverSettings', {
            serverID: req.guild.id,
        });
    },
};

// select a server to set the settings for
const SettingsController = {
    get(req, res) {
        res.render('settings', {
            servers: sharedGuilds(req.user).map((g) => ({
                id: g.id,
                name: g.name,
            })),
        });
    },
};

// configure the settings for the specific server
const ConfigController = {
    get(req, res) {
        const { guild, serverConfig: config } = req;

        res.render('configure', {
            guildName: guild.name,
            channels: textChannels(guild).map((c) => ({
                ...c,
                isMusic: config.musicChannelID === c.id,
            })),
            roles: guild.roles.cache.filter((r) => r.name !== '@everyone').map((c) => ({
                name: c.name,
                id: c.id,
                isAdmin: config.botAdminRole === c.name,
                assignable: !config.unassignableRoles.includes(c.name),
            })),
            commands: Bot.client.commands.map((c) => ({
                name: c.name,
                enabled: !config.disabledCommands.includes(c.name),
            })),
            config: config.toAPI(),
        });
    },
};

module.exports = {
    settingsMiddleware,
    requireBotAdmin,
    SettingsController,
    ConfigController,
    ServerSettingsController,
};
