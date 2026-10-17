const fs = require('fs');
const path = require('path');
const { Collection } = require('discord.js');

const logger = require('./utils/logger');

const COMMANDS_DIR = path.join(__dirname, 'commands');
const EVENTS_DIR = path.join(__dirname, 'events');

function listJsFiles(dir) {
    return fs.readdirSync(dir).filter((file) => file.endsWith('.js'));
}

function warnOnNameConflicts(categories, commands) {
    categories
        .filter((category) => commands.has(category))
        .forEach((category) => logger.warn(`A command and a command category have the same name: '${category}', this will prevent help messages from loading correctly.`));
}

// every sub directory of bot/commands is a category, every .js file inside it is a command
function loadCommands(client) {
    const commands = new Collection();

    const categories = fs.readdirSync(COMMANDS_DIR, {
        withFileTypes: true,
    })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name);

    categories.forEach((category) => {
        listJsFiles(path.join(COMMANDS_DIR, category)).forEach((file) => {
            // eslint-disable-next-line global-require, import/no-dynamic-require
            const command = require(path.join(COMMANDS_DIR, category, file));
            command.category = category;
            commands.set(command.name, command);
        });
    });

    warnOnNameConflicts(categories, commands);

    client.commands = commands;
    client.categories = categories;
}

function loadEvents(client) {
    listJsFiles(EVENTS_DIR).forEach((file) => {
        // eslint-disable-next-line global-require, import/no-dynamic-require
        const event = require(path.join(EVENTS_DIR, file));
        const register = event.once ? client.once.bind(client) : client.on.bind(client);

        register(event.name, async (...args) => {
            logger.silly(`event ${event.name} is being handled by ${file}`);
            try {
                await event.execute(...args, client);
            } catch (err) {
                logger.error(`event handler ${file} failed:`, err);
            }
        });
    });
}

module.exports = {
    loadCommands,
    loadEvents,
};
