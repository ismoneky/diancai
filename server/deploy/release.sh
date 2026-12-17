#!/bin/sh
# 由 server/deploy.sh 通过 SSH 执行。当前目录属于新服务器，保留已有的容器配置。
set -eu
: "${action:?}" "${project:?}" "${service:?}" "${port:?}" "${data_dir:?}"
fail() { echo "$*" >&2; exit 1; }
command -v curl >/dev/null || fail '服务器缺少 curl'
command -v flock >/dev/null || fail '服务器缺少 flock'
exec 9>.sishi-release.lock
flock -n 9 || fail '已有发布或回滚在执行'
[ -f compose.yaml ] || fail '请先在部署目录准备 compose.yaml'
[ -d "$data_dir" ] && [ ! -L "$data_dir" ] || fail '宿主机数据目录不存在或为符号链接，请检查挂载'
stage=''
probe=''
cleanup() {
  if [ -n "$probe" ]; then rm -f -- "$probe" "$probe.reply"; fi
  if [ -n "$stage" ]; then rm -rf -- "$stage"; fi
}
trap cleanup EXIT
# 先收完标准输入中的包，再执行任何可能读取标准输入的 Docker 命令。
if [ "$action" != rollback ]; then
  [ -f Dockerfile ] || fail '请先在部署目录准备 Dockerfile'
  stage=$(mktemp -d ./.sishi-build.XXXXXXXX)
  tar -xzf - -C "$stage"
  [ -s "$stage/server/dist/main.js" ] && [ -s "$stage/public/admin/index.html" ] || fail '发布包不完整'
fi
exec </dev/null
compose() { docker compose -p "$project" -f compose.yaml "$@"; }
[ "$(compose config --images "$service")" = "$project:current" ] || fail "请检查服务名及镜像名 $project:current"

# 记录实际运行的镜像，防止标签在构建时被改写。
container=$(compose ps --quiet "$service")
old=''
if [ -n "$container" ]; then
  [ "$action" != init ] || fail '当前环境已有运行中的服务，拒绝重新初始化'
  old=$(docker inspect --format '{{.Image}}' "$container")
fi
image_id() { docker image inspect --format '{{.Id}}' "$1"; }
if [ "$action" = rollback ]; then
  next=$(image_id "$project:previous") || fail '当前环境没有可回滚的上一版'
else
  docker build -f "$PWD/Dockerfile" -t "$project:candidate" "$stage"
  next=$(image_id "$project:candidate")
fi
[ -n "$next" ] || fail '未找到目标镜像'

# 宿主机写入随机文件名，实际业务容器读到它后回写一次性回执。校验不会读取业务数据。
probe=$(mktemp "$data_dir/.sishi-probe.XXXXXXXXXXXX") || fail '发布账号不能写入宿主机数据目录'
printf '%s' "$project" > "$probe"
chmod 0644 "$probe"
probe_name=${probe##*/}
verify_running() {
  # 上次容器写完回执后若已退出，回滚时独立验证旧容器。
  rm -f -- "$probe.reply" || return 1
  receipt=$(docker exec "$1" node -e '
    const fs = require("node:fs")
    const [, name, project] = process.argv
    const dir = process.env.DATA_DIR
    const file = dir + "/" + name
    if (!dir || !fs.existsSync(file) || fs.readFileSync(file,"utf8") !== project
      || !fs.statSync(dir+"/sishi.db").isFile()) throw Error("业务容器的数据挂载与宿主机不一致")
    const receipt = require("node:crypto").randomBytes(24).toString("hex")
    fs.writeFileSync(file+".reply",receipt,{flag:"wx",mode:0o644})
    fs.chmodSync(file+".reply",0o644)
    console.log(receipt)
  ' "$probe_name" "$project") || return 1
  [ -s "$data_dir/sishi.db" ] && [ -f "$probe.reply" ] && [ ! -L "$probe.reply" ] &&
    [ -n "$receipt" ] && [ "$(cat "$probe.reply")" = "$receipt" ] || return 1
  rm -f -- "$probe.reply"
}
if [ -n "$container" ]; then
  verify_running "$container" || fail '当前容器与宿主机的数据挂载不一致，已保留原容器'
fi

# 新版临时容器执行初始化或升级前备份。回滚时由当前版本备份，保持对现有库的兼容性。
prepare_image=$next
if [ "$action" = rollback ] && [ -n "$old" ]; then prepare_image=$old; fi
docker tag "$prepare_image" "$project:current"
if ! compose run --rm -T --no-deps --pull never --entrypoint node "$service" server/dist/prepare.js "$project" "$action" "$probe_name"; then
  if [ -n "$old" ]; then docker tag "$old" "$project:current"; fi
  fail '容器挂载、数据库检查或备份失败，未切换服务'
fi

activate() {
  docker tag "$1" "$project:current" || return 1
  # 用即将运行的镜像只读核对挂载库。旧版只有 docs 表，不能接管迁移后的账号库。
  compose run --rm -T --no-deps --pull never --entrypoint node "$service" -e '
    const fs = require("node:fs")
    const file = process.env.DATA_DIR + "/sishi.db"
    if (!fs.existsSync(file)) throw Error("数据库丢失，禁止切换")
    const db = new (require("node:sqlite").DatabaseSync)(file, {readOnly:true})
    const current = Number(db.prepare("PRAGMA user_version").get().user_version)
    db.close()
    const modulePath = "./server/dist/common/relations.js"
    const supported = fs.existsSync(modulePath) ? require(modulePath).schemaVersion : 0
    if (!Number.isInteger(supported) || current > supported) throw Error("镜像不支持现有数据库版本")
  ' schema-check || return 2
  compose up -d --no-deps --force-recreate --no-build --pull never "$service" || return 1
  running=$(compose ps --quiet "$service") || return 1
  [ -n "$running" ] && [ "$(docker inspect --format '{{.Image}}' "$running")" = "$1" ] || return 1
  [ "$(compose port "$service" 3211)" = "127.0.0.1:$port" ] || return 1
  if ! verify_running "$running"; then
    echo '切换后的容器未通过宿主机挂载验证' >&2
    return 1
  fi
  tries=0
  while [ "$tries" -lt 15 ]; do
    if body=$(curl -fs --noproxy '*' --max-time 2 -w '%{http_code}' "http://127.0.0.1:$port/healthz") && [ "$body" = '{"status":"ok"}200' ]; then
      return 0
    fi
    tries=$((tries+1))
    sleep 2
  done
  return 1
}

if activate "$next"; then
  if [ -n "$old" ] && [ "$old" != "$next" ]; then docker tag "$old" "$project:previous"; fi
  echo "应用已就绪  $next"
  exit 0
elif [ "$?" = 2 ]; then
  if [ -n "$old" ]; then docker tag "$old" "$project:current"; fi
  fail '数据库版本检查未通过，未切换服务。请使用兼容镜像或配套的迁移前快照'
fi

echo '版本切换或健康检查失败' >&2
if [ -n "$old" ]; then
  if ! activate "$old"; then
    docker tag "$next" "$project:current"
    compose stop "$service"
    fail '无法安全回滚，已停止服务。请检查数据库版本、发布前快照和服务日志'
  fi
  fail '已恢复原镜像并通过健康检查，未覆盖数据库'
fi
compose stop "$service"
fail '首次部署没有上一版，已停止未就绪的服务'
