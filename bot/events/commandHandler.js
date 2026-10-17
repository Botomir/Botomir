const { Events } = require('discord.js');

const { Settings } = require('../../models/settings');
const { findCommand, sendMessage } = require('../utils/util');
const { Statistics, EventTypes } = require('../../models/statistics');

const logger = require('../utils/logger');

function recordCommandUsage(guildID, commandName) {
    return new Statistics()
        .setGuild(guildID)
        .setEvent(EventTypes.COMMAND_EXECUTED)
        .setDetails(commandName)
        .save();
}

async function runCommand(message, config) {
    const prefix = config.commandPrefix;
    if (!message.content.startsWith(prefix)) return null;

    const args = message.content.slice(prefix.length).trim().split(/ +/);
    const commandName = args.shift().toLowerCase();

    if (commandName === '') return null;

    const command = findCommand(message.client.commands, commandName);

    // unknown commands are ignored so the prefix can be shared with other bots
    if (!command) {
        logger.debug(`command ${commandName} does not exist`);
        return null;
    }

    if (config.disabledCommands.includes(command.name)) {
        return sendMessage(message.channel, `${commandName} is not allowed on this server, `
                    + 'contact one of the server admins if you think this is a mistake.');
    }

    if (command.args && args.length < command.args) {
        let reply = `You didn't provide enough arguments, ${message.author.toString()}!`;

        if (command.usage) {
            reply += `\nThe proper usage would be: \`${prefix}${command.name} ${command.usage}\``;
        }

        return sendMessage(message.channel, reply);
    }

    const isBotAdmin = message.member.roles.cache.some((r) => r.name === config.botAdminRole);
    if (command.botAdmin && !isBotAdmin) {
        return sendMessage(message.channel, `You must have the ${config.botAdminRole} to use this command!`);
    }

    await command.execute(message, args, config);
    return recordCommandUsage(message.guild.id, command.name);
}

async function commandHandler(message) {
    if (message.guild === null || message.author.bot) return;

    try {
        const config = await Settings.getServerSettings(message.guild.id);
        await runCommand(message, config);
    } catch (err) {
        logger.error(err);
        await sendMessage(message.channel, 'There was an error trying to execute that command!');
    }
}

module.exports = {
    name: Events.MessageCreate,
    once: false,
    execute: commandHandler,
    recordCommandUsage,
};
