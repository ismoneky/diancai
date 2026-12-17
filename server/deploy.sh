#!/usr/bin/env bash
# 在开发机执行。只发布四时三餐的服务端和管理后台。
set -euo pipefail
cd "$(dirname "$0")"

usage() {
  echo '用法  ./deploy.sh test|prod [--init|--rollback]  或  ./deploy.sh --check'
  echo '仅在首次使用空数据目录时指定 --init。'
  echo '发布和回滚需要 SISHI_HOST（新服务器的 SSH 别名或 user@host）。'
  echo '测试默认 /opt/sishi-test 和 3212，正式默认 /opt/sishi 和 3211。'
}

[[ $# -le 2 ]] || { usage; exit 2; }
case "${1:-}" in
  --check)
    [[ $# == 1 ]] || { usage; exit 2; }
    sh -n deploy/release.sh
    npm test
    npm run package:server
    exit 0
    ;;
  --help|-h) usage; exit 0 ;;
  test)
    project=sishi-test
    directory=${SISHI_TEST_DIR:-/opt/sishi-test}
    data_dir=${SISHI_TEST_DATA_DIR:-/var/lib/sishi-test}
    port=${SISHI_TEST_PORT:-3212}
    ;;
  prod)
    project=sishi
    directory=${SISHI_DIR:-/opt/sishi}
    data_dir=${SISHI_DATA_DIR:-/var/lib/sishi}
    port=${SISHI_PORT:-3211}
    ;;
  *) usage; exit 2 ;;
esac
case "${2:-}" in
  --init) action=init ;;
  --rollback) action=rollback ;;
  '') action=deploy ;;
  *) usage; exit 2 ;;
esac

host=${SISHI_HOST:-}
service=${SISHI_SERVICE:-app}
if [[ "${SISHI_DIR:-/opt/sishi}" == "${SISHI_TEST_DIR:-/opt/sishi-test}" ||
      "${SISHI_DATA_DIR:-/var/lib/sishi}" == "${SISHI_TEST_DATA_DIR:-/var/lib/sishi-test}" ||
      "${SISHI_PORT:-3211}" == "${SISHI_TEST_PORT:-3212}" ]]; then
  echo '测试和正式环境需要不同的目录和宿主机端口' >&2
  exit 2
fi
# SSH 只接收独立的目标参数，远端命令中的参数不允许 shell 元字符。
if ! [[ "$host" =~ ^([a-zA-Z0-9_][a-zA-Z0-9_.-]*@)?[a-zA-Z0-9_][a-zA-Z0-9_.-]*$ &&
        "$directory" =~ ^/[a-zA-Z0-9_][a-zA-Z0-9_./-]*$ && "$directory" != *..* &&
        "$data_dir" =~ ^/[a-zA-Z0-9_][a-zA-Z0-9_./-]*$ && "$data_dir" != *..* &&
        "$service" =~ ^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$ &&
        "$port" =~ ^[1-9][0-9]{0,4}$ && "$port" -le 65535 ]]; then
  usage >&2
  exit 2
fi

remote=$(cat deploy/release.sh)
input=/dev/null
if [[ "$action" != rollback ]]; then
  npm run package:server
  input=release/sishi-server.tar.gz
fi
printf '四时三餐  %s  %s  %s  %s\n' "$1" "$action" "$host" "$directory"
# 单次 SSH 传输。远端 shell 执行固定发布流程，标准输入只传压缩包。
ssh -T -o StrictHostKeyChecking=yes -o ForwardAgent=no "$host" "
  cd '$directory' || exit 1
  action='$action'
  project='$project'
  data_dir='$data_dir'
  service='$service'
  port='$port'
  $remote
" < "$input"
