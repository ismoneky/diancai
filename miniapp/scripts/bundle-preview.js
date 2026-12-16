const {resolve}=require('node:path')

// 将共享的 CommonJS 菜谱与小聚逻辑合并成一个微信可运行的模块。
// 只引入本机示例和数据操作，不打包服务器、微信凭据或 Node.js 内置模块。
module.exports=function previewBundle(root,esbuild) {
  return {
    name:'sishi-preview-store',
    enforce:'pre',
    async load(id) {
      if (id!==resolve(root,'api/preview-store.js')) return
      const result=await esbuild.build({
        absWorkingDir:root, entryPoints:[id], platform:'browser', target:'es2019',
        write:false, bundle:true, format:'esm', metafile:true,
        plugins:[{
          name:'device-identifiers',
          setup(build) {
            build.onResolve({filter:/^\.\/identifiers$/},()=>({path:resolve(root,'api/preview-identifiers.js')}))
          }
        }]
      })
      for (const file of Object.keys(result.metafile.inputs)) this.addWatchFile(resolve(root,file))
      return result.outputFiles[0].text
    }
  }
}
