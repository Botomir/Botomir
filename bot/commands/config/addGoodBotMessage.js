const { sendMessage } = require('../../utils/util');
const { Responses } = require('../../../models/responses');
const logger = require('../../utils/logger');

function addGoodBotCommand(message, args) {
    const response = new Responses()
        .setGuild(message.guild.id)
        .setMessage(args.join(' '))
        .setBotMode('goodbot');

    return response.save()
        .then(() => {
            logger.info('saved bot response');
            sendMessage(message.channel, 'New good bot response added');
        })
        .catch((err) => {
            logger.error(err);
            sendMessage(message.channel, 'Error adding good bot response');
        });
}

module.exports = {
    args: 1,
    name: 'add-goodbot',
    botAdmin: true,
    description: 'Add a response to send when someone says `good bot`',
    usage: '<message>',
    aliases: [],
    execute: addGoodBotCommand,
    docs: `#### Add good bot response
- Command: \`!add-goodbot <custom response>\`
- Returns: new response to user sending \`good bot\` and success or failure message is sent
- Example usage:
\`\`\`
User:
> !add-goodbot <3

Botomir
> Settings updated.
\`\`\``,
};
