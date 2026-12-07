const { sendMessage } = require('../../bot/utils/util');
const Bot = require('../../bot');

// throwing marks the job as failed in agenda (no backoff is defined, so it is
// not retried) instead of silently completing it
async function handleScheduleMessage(job) {
    const { serverID, channelID, message } = job.attrs.data;

    const guild = Bot.client.guilds.cache.get(serverID);

    if (!guild) throw new Error(`Server can not be found with id: ${serverID}`);

    const channel = guild.channels.cache.get(channelID);
    if (!channel) throw new Error(`Channel can not be found in server ${serverID} with id: ${channelID}`);

    // sendMessage logs and swallows send errors, resolving undefined
    const sent = await sendMessage(channel, message);
    if (!sent) throw new Error(`Failed to send scheduled message to channel ${channelID} in server ${serverID}`);
}

module.exports = (agenda) => agenda.define('schedule message', handleScheduleMessage);
