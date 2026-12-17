# 给「四时三餐」搭一个家

用一台 2 核 2 GB 的 Linux 主机运行测试和正式环境，在开发机完成编译。每个环境各跑一个 NestJS 进程，使用自己的 SQLite 保存业务数据和登录会话。扫码登录的待确认记录只在对应进程中保留两分钟，重启后可刷新二维码。当前无需安装 Redis。

## 一、先在电脑上跑通

单独运行后端时，在 `server/` 里执行 `npm ci` 和 `npm run start:dev`。要在同一端口联调工作台和 H5，可从仓库根目录依次运行以下命令。使用 Node.js 22.20.0，最低版本 22.16.0。

~~~sh
nvm use
npm --prefix admin ci
npm --prefix admin run build
npm --prefix miniapp ci
npm --prefix miniapp run build:h5
npm --prefix server ci
npm --prefix server start
~~~

- [管理后台](http://127.0.0.1:3211/admin/) 和 [小程序 H5 预览](http://127.0.0.1:3211/) 使用同一个浏览器、协议、主机名和端口，便于共享本机身份。本机预览默认有平台权限，不能把开发服务或 Vite 端口映射到公网。
- 开发工作台时，在 `admin/` 执行 `npm run dev`。H5 热更新在 `miniapp/` 执行 `npm run dev:h5`。微信开发者工具联调本机时，留空两个接口地址和云环境，在 `miniapp/.env.local` 设置 `WX_PREVIEW=0` 后重新编译。
- 正式环境使用单独的数据目录，不会自动导入本机示例或旧微信云数据库。

## 二、准备发布

测试和正式共用一台主机。将两个域名解析到该主机，按实际情况配置证书，并在微信后台把两个 HTTPS 地址加入 request 和 downloadFile 合法域名。图片上传走 JSON 请求。仓库中的 [Nginx 示例](../deploy/nginx.conf)用[域名映射](https://nginx.org/en/docs/http/ngx_http_map_module.html)分别转发到两个本机端口，示例证书需要覆盖两个域名。域名、证书、备案和微信后台配置需要在发布前核对。

| 项目 | 测试 | 正式 |
| --- | --- | --- |
| 微信版本 | 开发版、体验版 | 正式版 |
| 接口和工作台 | `https://test.sishisancan.top` | `https://api.sishisancan.top` |
| 服务器部署目录 | `/opt/sishi-test` | `/opt/sishi` |
| Compose 项目名 | `sishi-test` | `sishi` |
| Compose 服务镜像 | `sishi-test:current` | `sishi:current` |
| 端口映射 | `127.0.0.1:3212:3211` | `127.0.0.1:3211:3211` |
| 宿主机数据目录默认值 | `/var/lib/sishi-test` | `/var/lib/sishi` |
| 容器内 `DATA_DIR` | `/var/lib/sishi` | `/var/lib/sishi` |
| 容器内 `APP_ENV` | `test` | `production` |
| 目录标记 `.sishi-environment` | `sishi-test` | `sishi` |

在 `miniapp/.env.local` 中填写 `WX_APPID`，清空 `VITE_CLOUD_ENV`。进入 `miniapp/` 运行 `npm run build:prod`，命令会读取 [miniapp/.env.hosted](../../miniapp/.env.hosted) 的两个公开地址。需要覆盖默认域名时可使用 `miniapp/.env.hosted.local`。使用 HBuilderX 发行联网包时，将两个地址一起填入 `miniapp/.env.local` 并重启编译。

~~~dotenv
VITE_API_ORIGIN=https://api.sishisancan.top
VITE_TEST_API_ORIGIN=https://test.sishisancan.top
~~~

微信包通过 [getAccountInfoSync 的 envVersion](https://indonesia.tencentcloud.com/zh/document/product/1219/68013) 选择接口。微信体验版转正式版时无需换包。无法识别版本时会停止请求，断网时只读当前环境的缓存。两个环境的请柬、厨房和相册相互独立，线上联调请使用同一环境的账号和工作台。

命令行微信工程位于 `miniapp/dist/build/mp-weixin`，HBuilderX 的「发行 → 小程序-微信」产物位于 `miniapp/unpackage/dist/build/mp-weixin`。微信工程需单独上传。只想体验单机版时，在 `.env.local` 里留空两个地址和云环境，用 `npm run build:mp-weixin` 或 HBuilderX 编译。

## 三、发布服务

### Docker 发布脚本

在服务器上为两个环境分别准备上表中的目录，放好自己维护的 `Dockerfile`、`compose.yaml` 和环境配置。发布账号需要目录写权限、已核对的 SSH 主机指纹，能执行 Docker Compose、tar、curl 和 flock。脚本只上传 `server/release/sishi-server.tar.gz`，不会改写容器配置。

- Docker 构建目录是解压后的服务端包。镜像以包根目录为工作目录，使用 Node.js 22.16+，执行 `npm ci --omit=dev` 安装依赖，启动命令为 `node server/dist/main.js --production`。工作台静态文件在 `public/admin`。
- 两套服务名都默认 `app`。脚本分别指定 [Compose 项目名](https://docs.docker.com/compose/how-tos/project-name/)，每个环境保留一个应用实例。重启策略在 Compose 中配置。
- 两套容器均设置 `PORT=3211`、`SISHI_BIND=0.0.0.0`、`DATA_DIR=/var/lib/sishi`、`NODE_ENV=production`。按表分别注入 `APP_ENV`。从服务器注入 `WX_APPID` 和 `WX_APP_SECRET`，分别配置 `ADMIN_USER_IDS`。请勿把 AppSecret 写入小程序或镜像。
- 先在宿主机的本地磁盘上建好两个独立目录。容器运行账号要能读写数据库和附件。SSH 发布账号要能在相应目录创建、读取和清理校验文件，建议使用与容器进程相同的 UID。不要开放全员写权限。
- 将对应的宿主机目录整体[绑定挂载](https://docs.docker.com/engine/storage/bind-mounts/)到容器内的 `DATA_DIR`。建议采用 [Compose 长语法](https://github.com/compose-spec/compose-spec/blob/main/spec.md#volumes)，设置 `bind.create_host_path: false`，防止拼错路径时自动创建目录。使用本地持久命名卷时，发布账号也需要能访问该卷在宿主机上的实际目录，并把下面的数据目录变量指向它。
- 数据目录包含 `sishi.db`、SQLite 的 `-wal` 和 `-shm` 文件、环境标记、头像、封面、照片和最近三份快照。请勿单独挂载数据库文件、在数据目录中套其他挂载或用符号链接转移附件。

在开发机的 `server/` 目录执行。首次发布前先在 `admin/` 和 `server/` 分别执行 `npm ci`，保留 `miniapp/static/` 及字体许可。将 `sishi-new` 换成新服务器的 SSH 别名或 `user@host`。测试通过后再发布正式版。两个命令分别编译当前工作区，请确认使用同一份已验证的代码。

~~~sh
./deploy.sh --check           # 本地测试和打包，不连接服务器
export SISHI_HOST=sishi-new
./deploy.sh test --init       # 仅首次使用空的测试目录时执行
./deploy.sh test              # 后续更新测试环境
./deploy.sh prod --init       # 测试验证后，仅首次使用空的正式目录时执行
./deploy.sh prod              # 后续更新正式环境
~~~

在开发机设置 `SISHI_TEST_DATA_DIR` 或 `SISHI_DATA_DIR` 可覆盖测试或正式环境的宿主机数据目录。该路径必须与服务器的实际挂载来源相符。发布和回滚必须指定目标。可通过 `SISHI_TEST_DIR`、`SISHI_TEST_PORT` 覆盖测试部署目录和宿主机端口，通过 `SISHI_DIR`、`SISHI_PORT` 覆盖正式部署目录和宿主机端口。两边的服务名可用 `SISHI_SERVICE` 统一指定。更改端口时同步修改 Compose 和 Nginx。

**首次建库**　只有 `--init` 允许在空目录写入环境标记并建库，已运行服务和已有数据都会阻止初始化。建库成功后如果应用启动失败，修正配置再运行普通发布即可。若原本有数据却找不到库，保留旧容器和目录，核对实际挂载或从完整快照恢复，切勿用 `--init` 修复。

**核对存储**　发布脚本从宿主机写入随机校验文件。[Compose 临时容器](https://docs.docker.com/reference/cli/docker/compose/run/) 必须能读到它并核对环境。更新和回滚时先备份原库与图片。切换前的现有容器和切换后的新容器分别回写一次性校验值，宿主机核对内容后清理临时文件。现有容器核对失败时保留原容器，先排查其中是否有尚未迁出的数据。

**重启与恢复**　常驻容器的启动不依赖发布脚本，仍会核对可写挂载、目录标记、数据库和平台记录。只有经核实的旧库缺少目录标记时，才在停服并保留完整备份后按上表补回原环境的标记文件。旧库首次启动会在库内补记环境。已带库内标记的数据要与目录标记同时匹配。运行期间丢失或替换数据库、改错环境标记会使 `/healthz` 和业务接口返回 503，恢复正确数据后重启服务。

构建或备份失败会在切换前中止。脚本只[重新创建目标服务](https://docs.docker.com/reference/cli/docker/compose/up/)，切换期间会短暂中断。脚本核对运行镜像和[端口映射](https://docs.docker.com/reference/cli/docker/compose/port/)，再对目标端口的 `GET /healthz` 最多检查 15 次。挂载、环境和数据库检查通过时返回 200 和 `{"status":"ok"}`，否则返回 503。此检查无需登录，也不验证微信凭据和外部 HTTPS。

服务首次启动会自动迁移旧库，保留原有用户 ID、厨房和小聚关系。升级前请把完整快照另存到轮换目录以外。库内包含用户的微信标识和资料。更新已有 Nginx 配置时，按[示例](../deploy/nginx.conf)将 `/avatars/` 转给服务端验签。

手动回滚用 `./deploy.sh test --rollback` 或 `./deploy.sh prod --rollback`。切换前脚本会检查目标镜像能否读取当前数据库。升级后若健康检查失败，脚本会尝试切回兼容的上一版。首次部署失败或无法安全回滚时会停止服务。回滚不覆盖数据。要恢复到迁移前的旧版，需先保留当前数据，再按下方恢复演练使用配套的旧快照，留意快照之后的变更。

Docker 部署跳过下面的 systemd 安装步骤，按实际证书路径配置 Nginx。发布前的备份不能替代定时备份。手动备份时，在测试目录执行 `docker compose -p sishi-test exec -T app node server/dist/backup.js`，在正式目录将项目名改为 `sishi`。

### 直接安装到主机（可选）

示例假设服务器为带 systemd 的 Linux，已经安装 Nginx、tar、npm 和 Node.js，/usr/bin/node 的版本满足要求。将部署包传到 /tmp/sishi-server.tar.gz。以下是第一次部署时由有管理权限的用户执行的命令。

~~~sh
node --version
command -v node
sudo useradd --system --user-group --home-dir /var/lib/sishi --shell /usr/sbin/nologin sishi
sudo install -d -m 0755 /opt/sishi
sudo install -d -m 0750 -g sishi /etc/sishi
sudo install -d -m 0700 -o sishi -g sishi /var/lib/sishi
sudo tar -xzf /tmp/sishi-server.tar.gz --no-same-owner -C /opt/sishi
cd /opt/sishi
sudo npm ci --omit=dev --no-audit --no-fund
sudo install -m 0600 server/.env.example /etc/sishi/service.env
sudoedit /etc/sishi/service.env
~~~

在 service.env 里填相同的 `WX_APPID` 以及仅留在服务器上的 `WX_APP_SECRET`。保留 NODE_ENV=production、DATA_DIR=/var/lib/sishi 和 PORT=3211。首次登录前可以让 `ADMIN_USER_IDS` 为空。正式服务缺少微信配置会拒绝启动。如果 Node 路径不同，同步修改服务单元里的 ExecStart 和备份脚本的 PATH。

~~~sh
sudo install -m 0644 deploy/sishi.service /etc/systemd/system/
sudo install -m 0644 deploy/sishi-backup.service deploy/sishi-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now sishi.service
sudo systemctl status sishi.service
curl -H 'Content-Type: application/json' -H 'X-Sishi: web' -d '{}' http://127.0.0.1:3211/api/auth/info
~~~

接口应返回 local 为 false、loggedIn 为 false。服务只监听回环地址。将签发好的证书放到合适位置，按实际域名与路径修改 Nginx 示例。配置包含请求限速，照片路由必须由应用校验签名。不要给数据库、备份或密钥目录配置静态访问。

~~~sh
sudo install -m 0644 deploy/nginx.conf /etc/nginx/conf.d/sishi.conf
sudoedit /etc/nginx/conf.d/sishi.conf
sudo nginx -t
sudo systemctl reload nginx
~~~

开放 HTTP 和 HTTPS，管理通道只允许受信任的来源。不要开放 3211、3212、5188 或 5189。浏览器打开对应域名的 `/admin/` 应看到登录二维码。若站点前面还有代理，需根据该代理的受信任地址配置真实客户端 IP 后再调整限速。

## 四、开通管理员与联调

1. 在微信开发者工具导入正式编译的工程，用自己的微信进入体验版。首次直接打开首页会自动准备「我的小家」。点头像设置昵称，点顶部厨房名可以切换厨房或改名。
2. 进入「我的资料 → 复制我的用户 ID」。把这个以 u 开头的应用内 ID 填入对应环境的 `ADMIN_USER_IDS`。多个账号用英文逗号分开。Docker 部署更新该环境的配置后重新创建对应容器。使用 systemd 时更新 `/etc/sishi/service.env` 并执行 `sudo systemctl restart sishi.service`。第一个进入的账号不会自动获得管理员权限。
3. 在电脑上打开 /admin/，在小程序点头像，选择「扫码登录电脑工作台」，使用小程序内的扫码入口扫描并确认。二维码有效期两分钟，成功后失效。刷新服务会使未完成的二维码失效。电脑端会话有效期 12 小时，小程序令牌有效期 7 天，令牌过期后客户端会重新调用微信登录。
4. 用另一个微信账号通过厨房邀请加入，核对它不能管理别人的厨房。创建人可以在工作台编辑本厨房的食谱和成员，但依然看不到未受邀的专属小聚。平台管理提供账号与厨房摘要，不能由此进入别人的私密小聚。
5. 用没有加入该厨房的账号测试单场请柬。发起人从「请柬」分享，来宾在确认前只能看摘要。由发起人同意后，来宾可点菜并在小聚当天留照片。核对成员列表没有增加，来宾无法查看独立日记，散席后可以从「小聚 → 朋友的邀约」回看。单机体验包仍使用静态请柬，不能跨设备验证。
6. 小程序与服务端需要一起更新。旧版已发出的请柬只有原受邀人能打开，发起人重新打开未结束的小聚并分享即可生成新请柬。确认状态在联网请柬页刷新，不会发送微信订阅消息。
7. 试一次微信点菜、后台查看和导出采购清单、上传并查看照片、退出登录及上述权限场景。上线前按实际服务内容完成微信平台要求的发布配置。

## 五、备份与恢复

启用定时器后，按服务器本地时间每天 03:15 至 03:20 之间执行。后台「数据与账号 → 立即备份」只生成本机快照。本机保留最近 3 份，每份包括由 SQLite 在线备份接口创建并检查的数据库和仍被引用的图片。快照不含登录会话、AppSecret 或备份凭据。

复制期间有人更换或删除照片时，若原文件已找不到且数据库有新提交，服务会丢弃临时副本，重新备份数据库和图片，最多尝试 3 次。若仍无法完成，会报告失败，保留之前的完整快照。遇到持续缺图时请核对数据目录和已备份的文件。

手动备份也建议启动下面的 `sishi-backup.service`，它和正式服务共用 `/etc/sishi/service.env`。查看日志中的备份源目录，确认与服务的 `DATA_DIR` 一致。在后端目录直接运行 `npm run backup` 不会自动读取 systemd 的环境文件，未指定目录时默认使用后端项目目录下的 `data/production/`。

~~~sh
sudo systemctl enable --now sishi-backup.timer
sudo systemctl start sishi-backup.service
sudo journalctl -u sishi-backup.service -n 30
sudo systemctl list-timers sishi-backup.timer
~~~

**异地备份需要另配仓库。** 未配置时只会在本机保存，服务器磁盘损坏时仍可能丢失。若有支持 restic 的远端存储，安装 restic 并参考[仓库初始化文档](https://restic.readthedocs.io/en/stable/030_preparing_a_new_repo.html)准备专用仓库。以下示例使用 S3 兼容存储。

~~~sh
sudo install -m 0600 deploy/offsite.env.example /etc/sishi/offsite.env
sudoedit /etc/sishi/offsite.env
sudo install -m 0640 -g sishi /dev/null /etc/sishi/restic-password
sudoedit /etc/sishi/restic-password
~~~

将实际仓库、访问凭据和密码文件路径填入 offsite.env。密码文件仅写入仓库密码，务必在其他安全位置保存一份。下面第一条仅在初始化全新空仓库时执行一次。已有仓库先用 snapshots 检查，不要重新初始化。

~~~sh
sudo systemd-run --wait --pipe --uid=sishi --property=EnvironmentFile=/etc/sishi/offsite.env restic --no-cache init
sudo systemctl start sishi-backup.service
sudo journalctl -u sishi-backup.service -n 30
sudo systemd-run --wait --pipe --uid=sishi --property=EnvironmentFile=/etc/sishi/offsite.env restic --no-cache snapshots
~~~

定时任务在远端备份成功后才记录最后成功时间。没有自动清理远端历史，需结合存储价格和保留周期自行设置。定期检查磁盘、本机快照、远端仓库和失败日志。更新服务端前先生成快照。部署新版本时保留 /etc/sishi 和 /var/lib/sishi，替换应用代码、重新安装生产依赖并重启服务。

**恢复演练**　先在新的空目录操作，保留原目录和原数据库的 WAL 文件。选取同一份快照的 `sishi.db`、`covers/`、`photos/`、`avatars/`（旧快照可能没有头像目录），从本机快照目录复制或用 restic restore 恢复。用 sqlite3 对副本执行 PRAGMA quick_check 并确认返回 ok。停止服务后将快照内容一起放入空的数据目录，权限归 sishi 用户，替换数据目录时保留旧目录用于回滚。Docker 快照还要复制隐藏文件 `.sishi-environment`，旧快照缺少标记时先核实原环境。检查 service.env 与 systemd 的写权限，重启后重新登录，核对头像、厨房、菜谱、照片及一次采购导出。备份不含密钥和服务配置，应从单独保存的配置恢复。

## 运行范围

应用按小规模亲友使用设计。一个服务进程共享一份 SQLite 和本地图片，二维码暂存于该进程。不要并行启动多个应用副本。工作台一次读取厨房的菜谱和可见小聚摘要，数据量变大后可增加分页。更换封面时保留历史菜品使用的旧文件，注意磁盘容量。主机以外的费用取决于域名、带宽和异地存储方案。

照片和自定义封面的签名地址最长有效 30 分钟。自建服务每次返回日记或小聚照片前，会复核签发时对应用户的当前权限。撤邀或移出厨房后，该用户的相关地址失效。链接仍可被转发，持有其他获准者有效链接的人也可取图，请勿公开链接或记录图片请求参数。封面仅校验签名和有效期。

实现参考 [Node.js SQLite](https://nodejs.org/api/sqlite.html)、[Nginx 请求限速](https://nginx.org/en/docs/http/ngx_http_limit_req_module.html) 与 [OWASP 会话管理](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)。
