const { sendMessage } = require('../../utils/util');
const { Responses } = require('../../../models/responses');
const logger = require('../../utils/logger');

function addBadBotCommand(message, args) {
    const response = new Responses()
        .setGuild(message.guild.id)
        .setMessage(args.join(' '))
        .setBotMode('badbot');

    return response.save()
        .then(() => {
            logger.info('saved bot response');
            sendMessage(message.channel, 'New bad bot response added');
        })
        .catch((err) => {
            logger.error(err);
            sendMessage(message.channel, 'Error adding bad bot response');
        });
}

module.exports = {
    args: 1,
    name: 'add-badbot',
    botAdmin: true,
    description: 'Add a response to send when someone says `bad bot`',
    usage: '<message>',
    aliases: [],
    execute: addBadBotCommand,
    docs: `#### Add bad bot response
- Command: \`!add-badbot <custom response>\`
- Returns: new response to user sending \`bad bot\` and success or failure message is sent
- Example usage:
\`\`\`
User:
> !add-badbot :'[
            
Botomir
> New bad bot response added
\`\`\``,
};
