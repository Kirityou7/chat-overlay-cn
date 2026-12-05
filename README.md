# LAPLACE Chat Overlay

简体中文 | [English](README-en.md)

LAPLACE Chat Overlay 是一款用于哔哩哔哩直播的透明弹幕悬浮窗，基于 Electron、React 和 TypeScript 开发。应用通过 LAPLACE Event Bridge 实时显示弹幕、直播互动和观众数据。

<p>
  <img src="screenshots/hero.png" width="400" alt="悬浮窗显示直播间弹幕、醒目留言和礼物">
  <img src="screenshots/settings.png" width="400" alt="打开设置面板时的弹幕悬浮窗">
</p>

## 功能

- **透明悬浮窗**可叠加在直播画面或其他窗口上。
- **窗口置顶**让悬浮窗显示在其他窗口上方。
- **鼠标穿透**让你可以点击悬浮窗下方的应用。
- **实时弹幕**展示聊天消息、观众互动和特殊事件。
- **在线人数**实时更新，并以动画显示数字变化。
- **本地设置**会自动保存，下次启动时恢复。

## 下载

### 稳定版

从上游项目的 GitHub Releases 下载最新稳定版。[下载稳定版](https://github.com/laplace-live/chat-overlay/releases/latest)

> [!IMPORTANT]
> macOS 安装包经过签名和公证，Windows 安装程序经过签名。请从可信来源下载安装包。如果系统提示应用来源不明且未签名，请删除它并在项目的 Discord 中反馈。

- **macOS** 使用适用于 Apple 芯片的 `*.darwin-arm64-*.zip`。
- **Windows** 使用适用于 64 位系统的 `*.Setup.exe` 安装程序。
- **Linux** 支持多数发行版，按需选择 `*.rpm` 或 `*.deb`。

### 夜间构建

在上游项目的 GitHub Actions 页面获取包含最新改动的开发构建。[查看夜间构建](https://github.com/laplace-live/chat-overlay/actions)

1. 打开最近一次带有 ✅ 标记的工作流运行记录。
2. 滚动到 **Artifacts** 区域。
3. 下载对应平台的构建产物。

> [!CAUTION]
> 夜间构建根据最新代码自动生成，可能包含实验性功能或问题，且未经签名和公证。正式直播请使用稳定版。

## 使用方法

### 本地开发

构建环境使用 Node.js 24，pnpm 版本以 `package.json` 的 `packageManager` 字段为准。首次检出后先安装依赖，再启动开发模式。

```bash
pnpm install --frozen-lockfile
pnpm start
```

### 发送直播弹幕

点击悬浮窗底部的「直播间」，在 B 站登录窗口完成登录后关闭该窗口。回到悬浮窗输入房间号或直播间链接，点击「连接直播间」。输入弹幕后按 Enter 或点击「发到 B 站」。

底部会显示当前目标房间，发送结果以 B 站的响应为准。要恢复本地弹幕，点击房间号并选择「断开直播间」。要在悬浮窗看到该房间的弹幕，LAPLACE Event Bridge 的接收列表也要包含同一个房间。

### 打包

为当前平台生成安装包。

```bash
pnpm make
```

生成的文件位于 `out` 目录。

为 macOS 打包需要 macOS 26 或更新版本，以及 Xcode 26 或更新版本。应用图标 `src/assets/icons/prod/icon.icon` 是 Icon Composer 文档，Electron Packager 会调用 `actool` 将其编译为 `Assets.car`。更新图标时，请在 Icon Composer 中重新导出，再运行 `pnpm generate-icons prod` 生成作为后备图标的 `icon.icns`。开发构建使用基于 PNG 的开发图标。

### 截图

本页顶部与 laplace.live 上展示的截图保存在 `screenshots/`。应用会使用临时配置启动，接收模拟 Event Bridge 提供的事件并生成截图。

```bash
pnpm screenshots
```

截图的生成方式和更新时机见[截图文档](docs/screenshots.md)。

### Linux 上的 Wayland 和 XWayland

窗口置顶和鼠标穿透都依赖 X11。原生 Wayland 由合成器控制窗口的位置和层级，因此悬浮窗无法自行设置置顶，也无法将鼠标穿透所需的检测窗口放在标题栏上。这两个开关在原生 Wayland 下均不生效。

应用默认在 Wayland 会话中通过 XWayland 启动。`.deb` 和 `.rpm` 的桌面启动项带有 `--ozone-platform=x11`。通过终端或开机自启等其他方式启动时，应用会带上同一个参数重新启动一次。XWayland 无法使用 Wayland 原生的分数缩放，HiDPI 屏幕上的显示可能稍显模糊。

如果需要继续使用原生 Wayland，例如系统未安装 XWayland，可以设置 `CHAT_OVERLAY_ALLOW_WAYLAND=1`。此时窗口置顶和鼠标穿透将不可用。

开发模式会跳过重新启动，以免新进程失去 Electron Forge 随原进程关闭的 Vite 开发服务器。需要在 XWayland 下开发时，可以直接传入 X11 启动参数。

```bash
pnpm start -- --ozone-platform=x11
```

#### 鼠标穿透时的标题栏行为

在 macOS 和 Windows 上，`setIgnoreMouseEvents(true, { forward: true })` 使聊天区域的点击传到下方窗口，同时将鼠标移动事件继续传给渲染进程。这样应用能感知鼠标返回标题栏，恢复标题栏交互。

Linux 上的 `setIgnoreMouseEvents()` 不支持 `forward` 选项。忽略鼠标事件的窗口收不到指针事件，`screen.getCursorScreenPoint()` 的读数也会停止更新。改变窗口形状的 `setShape()` 只影响绘制范围。

因此，应用在 Linux 上会创建一个和标题栏重叠的透明置顶窗口，并通过 `?sensor=1` 运行同一份页面代码。鼠标穿透启用时，这个辅助窗口负责检测指针进入标题栏。检测到指针后，悬浮窗会重新接收鼠标事件，辅助窗口让出操作区域，用户就可以正常悬停、拖动或点击标题栏。离开标题栏后，渲染进程会恢复穿透。

悬浮窗处于焦点时，按 Esc 可以关闭鼠标穿透。

<a name="releasing"></a>

## 发布流程

项目使用 Changesets 管理版本和更新日志。版本号、`v*` 标签和 `CHANGELOG.md` 由发布工作流处理，请勿手动修改版本号、推送标签或编辑更新日志。[Changesets 文档](https://changesets.dev)

1. 影响用户的改动必须在同一个提交中包含 changeset。运行 `pnpm exec changeset`，或在 `.changeset/` 下添加文件。

   ```md
   ---
   'chat-overlay': minor
   ---

   feat: Add a font size setting for chat messages
   ```

   新功能和较大的行为变更使用 `minor`，修复和小改动使用 `patch`。摘要以 `feat:`、`fix:`、`perf:` 或 `chore:` 开头，后接一句首字母大写、面向用户的英文说明。去掉前缀后的正文会原样进入 `CHANGELOG.md` 和 GitHub Release。CI、文档和不影响用户的重构可省略 changeset。运行 `pnpm exec changeset status` 可查看待发布条目。

2. `master` 上有待发布的 changeset 时，Release 工作流会维护 `chore: version packages` PR，以更新版本号和 `CHANGELOG.md`。如果新版本的界面改动会影响截图，请在合并该 PR 前运行 `pnpm screenshots`。[截图更新说明](docs/screenshots.md)
3. 合并版本 PR 后，工作流会推送 `v<version>` 标签，触发 Build and Release 工作流。该工作流构建 Windows x64 安装包和 Squirrel 更新文件，并附到 GitHub Release。Azure 签名凭据齐全时会签名并发布正式版。未配置凭据时会发布未签名的预览版。

## 参与贡献

1. Fork 此仓库。
2. 创建功能分支（`git checkout -b feature/amazing-feature`）。
3. 如果改动影响用户，运行 `pnpm exec changeset` 添加 changeset。参见[发布流程](#releasing)。
4. 提交改动（`git commit -m 'Add some amazing feature'`）。
5. 推送分支（`git push origin feature/amazing-feature`）。
6. 发起 Pull Request。

## 许可证

[AGPL-3.0](LICENSE)
