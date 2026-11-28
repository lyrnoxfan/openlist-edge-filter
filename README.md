<div align="center">

# openlist-edge-filter

**为 OpenList 提供边缘侧的配置脱敏与静态目录加固**

![JavaScript](https://img.shields.io/badge/JavaScript-ES%20Modules-F7DF1E?logo=javascript&logoColor=black)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)

</div>

## 简介

`openlist-edge-filter` 是一个运行在 **Cloudflare Workers** 上的轻量边缘过滤层，通常部署在 Cloudflare Tunnel 之前的 OpenList 实例前端。在缺少 nginx 等可编程反向代理的场景下，它以极小的开销完成两件事：对 `/api/public/settings` 的公开响应做字段脱敏（F11），以及对静态资源目录请求直接返回 404（F12）。

它本身不存储任何数据，只是一个无状态的请求/响应处理器——放行正常请求，仅在上游返回后按需裁剪 JSON，或对目录探测提前拦截。

## ✨ 功能特性

- **F11 · 公开配置脱敏**：对 `/api/public/settings` 的成功 JSON 响应，删除 `version`、`ocr_api`、`allow_mounted` 以及所有 `sso_*` 字段。移除版本号可减少基于 Nday 的指纹匹配依据；这些键在前端均按可选值读取，删除后仅回退为默认显示，不影响文件浏览。
- **F12 · 静态目录加固**：对 `/assets/`、`/static/`、`/images/`、`/streamer/` 下的目录请求（含目录本身及以 `/` 结尾的路径）直接返回 `404`，避免上游 Go `http.FileServer` 暴露构建产物文件清单；文件本身的请求原样放行。
- **无状态、低开销**：仅在命中上述路径时介入，其余请求透传。
- **失败即放行**：JSON 解析失败时原样返回上游响应，不阻断正常请求。
- **自动部署**：推送到 `main` 即通过 GitHub Actions 自动发布到 Cloudflare。

## 🧱 技术栈 / 架构

- **语言**：JavaScript（ES Modules，`export default { fetch }` 形式）
- **运行时**：Cloudflare Workers
- **配置 / 部署**：Wrangler（`wrangler.toml`）
- **CI**：GitHub Actions（`cloudflare/wrangler-action`）

请求流程：客户端 → Cloudflare Worker（本仓库）→ 命中规则则处理，否则 `fetch(request)` 透传 → 源站（Tunnel）→ OpenList。Worker 内发往同域名的 `fetch` 不会再次触发 Worker 路由，不会循环。

## 🚀 快速开始 / 部署

前置条件：Node.js 与 npm、一个 Cloudflare 账号，以及已指向 OpenList 源站的 Cloudflare 环境。

```bash
# 1. 安装 Wrangler（也可直接用 npx wrangler）
npm install -g wrangler

# 2. 登录 Cloudflare
wrangler login

# 3. 按需修改 wrangler.toml（见下方配置说明）
#    本地预览
wrangler dev

# 4. 发布
wrangler deploy
```

`wrangler.toml` 关键配置：

| 字段 | 说明 |
| --- | --- |
| `name` | Worker 名称，默认为 `openlist-edge-filter` |
| `main` | 入口文件，`worker.js` |
| `compatibility_date` | Workers 运行时兼容日期 |

**通过 GitHub Actions 自动部署**：在仓库 Secrets 中配置 `CLOUDFLARE_API_TOKEN` 与 `CLOUDFLARE_ACCOUNT_ID`。当 `worker.js`、`wrangler.toml` 或部署工作流变更并推送到 `main` 时，`.github/workflows/deploy.yml` 会自动执行 `wrangler deploy`；也可在 Actions 页面手动触发（`workflow_dispatch`）。

## 📂 目录结构

```
.
├── worker.js              # Worker 入口：F11 / F12 过滤逻辑
├── wrangler.toml          # Wrangler 配置（名称 / 入口 / 兼容日期）
└── .github/
    └── workflows/
        └── deploy.yml     # 推送到 main 自动部署到 Cloudflare
```

## 📄 许可 / 致谢

本仓库当前未包含 `LICENSE` 文件，亦未声明许可证。使用、分发或再发布前请与仓库维护者确认授权方式。

---

> `openlist-edge-filter` 是面向 OpenList 的边缘配套组件，与 OpenList 项目本身无隶属关系。
