const MarkdownIt = require('markdown-it');
const fs = require('fs');
const path = require('path');

const Bot = require('../../bot');

const md = new MarkdownIt();

const readDoc = (file) => fs.readFileSync(path.join(__dirname, '../../docs', file), 'utf-8');

const gettingStartedMD = readDoc('GettingStarted.md');
const configurationsMD = readDoc('Configurations.md');
const roleReactionsMD = readDoc('RoleReactions.md');
const spotifyPluginMD = readDoc('SpotifyPlugin.md');
const gettingHelpMD = readDoc('GettingHelp.md');
const webhooksMD = readDoc('webhooks.md');

const gettingStarted = md.render(gettingStartedMD);
const configurations = md.render(configurationsMD);
const roleReactions = md.render(roleReactionsMD);
const spotifyPlugin = md.render(spotifyPluginMD);
const gettingHelp = md.render(gettingHelpMD);
const webhooks = md.render(webhooksMD);

function renderMarkdown(command) {
    return (command.docs) ? md.render(command.docs) : null;
}

const DocsController = {
    get(req, res) {
        const commands = Bot.client.commands
            .map((command) => renderMarkdown(command))
            .filter(Boolean);

        res.render('docs', {
            gettingStarted,
            configurations,
            roleReactions,
            spotifyPlugin,
            webhooks,
            commands,
            gettingHelp,
        });
    },
};

module.exports = DocsController;
