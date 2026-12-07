const Bot = require('../../bot');

const { Statistics, EventTypes } = require('../../models/statistics');
const { Message } = require('../../models/message');
const { Role } = require('../../models/role');
const { Song } = require('../../models/song');

const logger = require('../../bot/utils/logger');

const StatisticsController = {
    get(req, res, next) {
        Promise.all([
            Statistics.totalEvents(EventTypes.COMMAND_EXECUTED), // 0
            Statistics.totalEvents(EventTypes.GOOD_BOT), // 1
            Statistics.totalEvents(EventTypes.BAD_BOT), // 2
            Statistics.totalEvents(EventTypes.PLAYLIST_CREATED), // 3
            Statistics.totalEvents(EventTypes.ROLE_ASSIGNED), // 4
            Message.count(), // 5
            Role.count(), // 6
            Song.count(), // 7
            Statistics.totalEvents(EventTypes.ROLE_REMOVED), // 8
        ]).then((values) => {
            res.render('statistics', {
                numServer: Bot.client.guilds.cache.size,
                numCommands: Bot.client.commands.size,
                commandsRun: values[0].count,
                messages: values[5].count,
                numRoles: values[6].count,
                rolesAssigned: values[4].count,
                rolesRemoved: values[8].count,
                numSongs: values[7].count,
                numPlaylists: values[3].count,
                goodBot: values[1].count,
                badBot: values[2].count,
            });
        })
            .catch((e) => {
                logger.error('failed to generate the statistics page', e);
                next(e);
            });
    },
};

module.exports = StatisticsController;
