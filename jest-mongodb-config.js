module.exports = {
    mongodbMemoryServerOptions: {
        binary: {
            version: '7.0.14',
        },
        autoStart: false,
        instance: {
            // cold starts on slow disks / CI can take longer than the 10s default
            launchTimeout: 60000,
        },
    },
};
