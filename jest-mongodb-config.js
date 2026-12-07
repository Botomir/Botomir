module.exports = {
    mongodbMemoryServerOptions: {
        binary: {
            version: '9.0.8',
        },
        autoStart: false,
        instance: {
            // cold starts on slow disks / CI can take longer than the 10s default
            launchTimeout: 60000,
        },
    },
};
