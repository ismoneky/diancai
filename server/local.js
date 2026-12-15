const {createServer,start}=require('./index')
const createLocal=(dir,seed=true)=>createServer({dir,seed,production:false})
module.exports={createLocal}
if (require.main===module) start(process.env.NODE_ENV==='production' || process.argv.includes('--production'))
