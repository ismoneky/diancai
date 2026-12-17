const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync, spawnSync } = require('node:child_process')
const { DatabaseSync } = require('node:sqlite')

// 在本机模拟 SSH、Docker 生命周期和 Linux 挂载。建库、校验文件和备份使用发布包的真实代码。
function fixture(t, initial = 'v1') {
  const cwd = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sishi-deploy-')))
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }))
  const root = path.resolve(__dirname, '..')
  const file = name => path.join(cwd, name)
  const read = (name, target = 'prod') => fs.readFileSync(file(name.includes(':') ? name : target + '/' + name), 'utf8').trim()
  const write = (name, value) => fs.writeFileSync(file(name), value)
  const command = (name, code) => fs.writeFileSync(file('bin/' + name), '#!/bin/sh\nset -eu\n' + code, { mode: 0o755 })
  for (const dir of ['bin', 'release', 'deploy', 'server/dist', 'public/admin', 'prod', 'test', 'shared']) fs.mkdirSync(file(dir), { recursive: true })
  for (const script of ['deploy.sh', 'deploy/release.sh']) fs.copyFileSync(path.join(root, script), file(script))
  for (const name of ['server/dist/main.js', 'public/admin/index.html']) write(name, 'fixture')
  for (const target of ['test', 'prod']) {
    write(target + '/compose.yaml', 'fixture')
    write(target + '/Dockerfile', 'fixture')
    write(target + '/running', initial)
    fs.mkdirSync(file(target+'/data'))
    if (initial) {
      write(target+'/data/.sishi-environment', target==='test'?'sishi-test':'sishi')
      const db=new DatabaseSync(file(target+'/data/sishi.db'))
      db.exec('CREATE TABLE docs(id TEXT PRIMARY KEY,value TEXT NOT NULL)')
      db.prepare('INSERT INTO docs VALUES(?,?)').run('platform','{"id":"platform"}')
      db.close()
    }
  }
  execFileSync('tar', ['-czf', 'release/sishi-server.tar.gz', 'server', 'public'], { cwd })
  command('ssh', 'for cmd in "$@"; do :; done\nexec /bin/sh -c "$cmd"')
  write('mount.cjs', `
    const fs = require('node:fs'), read = fs.readFileSync
    fs.readFileSync = (path, ...args) => path === '/proc/self/mountinfo'
      ? '31 22 8:1 /host/data ' + process.env.DATA_DIR + ' rw - ext4 /dev/vda1 rw' : read(path, ...args)
  `)
  for (const name of ['npm', 'flock', 'sleep']) command(name, 'exit 0')
  command('docker', `
    export DATA_DIR="$PWD/data" APP_ENV=production WX_APPID=wx-fixture WX_APP_SECRET=mock
    if [ "$PWD" = "$SISHI_TEST_DIR" ]; then export APP_ENV=test; fi
    if [ "$FAULT" = shared ]; then export DATA_DIR="$IMAGES/shared"; fi
    case "$1" in
      compose)
        case "$3" in
          sishi) [ "$PWD" = "$SISHI_DIR" ]; port=3211 ;;
          sishi-test) [ "$PWD" = "$SISHI_TEST_DIR" ]; port=3212 ;;
          *) exit 98 ;;
        esac
        case "$6" in
          config) if [ "$FAULT" = wrong-image ]; then echo sishi:current; else echo "$3:current"; fi ;;
          ps) if [ -s running ]; then echo container; fi ;;
          port) echo "127.0.0.1:$port" ;;
          run) for arg in "$@"; do :; done
               if [ "$arg" = schema-check ]; then
                 [ "$FAULT" != old-schema ] || [ "$(cat "$IMAGES/$3:current")" != v1 ]
                 exit $?
               fi
               echo backup >> log
               [ "$FAULT" != backup ] || exit 1
               if [ "$FAULT" = wrong-mount ]; then export DATA_DIR="$IMAGES/shared"; fi
               while [ "$1" != server/dist/prepare.js ]; do shift; done
               shift
               exec "$NODE" -r "$IMAGES/mount.cjs" "$PREPARE" "$@" ;;
          up) cp "$IMAGES/$3:current" running; echo "up $(cat running)" >> log
              [ "$FAULT" != startup ] || [ "$(cat running)" != v2 ] ;;
          stop) : > running ;;
          *) exit 99 ;;
        esac ;;
      build) echo "$VERSION" > "$IMAGES/$5" ;;
      image) cat "$IMAGES/$5" ;;
      inspect) cat running ;;
      exec) shift 3
        if [ "$FAULT" = wrong-live ] && [ "$(cat running)" = v2 ]; then export DATA_DIR="$IMAGES/shared"; fi
        if [ "$FAULT" = lost-reply ]; then echo unverified; exit 0; fi
        exec "$NODE" -r "$IMAGES/mount.cjs" "$@" ;;
      tag) echo "$2" > "$IMAGES/$3" ;;
      *) exit 99 ;;
    esac`)
  command('curl', `
    for url in "$@"; do :; done
    if [ "$PWD" = "$SISHI_TEST_DIR" ]; then port=3212; else port=3211; fi
    [ "$url" = "http://127.0.0.1:$port/healthz" ]
    if [ "$FAULT" = health ] && [ "$(cat running)" = v2 ]; then exit 22; fi
    echo '{"status":"ok"}200'`)
  function run(fault = '', args = ['prod'], host = 'test.invalid', version = 'v2') {
    const shared = fault==='shared'
    const env = { PATH: file('bin') + ':/usr/bin:/bin', SISHI_HOST: host, SISHI_DIR: file('prod'),
      SISHI_TEST_DATA_DIR:file(shared && args[0]==='test'?'shared':'test/data'),
      SISHI_DATA_DIR:file(shared && args[0]==='prod'?'shared':'prod/data'),
      PREPARE:path.join(root,'dist/prepare.js'),
      SISHI_TEST_DIR: file('test'), IMAGES: cwd, NODE: process.execPath, FAULT: fault, VERSION: version }
    const result = spawnSync('bash', ['deploy.sh', ...args], { cwd, env, encoding: 'utf8', timeout: 10000 })
    assert.ifError(result.error)
    return result
  }
  return { read, run, write, file }
}

test('发布前备份，手动回滚时也备份且只切换镜像', t => {
  const { read, run } = fixture(t)
  const deploy = run()
  assert.equal(deploy.status, 0, deploy.stderr)
  assert.equal(read('running'), 'v2')
  assert.equal(read('sishi:previous'), 'v1')
  const rollback = run('', ['prod', '--rollback'])
  assert.equal(rollback.status, 0, rollback.stderr)
  assert.equal(read('running'), 'v1')
  assert.equal(read('log'), 'backup\nup v2\nbackup\nup v1')
})

test('旧镜像读不懂迁移后的数据库时，回滚不切换镜像或触碰已运行的容器', t => {
  const {read,run}=fixture(t)
  assert.equal(run().status,0)
  const result=run('old-schema',['prod','--rollback'])
  assert.notEqual(result.status,0)
  assert.match(result.stderr,/数据库版本/)
  assert.equal(read('running'),'v2')
  assert.equal(read('sishi:current'),'v2')
})

test('主机未指定或非法时拒绝发布，备份失败时不切换', t => {
  const { read, run } = fixture(t)
  for (const host of ['', '-oProxyCommand=bad']) assert.equal(run('', ['prod'], host).status, 2)
  assert.notEqual(run('backup').status, 0)
  assert.equal(read('log'), 'backup')
  assert.equal(read('running'), 'v1')
})

test('同一台主机分别发布和回滚，测试和正式的镜像、历史及端口互不影响', t => {
  const { read, run } = fixture(t)
  assert.equal(run().status, 0)
  assert.match(run('health', ['test']).stderr, /已恢复原镜像/)
  assert.equal(read('running', 'test'), 'v1')
  assert.equal(read('running'), 'v2')
  assert.equal(run('', ['test'], undefined, 'trial-a').status, 0)
  assert.equal(run('', ['test'], undefined, 'trial-b').status, 0)
  assert.equal(read('sishi-test:previous'), 'trial-a')
  assert.equal(read('sishi:previous'), 'v1')
  assert.equal(run('', ['test', '--rollback']).status, 0)
  assert.equal(read('running', 'test'), 'trial-a')
  assert.equal(read('running'), 'v2')
  assert.equal(run('', ['prod', '--rollback']).status, 0)
  assert.equal(read('running'), 'v1')
  assert.equal(read('sishi-test:current'), 'trial-a')
})

test('没有选择环境或测试配置引用正式镜像时不发布', t => {
  const { read, run } = fixture(t)
  for (const args of [[], ['--rollback'], ['prdo'], ['test', 'prod']]) assert.equal(run('', args).status, 2)
  assert.notEqual(run('wrong-image', ['test']).status, 0)
  assert.equal(read('running', 'test'), 'v1')
  assert.equal(read('running'), 'v1')
})

test('同一数据挂载不能被另一环境接管，测试环境也不能认领已有的无标记数据库', t => {
  for (const target of ['test', 'prod']) {
    const { run } = fixture(t, '')
    const first = run('shared', [target,'--init'])
    assert.equal(first.status, 0, first.stderr)
    const other = run('shared', [target === 'test' ? 'prod' : 'test'])
    assert.notEqual(other.status, 0)
    assert.match(other.stderr, /数据目录属于另一个环境/)
  }
  const { run, write } = fixture(t, '')
  write('shared/sishi.db', 'legacy')
  assert.match(run('shared', ['test']).stderr, /标记/)
})

test('空挂载必须显式初始化，已有数据和旧容器都不能再初始化', t=>{
  const {run,file}=fixture(t,'')
  assert.notEqual(run().status,0)
  assert.equal(fs.existsSync(file('prod/data/sishi.db')),false)
  const first=run('', ['prod','--init'])
  assert.equal(first.status,0,first.stderr)
  assert.ok(fs.statSync(file('prod/data/sishi.db')).size>0)
  assert.notEqual(run('', ['prod','--init']).status,0)
  assert.equal(fs.readdirSync(file('prod/data')).some(n=>n.startsWith('.sishi-probe.')),false)
})

test('容器读不到宿主机校验文件、宿主机收不到回执或切换后挂载不一致，都不能报告成功', t=>{
  for (const fault of ['wrong-mount','lost-reply','wrong-live']) {
    const {run,read,file}=fixture(t)
    const result=run(fault)
    assert.notEqual(result.status,0,fault)
    assert.match(result.stderr,/挂载|宿主机/)
    assert.equal(read('running'),'v1')
    assert.equal(fs.readdirSync(file('prod/data')).some(n=>n.startsWith('.sishi-probe.')),false)
  }
})

for (const fault of ['startup', 'health']) {
  test('新版' + (fault === 'health' ? '健康检查' : '启动') + '失败时恢复旧版并报告发布失败', t => {
    const { read, run } = fixture(t)
    const result = run(fault)
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /已恢复原镜像/)
    assert.equal(read('log'), 'backup\nup v2\nup v1')
    assert.equal(read('running'), 'v1')
  })
}

test('首次发布失败时停掉未就绪服务，允许修复后重新发布', t => {
  const { read, run } = fixture(t, '')
  assert.notEqual(run('health',['prod','--init']).status, 0)
  assert.equal(read('running'), '')
  const retry = run()
  assert.equal(retry.status, 0, retry.stderr)
  assert.equal(read('running'), 'v2')
})
