const {cpSync,mkdtempSync,mkdirSync,rmSync,readdirSync,writeFileSync}=require('node:fs')
const {execFileSync}=require('node:child_process')
const path=require('node:path')
const os=require('node:os')

const stage=mkdtempSync(path.join(os.tmpdir(),'sishi-release-'))
const copy=(from,to=from)=>cpSync(from,path.join(stage,to),{recursive:true})
try {
  // 仅发布编译后的入口、公共资源、服务端规则以及部署配置。
  cpSync('dist',path.join(stage,'server/dist'),{recursive:true,filter:file=>file!==path.join('dist','domain','demo.js')})
  copy('.env.example','server/.env.example')
  copy('../admin/dist','public/admin')
  copy('../miniapp/static','public/static')
  const pkg=require('../package.json')
  const lock=require('../package-lock.json')
  const {name,version,engines,dependencies}=pkg
  const manifest={name,private:true,version,engines,dependencies,scripts:{
    start:'node --env-file-if-exists=server/.env server/dist/main.js --production',
    backup:'node --env-file-if-exists=server/.env server/dist/backup.js'
  }}
  writeFileSync(path.join(stage,'package.json'),JSON.stringify(manifest,null,2))
  // 由 server 的锁文件安装生产依赖，线上无需安装编译器。
  writeFileSync(path.join(stage,'package-lock.json'),JSON.stringify(lock,null,2))
  for (const name of ['nginx.conf','sishi.service','sishi-backup.service','sishi-backup.timer','backup.sh','offsite.env.example']) {
    copy('deploy/'+name)
  }
  copy('../miniapp/docs/MaShanZheng-OFL.txt','docs/MaShanZheng-OFL.txt')
  mkdirSync('release',{recursive:true})
  execFileSync('tar',['-czf',path.resolve('release/sishi-server.tar.gz'),'-C',stage,...readdirSync(stage)],{
    env:{...process.env,COPYFILE_DISABLE:'1'}
  })
  console.log('服务端部署包已生成 release/sishi-server.tar.gz')
} finally { rmSync(stage,{recursive:true,force:true}) }
