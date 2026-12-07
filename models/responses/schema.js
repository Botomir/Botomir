/**
 * Defines a mongoose schema for Post objects.
 *
 * @see module:models/post
 */

const mongoose = require('mongoose');
const { snowflakeValidator } = require('../util');

module.exports = new mongoose.Schema({
    guild: {
        type: String,
        maxLength: 20,
        required: true,
        validate: snowflakeValidator,
    },
    message: {
        type: String,
        required: true,
    },
    botMode: {
        type: String,
        required: true,
    },
});
