const { PermissionFlagsBits, PermissionsBitField } = require('discord.js');

// everything the bot features need, nothing more. View Channel is required for discord
// to send the bot unredacted channel data (channel obfuscation, mandatory from Nov 16 2026)
const BOT_PERMISSIONS = PermissionsBitField.resolve([
    PermissionFlagsBits.ViewChannel,
    PermissionFlagsBits.SendMessages,
    PermissionFlagsBits.ManageMessages,
    PermissionFlagsBits.EmbedLinks,
    PermissionFlagsBits.AttachFiles,
    PermissionFlagsBits.ReadMessageHistory,
    PermissionFlagsBits.AddReactions,
    PermissionFlagsBits.ManageRoles,
    PermissionFlagsBits.ManageNicknames,
    PermissionFlagsBits.ChangeNickname,
]);

function inviteURL(clientID) {
    const params = new URLSearchParams({
        client_id: clientID,
        permissions: BOT_PERMISSIONS.toString(),
        scope: 'bot',
        integration_type: '0', // guild install
    });
    return `https://discord.com/oauth2/authorize?${params}`;
}

const HomeController = {
    get(req, res) {
        res.render('home', {
            inviteURL: inviteURL(process.env.DISCORD_CLIENT_ID),
        });
    },
};

module.exports = HomeController;
module.exports.BOT_PERMISSIONS = BOT_PERMISSIONS;
module.exports.inviteURL = inviteURL;
