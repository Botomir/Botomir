const fs = require('fs');
const os = require('os');
const path = require('path');
const { Agenda, InMemoryNotificationChannel } = require('agenda');
const { MongoBackend } = require('@agendajs/mongo-backend');

const logger = require('../bot/utils/logger');

const JOBS_DIR = path.join(__dirname, 'jobs');

let agenda;

// Agenda opens its own MongoDB connection as soon as it is constructed, so it
// is created on first use rather than at require time. Otherwise anything that
// loads the bot (e.g. the web app tests) leaks a connection that agenda.stop()
// can't close because agenda was never started.
function getAgenda() {
    if (agenda) return agenda;

    agenda = new Agenda({
        backend: new MongoBackend({
            address: process.env.DATABASE_URL,
            collection: 'scheduledJobs',
        }),
        // run jobs that are due before the next poll right away, like agenda 4 did
        notificationChannel: new InMemoryNotificationChannel(),
    });
    agenda.name(`${os.hostname()}-${process.pid}`);
    agenda.processEvery('5 minute');
    agenda.on('fail', (err, job) => logger.error(`job '${job.attrs.name}' (${job.attrs.data?.serverID ?? 'unknown server'}) failed:`, err));

    fs.readdirSync(JOBS_DIR)
        .filter((file) => file.endsWith('.js'))
        // eslint-disable-next-line global-require, import/no-dynamic-require
        .forEach((file) => require(path.join(JOBS_DIR, file))(agenda));

    return agenda;
}

module.exports = {
    getAgenda,
};
