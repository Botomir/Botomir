const logger = require('../../bot/utils/logger');
const { findCommand, sendMessage } = require('../../bot/utils/util');
const { recordCommandUsage } = require('../../bot/events/commandHandler');
const Bot = require('../../bot');

const { Settings } = require('../../models/settings');

async function handleScheduleCommand(job) {
    const { serverID, channelID, commandName, args } = job.attrs.data;
    const { guilds, commands, user } = Bot.client;

    const guild = guilds.cache.get(serverID);
    // throwing marks the job as failed in agenda (no backoff is defined, so it
    // is not retried) instead of silently completing it
    if (!guild) throw new Error(`Server can not be found with id: ${serverID}`);

    const channel = guild.channels.cache.get(channelID);
    if (!channel) throw new Error(`Channel can not be found in server ${serverID} with id: ${channelID}`);

    try {
        const command = findCommand(commands, commandName);
        if (!command) throw new Error(`Command ${commandName} can not be found`);

        const config = await Settings.getServerSettings(serverID);
        if (config.disabledCommands.includes(command.name)) {
            throw new Error(`command ${commandName} is disabled on this server.`);
        }

        // a fake message to send to the command
        // this is probably a bad idea and I am open to ideas to fix this
        const message = {
            guild,
            channel,
            client: Bot.client,
            author: user,
        };

        await command.execute(message, args, config);
        await recordCommandUsage(serverID, command.name);
    } catch (e) {
        logger.error(e);
        await sendMessage(channel, `Failed to run the scheduled command - '${e.message}'`);
    }
}

module.exports = (agenda) => agenda.define('schedule command', handleScheduleCommand);
