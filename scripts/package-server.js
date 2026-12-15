const {cpSync,mkdtempSync,mkdirSync,rmSync}=require('node:fs')
const {execFileSync}=require('node:child_process')
const path=require('node:path')
const os=require('node:os')

const stage=mkdtempSync(path.join(os.tmpdir(),'sishi-release-'))
const copy=(from,to=from)=>cpSync(from,path.join(stage,to),{recursive:true})
try {
  for (const name of ['index','auth','backup','images','platform']) copy('server/'+name+'.js')
  copy('server/.env.example')
  for (const name of ['actions.js','catalog.json','identifiers.js','model.js','service.js','shopping.js','search.js','starter.js']) {
    copy('cloudfunctions/sishi/'+name)
  }
  for (const name of ['nginx.conf','sishi.service','sishi-backup.service','sishi-backup.timer','backup.sh','offsite.env.example']) {
    copy('deploy/'+name)
  }
  for (const name of ['package.json','package-lock.json']) copy('deploy/'+name,name)
  copy('dist/admin')
  copy('static')
  copy('docs/MaShanZheng-OFL.txt')
  mkdirSync('dist',{recursive:true})
  execFileSync('tar',['-czf',path.resolve('dist/sishi-server.tar.gz'),'-C',stage,'.'],{
    env:{...process.env,COPYFILE_DISABLE:'1'}
  })
  console.log('服务端部署包已生成 dist/sishi-server.tar.gz')
} finally { rmSync(stage,{recursive:true,force:true}) }
