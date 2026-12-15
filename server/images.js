const { randomBytes, createHmac, timingSafeEqual } = require('node:crypto')
const { mkdirSync } = require('node:fs')
const { unlink } = require('node:fs/promises')
const path = require('node:path')
const sharp = require('sharp')
const { check } = require('../cloudfunctions/sishi/model')

sharp.concurrency(1)
sharp.cache({memory:32})
function images(app,dir) {
  const secret=randomBytes(32)
  const sign=(file,until)=>createHmac('sha256',secret).update(file+'#'+until).digest('hex')
  function url(file) {
    const until=Date.now()+30*60000
    return file+'?until='+until+'&sig='+sign(file,until)
  }
  for (const type of ['photos','covers']) {
    const folder=path.join(dir,type)
    mkdirSync(folder,{recursive:true})
    app.get('/'+type+'/:name',(req,res)=>{
      const {until,sig}=req.query
      const {name}=req.params
      if (!/^[a-f0-9]{44}\.jpg$/.test(name) || typeof until!=='string' || !(Number(until)>Date.now())
        || typeof sig!=='string' || !/^[0-9a-f]{64}$/.test(sig)
        || !timingSafeEqual(Buffer.from(sign('/'+type+'/'+name,until)),Buffer.from(sig))) {
        return res.sendStatus(403)
      }
      res.set('Cache-Control','private, no-store').sendFile(name,{root:folder,cacheControl:false})
    })
  }

  async function storeImage(key,input,type='photos') {
    const name = randomBytes(22).toString('hex') + '.jpg'
    check(input.length<=6*1024*1024 && (input[0]===255 && input[1]===216 || input[0]===137 && input[1]===80),'请选择 6 MB 以内的 JPG 或 PNG')
    try {
      await sharp(input,{limitInputPixels:40000000}).rotate().resize(1280,1280,{fit:'inside',withoutEnlargement:true})
        .jpeg({quality:83}).toFile(path.join(dir,type,name))
    } catch { check(false,'照片处理失败，请压缩后重试') }
    return '/'+type+'/'+name
  }
  async function deleteImage(file) {
    if (/^\/(photos|covers)\/[0-9a-f]{44}\.jpg$/.test(file)) await unlink(path.join(dir,file))
  }
  function withCovers(result) {
    const urls={}
    const lists=[result.recipes,result.kitchen?.recipes,result.meal?.dishes,result.config?.recipes]
    for (const e of result.kitchen?.events || []) lists.push(e.menu)
    for (const rows of lists) for (const {image} of rows || []) {
      if (/^cover-[0-9a-f]{44}$/.test(image)) urls[image]=url('/covers/'+image.slice(6)+'.jpg')
    }
    return {...result,coverURLs:urls}
  }
  const urls=files=>Object.fromEntries(Object.entries(files).map(([id,file])=>[id,url(file)]))
  return {storeImage,deleteImage,urls,withCovers}
}
module.exports={images}
