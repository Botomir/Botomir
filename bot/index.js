const { Client, GatewayIntentBits, Partials, Events } = require('discord.js');

const { sendEventMessage } = require('./utils/util');
const { loadCommands, loadEvents } = require('./loader');

const logger = require('./utils/logger');

// MessageContent and GuildMembers are privileged intents, they must also be
// enabled in the Discord developer portal (Bot -> Privileged Gateway Intents)
const client = new Client({
    partials: [Partials.Channel, Partials.Message, Partials.Reaction],
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.GuildMessageReactions,
        GatewayIntentBits.MessageContent,
    ],
});

loadCommands(client);
loadEvents(client);

client.on(Events.GuildCreate, (guild) => {
    logger.info(`Joined a new guild: ${guild.name}`);
    sendEventMessage(client, `Botomir has joined the \`${guild.name}\` server!! We are now in ${client.guilds.cache.size} servers`);
});

client.on(Events.GuildDelete, (guild) => {
    logger.info(`removed from a guild: ${guild.name}`);
    sendEventMessage(client, `Botomir has left \`${guild.name}\` :cry:  We are now in ${client.guilds.cache.size} servers`);
});

// discord.js reconnects on its own, so just surface the problem
client.on(Events.Error, (err) => {
    logger.error('bot encountered error', err);
    sendEventMessage(client, `Oh no something went wrong!!! {${err}}`);
});

client.on(Events.Warn, (msg) => logger.warn(msg));

exports.client = client;
