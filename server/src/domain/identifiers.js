const { randomBytes, createHash } = require('node:crypto')

const id = prefix => prefix + randomBytes(9).toString('hex')
const token = () => randomBytes(10).toString('hex')
const shoppingKey = row => createHash('sha256').update(JSON.stringify(row)).digest('hex').slice(0,18)

module.exports = { id, token, shoppingKey }
