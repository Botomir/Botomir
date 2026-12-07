const { ObjectId } = require('mongoose').Types;

const logger = require('../../utils/logger');
const { sendMessage } = require('../../utils/util');
const { getAgenda } = require('../../../scheduler');

function cancelJob(message, args, config) {
    let id;
    try {
        id = new ObjectId(args[0]);
    } catch (error) {
        return sendMessage(message.channel, `'${args[0]}' is not a valid id, try \`${config.commandPrefix}list-scheduled\` to get the correct ID`);
    }

    return getAgenda().queryJobs({
        data: {
            serverID: message.guild.id,
        },
        id: id.toString(),
    })
        .then(({ jobs }) => {
            if (jobs.length !== 1) {
                return sendMessage(message.channel, 'No scheduled job was found, are you sure you had the right id?');
            }

            if (message.author.id === jobs[0].data.owner
                || message.member.roles.cache.find((r) => r.name === config.botAdminRole)) {
                return getAgenda().cancel({
                    // eslint-disable-next-line no-underscore-dangle
                    id: jobs[0]._id,
                })
                    .then(() => sendMessage(message.channel, 'Canceled the scheduled message'));
            }
            return sendMessage(message.channel, 'You can not cancel that scheduled message because you did not set it');
        })
        .catch((e) => {
            logger.error(e);
            sendMessage(message.channel, `${e.name} ${e.message}`);
        });
}

module.exports = {
    args: 1,
    name: 'cancel-job',
    botAdmin: false,
    description: 'Cancels one of the scheduled jobs or reminders',
    usage: '<job ID>',
    aliases: ['cancel-reminder'],
    execute: cancelJob,
    docs: `#### Cancel scheduled jobs
- Command: \`cancel-job\`
- Alias: \`cancel-reminder\`
- Returns: Cancels any future runs of a job
- Example usage:
\`\`\`
User
> !cancel-job 60adab0d980931395d457341

Botomir
> Canceled the scheduled message

\`\`\``,
};
