module.exports = {
    mongodbMemoryServerOptions: {
        binary: {
            version: '8.0.38',
        },
        autoStart: false,
        instance: {
            // cold starts on slow disks / CI can take longer than the 10s default
            launchTimeout: 60000,
        },
    },
};
