const { createServer } = require('../dist/main')

exports.createLocal = dir => createServer({ dir, production: false })
