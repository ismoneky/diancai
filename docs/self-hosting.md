# 给「四时三餐」搭一个家

小程序和管理后台使用同一个 HTTPS 域名。Nginx 终止 TLS，将请求转发至 127.0.0.1 的 3211 端口。单个 NestJS 进程处理微信身份、工作台会话和厨房权限。SQLite、照片原件的压缩版和本机快照保存在服务器的数据目录。用一台 1 核 2 GB 的 Linux 主机起步，在电脑上完成编译。

## 一、先在电脑上跑通

在同时包含 miniapp、admin、server 的仓库根目录执行。以下命令使用 Node.js 22.20.0，最低版本 22.16.0。

~~~sh
nvm use
npm run setup
npm run build
npm start
~~~

- [管理后台](http://127.0.0.1:3211/admin/) 和 [小程序 H5 预览](http://127.0.0.1:3211/) 使用同一个浏览器、协议、主机名和端口，便于共享本机身份。HBuilderX 浏览器预览时，可从「我的资料」打开同源工作台。
- 本机预览默认从空白日记开始，使用 `DEMO=1 npm start` 可以让新账号以「梧桐小院」示例开始。本机预览默认有平台权限，不能把开发服务或 Vite 端口映射到公网。微信小程序默认使用单机日记。需要在开发者工具模拟器中联调本机服务时，留空 HTTPS 地址和云环境，在 miniapp/.env.local 设置 `WX_PREVIEW=0` 后重新编译。
- 修改后台时可另开一个终端运行 `npm run dev:admin`。它与 HBuilderX 分开编译，使用 5189 端口。更新本机 3211 上的后台页面要执行 `npm run build:admin`。
- 正式环境使用单独的数据目录，不会自动导入本机示例或旧微信云数据库。

## 二、准备发布

准备小程序 AppID、AppSecret、能配置 HTTPS 的域名和服务器。先在平台后台确认服务器域名、证书、主体以及适用的备案要求。公网配置中请替换示例域名。微信端把同一个 HTTPS 域名加入 request 与 downloadFile 合法域名。图片上传走 JSON 请求。

复制 miniapp/.env.example 为 miniapp/.env.local。如已有该文件，保留原来的 AppID。这里只填写公开标识与地址，末尾无需斜杠。

~~~dotenv
WX_APPID=填写小程序AppID
VITE_API_ORIGIN=https://food.example.com
VITE_CLOUD_ENV=
~~~

~~~sh
npm test
npm run build:prod
~~~

此命令校验正式配置，生成微信工程 miniapp/dist/build/mp-weixin 和服务端包 `dist/sishi-server.tar.gz`。仅需要更新后台或服务端时执行 `npm run package:server`。服务器只需要第二个文件。包内入口为 `server/dist/main.js`，工作台静态文件在 `public/admin`，`public/static` 只含图片等公开资源。不要上传整个工作区、.env.local、本机数据库、node_modules 或浏览器预览产物。

也可以用 HBuilderX 打开 miniapp/，通过「发行 → 小程序-微信」生成 miniapp/unpackage/dist/build/mp-weixin。修改环境配置后重启编译，检查 project.config.json 的 appid、setting.urlCheck 和实际请求域名。默认自建模式不会打包微信云函数。

## 三、安装服务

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

开放 HTTP 和 HTTPS，管理通道只允许受信任的来源。不要开放 3211、5188 或 5189。浏览器打开 https://food.example.com/admin/ 应看到登录二维码。若站点前面还有代理，需根据该代理的受信任地址配置真实客户端 IP 后再调整限速。

## 四、开通管理员与联调

1. 在微信开发者工具导入正式编译的工程，用自己的微信进入体验版。首次直接打开首页会自动准备「我的小家」。点头像设置昵称，点顶部厨房名可以切换厨房或改名。
2. 进入「我的资料 → 复制我的用户 ID」。把这个以 u 开头的应用内 ID 填入 /etc/sishi/service.env 的 `ADMIN_USER_IDS`。多个账号用英文逗号分开，设置后执行 `sudo systemctl restart sishi.service`。没有任何人会因为第一个进入就获得管理员权限。
3. 在电脑上打开 /admin/，在小程序点头像，选择「扫码登录电脑工作台」，使用小程序内的扫码入口扫描并确认。二维码有效期两分钟，成功后失效。刷新服务会使未完成的二维码失效。电脑端会话有效期 12 小时，小程序令牌有效期 7 天，令牌过期后客户端会重新调用微信登录。
4. 用另一个微信账号通过厨房邀请加入，核对它不能管理别人的厨房。创建人可以在工作台编辑本厨房的食谱和成员，但依然看不到未受邀的专属小聚。平台管理提供账号与厨房摘要，不能由此进入别人的私密小聚。
5. 用没有加入该厨房的账号测试单场请柬。发起人从「请柬」分享，来宾在确认前只能看摘要。由发起人同意后，来宾可点菜并在小聚当天留照片。核对成员列表没有增加，来宾无法查看独立日记，散席后可以从「小聚 → 朋友的邀约」回看。单机体验包仍使用静态请柬，不能跨设备验证。
6. 小程序与服务端需要一起更新。旧版已发出的请柬只有原受邀人能打开，发起人重新打开未结束的小聚并分享即可生成新请柬。确认状态在联网请柬页刷新，不会发送微信订阅消息。
7. 试一次微信点菜、后台查看和导出采购清单、上传并查看照片、退出登录及上述权限场景。上线前按实际服务内容完成微信平台要求的发布配置。

## 五、备份与恢复

启用定时器后，按服务器本地时间每天 03:15 至 03:20 之间执行。后台「数据与账号 → 立即备份」只生成本机快照。本机保留最近 3 份，每份包括由 SQLite 在线备份接口创建并检查的数据库和仍被引用的图片。快照不含登录会话、AppSecret 或备份凭据。

复制期间有人更换或删除照片时，若原文件已找不到且数据库有新提交，服务会丢弃临时副本，重新备份数据库和图片，最多尝试 3 次。若仍无法完成，会报告失败，保留之前的完整快照。遇到持续缺图时请核对数据目录和已备份的文件。

手动备份也建议启动下面的 `sishi-backup.service`，它和正式服务共用 `/etc/sishi/service.env`。查看日志中的备份源目录，确认与服务的 `DATA_DIR` 一致。直接运行 `npm run backup` 不会自动读取 systemd 的环境文件，未指定目录时默认使用应用目录下的 `data/production/`。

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

**恢复演练**　先在新的空目录操作，保留原目录和原数据库的 WAL 文件。选取同一份快照的 sishi.db、covers/、photos/，从本机快照目录复制或用 restic restore 恢复。用 sqlite3 对副本执行 PRAGMA quick_check 并确认返回 ok。停止服务后将三项一起放入空的数据目录，权限归 sishi 用户，替换数据目录时保留旧目录用于回滚。检查 service.env 与 systemd 的写权限，重启后重新登录，核对厨房、菜谱、照片及一次采购导出。备份不含密钥和服务配置，应从单独保存的配置恢复。

## 运行范围

应用按小规模亲友使用设计。一个服务进程共享一份 SQLite 和本地图片，二维码暂存于该进程。不要并行启动多个应用副本。工作台一次读取厨房的菜谱和可见小聚摘要，数据量变大后可增加分页。更换封面时保留历史菜品使用的旧文件，注意磁盘容量。主机以外的费用取决于域名、带宽和异地存储方案。

照片和自定义封面的签名地址最长有效 30 分钟。自建服务每次返回日记或小聚照片前，会复核签发时对应用户的当前权限。撤邀或移出厨房后，该用户的相关地址失效。链接仍可被转发，持有其他获准者有效链接的人也可取图，请勿公开链接或记录图片请求参数。封面仅校验签名和有效期。

实现参考 [Node.js SQLite](https://nodejs.org/api/sqlite.html)、[Nginx 请求限速](https://nginx.org/en/docs/http/ngx_http_limit_req_module.html) 与 [OWASP 会话管理](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)。
