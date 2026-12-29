# Joker 好友德扑（网页联机版）

免安装、手机与电脑浏览器直接开玩的经典德州扑克好友房应用，采用**简洁清新手游风**界面与**服务端权威规则引擎**。

## 核心特性

- **好友开房 & 分享链接**：免注册登录，建房自动生成 6 位房间号与专属邀请链接，手机微信/浏览器或电脑点开即玩；支持断线/刷新自动重连恢复座位与手牌。
- **2~9 人自适应牌桌**：默认 9 人桌上限，2 人即可开局（自动启用 2 人单挑盲注规则），人少或人多均自动均匀排布座位。
- **完整可自定义房间规则**：
  - 每人初始本金、初始小盲/大盲金额自由设置
  - **全程固定盲注** / **每 N 轮翻倍升盲** 建房任选
  - 房间游戏总轮数（手数）自定义或“不限轮数”
  - 可选单次行动倒计时（不限时 / 30s / 45s / 60s）
- **经典德州扑克完整规则引擎**：服务端加密随机洗牌、7 选 5 精准牌型比牌（含 A-2-3-4-5 顺子）、多人 All-In 自动拆分主池与边池、平分底池余筹分配、防抓包视角裁剪。
- **破产自动观战 & 房主补码（Rebuy）**：筹码归零玩家自动转入观战席；开启补码时房主可随时在「房主管理」中为其补码并在下一手回归，终局战绩榜按总买入精准核算净盈亏。

---

## 本地运行

需要 Node.js 20+：

```bash
# 1. 安装依赖
npm install

# 2. 构建并启动生产单端口服务（推荐，端口 3000）
npm run build
npm start
```

启动后浏览器访问：`http://localhost:3000`

开发模式（前端热更新 + 后端自动重启）：

```bash
npm run dev
```

运行自动化单元测试与联机集成测试：

```bash
npm test
```

---

## 异地好友公网联机指南

要让异地好友在手机（4G/5G/微信）或电脑上点击链接一起玩，提供以下 **3 种最省心的方式**：

### 方式 A：零服务器快速开黑（Cloudflare Quick Tunnel，10 秒搞定）

1. 在你电脑上运行 `npm run build && npm start`（监听 3000 端口）。
2. 打开另一个终端运行：
   ```bash
   npx cloudflared tunnel --url http://localhost:3000
   ```
   （或直接安装 [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) 后运行 `cloudflared tunnel --url http://localhost:3000`）
3. 终端会输出一个临时公网 HTTPS 地址（如 `https://xxx-xxx.trycloudflare.com`）。
4. 用该地址打开页面建房，点击**「邀请好友」→「一键复制完整邀请文案」**直接发到微信群即可！

### 方式 B：一键免费部署固定公网域名（Render / Zeabur / Railway）

项目已内置 `render.yaml` 与单端口生产服务：

1. 将本项目推送到你的 GitHub 仓库。
2. 打开 [Render](https://render.com)（或 [Zeabur](https://zeabur.com) / [Railway](https://railway.app)）新建 Web Service 并关联仓库：
   - **Build Command**: `npm ci && npm run build`
   - **Start Command**: `npm start`
3. 部署完成后即可获得永久 `https://xxx.onrender.com` 公网链接，随时发给异地好友开桌。

### 方式 C：自有云服务器（Docker 一键部署）

```bash
docker build -t joker-holdem .
docker run -d --name joker-holdem -p 3000:3000 --restart unless-stopped joker-holdem
```

配合 Nginx / Caddy 绑定域名并开启 HTTPS（支持 WebSocket 转发）即可长期稳定运行。
