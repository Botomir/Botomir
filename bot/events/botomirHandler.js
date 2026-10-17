const _ = require('lodash');
const { Events } = require('discord.js');

const { sendReply } = require('../utils/util');
const logger = require('../utils/logger');

const { Responses } = require('../../models/responses');
const { Statistics, EventTypes } = require('../../models/statistics');

const botomirRegex = /botomir/;

const defaultMessage = "Hi, I'm Botomir! Are you talking about me, the worlds greatest Discord bot????";

function botMessage(message) {
    if (message.guild === null
        || message.author.bot
        || !botomirRegex.test(message.content.toLowerCase())) {
        return;
    }

    Responses.findForMode(message.guild.id, 'botomir')
        .then((res) => {
            const response = res.length !== 0 ? _.sample(res).message : defaultMessage;
            return sendReply(message, response);
        })

        .then(() => new Statistics()
            .setGuild(message.guild.id)
            .setEvent(EventTypes.BOTOMIR_MENTION)
            .save())
        .then(() => logger.info('statistics saved'))
        .catch((err) => logger.error('Error getting message:', err));
}

module.exports = {
    name: Events.MessageCreate,
    once: false,
    execute: botMessage,
};
