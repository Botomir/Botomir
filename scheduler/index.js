const fs = require('fs');
const os = require('os');
const path = require('path');
const { Agenda, InMemoryNotificationChannel } = require('agenda');
const { MongoBackend } = require('@agendajs/mongo-backend');

const agenda = new Agenda({
    backend: new MongoBackend({
        address: process.env.DATABASE_URL,
        collection: 'scheduledJobs',
    }),
    // run jobs that are due before the next poll right away, like agenda 4 did
    notificationChannel: new InMemoryNotificationChannel(),
});
agenda.name(`${os.hostname()}-${process.pid}`);
agenda.processEvery('5 minute');

const JOBS_DIR = path.join(__dirname, 'jobs');

fs.readdirSync(JOBS_DIR)
    .filter((file) => file.endsWith('.js'))
    // eslint-disable-next-line global-require, import/no-dynamic-require
    .forEach((file) => require(path.join(JOBS_DIR, file))(agenda));

module.exports = agenda;
