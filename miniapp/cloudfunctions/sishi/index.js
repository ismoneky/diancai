const { createHandler } = require('./cloud')
exports.main = createHandler(require('wx-server-sdk'))
