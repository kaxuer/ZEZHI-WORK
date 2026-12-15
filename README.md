# Aether Jewels — Luxury Jewelry Collectibles Website

高端珠宝收藏品展示与售卖网站（中英双语）

## 品牌定位
- **品牌名**：Aether Jewels
- **目标市场**：欧美收藏家与鉴赏家
- **风格**：极简奢华（黑金白配色 + 大图 + 优雅衬线字体）
- **语言**：中英文一键切换

## 功能清单

### 前台
- 首页 Hero + 精选作品 + 品牌故事预览
- 收藏页：分类筛选（戒指 / 项链 / 耳饰 / 手镯 / 其他）
- 作品详情页：大图、材质、产地、年代、成色、描述
- 咨询清单（类似购物车，适合高价值收藏品）
- 联系页：作品咨询、私人鉴赏与保留订金
- 保留订金：已标价作品为美元标价的 10%。银行卡走 Stripe 测试结账；USDT 在配置收款地址后给出转账说明。订金不完成交易，未获渠道确认前不会显示为已支付。
- 完整中英双语切换（记住用户选择）

### 藏品管理
- 网站不提供公开的浏览器管理后台；藏品只通过受 Google 账号保护的 Drive 同步文件夹管理。
- 新增或更新图片、视频和 `info.json` 后，由本机同步程序提交到 GitHub，再自动更新网站数据。
- 网站访客的浏览器无法新增或删除网站藏品；商品数据以仓库中的 `data/products.json` 为准。

## 如何使用

1. 本地直接打开 HTML 可检查静态页面；无扩展名站内路由和商品详情页请在 Cloudflare Pages 预览或线上验证。
2. 在线藏品通过 Google Drive 自动上架流程更新，详见下方说明。

## 网站访问统计（Plausible）

网站使用 Plausible 统计公开页面浏览量，并在有效商品详情页记录 `Product View` 事件，包含商品 ID、英文名称和分类。`file://` 本地预览及非配置域名不会发送统计数据。

启用前：

1. 在 Plausible 中创建站点，站点域名填写 `zezhi.work`（不要包含协议或路径）。
2. 根域名 `zezhi.work` 与子域名 `www.zezhi.work` 均会发送统计，事件统一归到 Plausible 的 `zezhi.work` 站点。
3. 发布网站后，在 Plausible 中为 `Product View` 创建自定义事件目标，即可查看商品浏览统计；可按 `product_id`、`product_name` 和 `category` 区分。
4. 在启用统计前，确保网站隐私说明已披露所使用的统计服务。

当前已将 `PLAUSIBLE_DOMAIN` 配置为 `zezhi.work`。统计脚本只会在该域名及其子域名下加载；其他域名和本地预览不会发送数据。无需在代码中放置 API 密钥。

## Google Drive 照片自动上架

电脑端 Google Drive 同步到本机后，可由 `tools/sync-drive-products.mjs` 将新商品同步到 `collection/`，生成商品数据并推送到 GitHub；GitHub Actions 随后构建商品数据，Cloudflare Pages 自动部署。

- 默认监视目录：当前 Windows 用户桌面上的 `同步网站资料` 文件夹；可用环境变量 `DRIVE_PRODUCTS_DIR` 指定其他目录。
- **每件商品单独建一个子文件夹**，把该商品的照片放进去。可以直接建在同步目录下并在名称中写类别（如 `项链-绿色吊坠`），也可以先建 `项链`、`吊坠`、`戒指` 等分类文件夹，再在分类文件夹内为每件商品各建一个子文件夹。分类文件夹里直接放的照片不会单独上架，避免把分类目录误识别为商品。
- 媒体会按 Drive 商品文件夹同步：只有在源文件夹中仍有媒体并完成稳定检查后，网站才会清理不再存在于源文件夹中的旧照片/视频；文件夹清空期间网站旧媒体会暂时保留。源 `info.json` 不存在时保留已发布资料，有新的 `info.json` 时再同步更新。
- 可在商品文件夹中添加 `info.json` 覆盖名称、分类、价格和描述；也可用 `"cover":"照片文件名.jpg"` 指定封面。未填写的字段会根据文件夹名补充中英文名称、分类、品牌、宝石、宝石克拉重量与整件克重（分开记录）、金属成色、已识别的产地和年代；生成的说明会注明这些信息来自文件夹名、未经独立核实。系统不会据此猜测未标出的产地、确切年代、成色或价格。
- 在电脑上启动监视器：`node tools/sync-drive-products.mjs`。仅同步一次：`node tools/sync-drive-products.mjs --once`。首次启动前需先提交并推送当前仓库更改；运行期间电脑和网络需保持可用，且 GitHub 推送凭据有效。
- 自动发布只会在商品文件稳定若干次检查后进行；后台日志保存在 `%LOCALAPPDATA%\AetherJewels\drive-sync.log`。若仓库有未提交更改，脚本会停止发布并记录错误；远端 Git 操作有超时限制，失败后会在后续检查时重试。

## 搜索引擎收录

根目录提供 `robots.txt` 和 `sitemap.xml`，供搜索引擎发现公开页面和商品详情页。每次商品数据构建都会根据 `collection/` 下的商品目录自动更新 sitemap。发布后可将 `https://zezhi.work/sitemap.xml` 提交到 Google Search Console 等站长工具。
商品详情页会同时生成在 `product/<商品ID>/index.html`，使用 `/product/<商品ID>/` 作为规范地址，并预置商品专属标题、描述、主图及 Open Graph 分享信息；新增或删除商品后由构建流程同步生成或清理页面。
商品列表、站内导航和站点地图均使用 Cloudflare Pages 的无扩展名地址；本地直接以 `file://` 打开时不模拟这些线上路由。

## 技术说明

- 纯前端实现（HTML + CSS + JavaScript）
- 无框架依赖，加载极快
- 商品图片、视频和资料由私有 Google Drive 文件夹同步发布，不通过访客浏览器的 localStorage 管理
- 响应式设计，手机与桌面完美适配

## 上线建议（真实运营）

当前为完整可演示版本。正式上线建议：

1. **后端**：Node.js + Express / NestJS 或 Next.js
2. **数据库**：MongoDB / PostgreSQL 存储商品
3. **图片存储**：Cloudinary / AWS S3 / 阿里云 OSS
4. **支付**：见下方「咨询、鉴赏与订金」。银行卡为 Stripe，数字资产为 USDT。第三方托管仅书面安排，网站不代收。
5. **邮件通知**：Resend / SendGrid 处理询盘
6. **CMS 备选**：Strapi / Sanity / Shopify（如果走电商）
7. **域名与托管**：Vercel / Netlify / Cloudflare Pages

## 文件结构

```
aether-jewels/
├── index.html            # 首页
├── collection.html       # 收藏列表
├── product.html          # 作品详情
├── product/<商品ID>/     # 构建生成的商品详情页
├── about.html            # 关于我们
├── contact.html          # 联系咨询
├── privacy.html          # 隐私政策（中英双语）
├── terms.html            # 服务条款（中英双语）
├── favicon.svg           # 网站图标
├── robots.txt / sitemap.xml
├── css/style.css         # 全站样式
├── js/app.js             # 核心逻辑（i18n + 商品 + 咨询清单）
├── data/products.json    # 商品数据（由脚本自动生成）
├── collection/           # 每件藏品一个文件夹（照片、视频、info.json）
├── tools/                # 构建与 Drive 同步脚本及测试
├── .github/workflows/    # GitHub Actions：自动生成商品数据
└── README.md / README-video.md
```

## 咨询、鉴赏与订金

从作品页可以发起咨询、私人鉴赏或保留订金。咨询清单中的「申请私人鉴赏」会把已选作品带到联系页。价格面议的作品不能在线支付订金。

本地预览付款与表单接口：

```
INQUIRY_DELIVERY=dry-run node tools/dev-server.mjs
```

然后打开 `http://127.0.0.1:4173`。`dry-run` 只在本机记录请求，不会把邮件发给工作室，也不会把订金标成已支付。

Cloudflare Pages 会使用 `functions/api/[[path]].js`。上线前在 Pages 环境变量中设置下列名称（不要把真实密钥写入仓库）：

| 变量 | 作用 | 未设置时 |
| --- | --- | --- |
| `WEB3FORMS_ACCESS_KEY` | 把咨询、鉴赏和订金请求寄到工作室邮箱。联系页里已有的公开 access key 可填入此变量。 | 接口接受请求但不发信 |
| `STRIPE_SECRET_KEY` | Stripe **测试**密钥，须以 `sk_test_` 开头，用于创建银行卡订金结账并在返回页核对 `payment_status`。 | 银行卡通道不可用 |
| `STRIPE_WEBHOOK_SECRET` | 校验 Stripe `checkout.session.completed` 签名。 | 结账可以开始，异步回调无法确认 |
| `USDT_NETWORK` | `TRC20`、`ERC20` 或 `BEP20` | USDT 通道不可用 |
| `USDT_RECEIVE_ADDRESS` | 与网络匹配的收款地址 | USDT 通道不可用 |

`STRIPE_ALLOW_LIVE=true` 才会接受 `sk_live_` 密钥。默认拒绝正式密钥，避免未准备好时真实扣款。

条款中提到的第三方托管没有服务商、账户或接口，网站不提供托管支付。PayPal 与银行转账未出现在代码或配置中。

## 法律页面

`privacy.html`（隐私政策）与 `terms.html`（服务条款）为中英双语，内容依据网站当前实际使用的服务编写：Web3Forms、Plausible、Cloudflare、Google Fonts 以及 Unsplash 图片。若以后增加或更换这些服务，请同步修改隐私政策。

## 自定义

- 修改品牌名：全局搜索 `Aether` / `AETHER`
- 修改藏品：在私有 Drive 同步目录中更新商品文件夹或 `info.json`
- 颜色调整：`css/style.css` 顶部 CSS 变量

---

设计与开发完成。页面高端大气，符合欧美奢侈品审美，同时完整支持中文。  
如需对接真实后端、支付或进一步定制，随时告诉我。