<p align="center">
  <img src="./src-tauri/icons/devbox-refined.svg" alt="" width="80" height="80">
</p>

# DevBox

DevBox 是一款常驻菜单栏或系统托盘的桌面开发工具箱，集成了 17 个常用工具。

在开发过程中，格式化一段 JSON、转换一个时间戳、解码一段 base64 字符串，往往只需几秒钟。可每做一步都要切换应用、翻找浏览器标签页，频繁切换工具。DevBox 的设计初衷就是减少这样的来回切换。用一个快捷键唤起工具箱，就能在同一个窗口里完成这些操作。

[下载与安装](#下载与安装) · [快速上手](#快速上手) · [工具一览](#工具一览) · [数据与权限](#数据与权限) · [本地开发](#本地开发) · [构建桌面应用](#构建桌面应用) · [开源协议](#开源协议)

## 下载与安装

**DevBox v0.1.1** · [查看最新版本](https://github.com/librexen/DevBox/releases/latest) · [全部版本](https://github.com/librexen/DevBox/releases)

| 系统 | 处理器 | 安装包 | 下载大小 |
| --- | --- | --- | ---: |
| macOS | Apple Silicon（M 系列） | [下载 DMG](https://github.com/librexen/DevBox/releases/download/v0.1.1/DevBox_0.1.1_aarch64.dmg) | 4.10 MB |
| macOS | Intel | [下载 DMG](https://github.com/librexen/DevBox/releases/download/v0.1.1/DevBox_0.1.1_x64.dmg) | 4.27 MB |
| Windows | x64 | [下载 EXE](https://github.com/librexen/DevBox/releases/download/v0.1.1/DevBox_0.1.1_x64-setup.exe) | 2.76 MB |
| Linux | x64 | [下载 DEB](https://github.com/librexen/DevBox/releases/download/v0.1.1/DevBox_0.1.1_amd64.deb) | 4.63 MB |
| Linux | x64 | [下载 AppImage](https://github.com/librexen/DevBox/releases/download/v0.1.1/DevBox_0.1.1_amd64.AppImage) | 82.36 MB |

macOS 用户打开 DMG，将 DevBox 拖入「应用程序」。Windows 用户双击 EXE，按提示安装。需要校验下载文件时，可对照 [SHA256SUMS.txt](https://github.com/librexen/DevBox/releases/download/v0.1.1/SHA256SUMS.txt)。

### Linux 用户怎么选？

两种安装包提供相同的功能，任选其一即可。

- **Ubuntu、Debian 等使用 APT 的系统推荐 DEB。** 安装包较小，APT 会按需下载缺少的依赖，之后也能用系统包管理器卸载。在下载目录运行 `sudo apt install ./DevBox_0.1.1_amd64.deb`。
- **使用其他发行版，或想免安装试用，推荐 AppImage。** 它自带 WebKitGTK 等运行库，因此文件较大。下载后在文件所在目录执行以下命令。

```sh
chmod +x DevBox_0.1.1_amd64.AppImage
./DevBox_0.1.1_amd64.AppImage
```

## 快速上手

启动后，可以从侧栏直接打开工具，或在首页搜索工具名和关键词。首次从源码运行，请先完成[本地开发](#本地开发)中的环境配置。

### 选中文本，直接打开工具

保持 DevBox 在后台运行，在其他应用里选中文本，按 <kbd>Option</kbd> + <kbd>D</kbd>（macOS）或 <kbd>Alt</kbd> + <kbd>D</kbd>（Windows、Linux），DevBox 会直接打开对应的工具来处理选中内容。试试选中下表第一列中的内容。

| 选中的文本 | DevBox 会做什么 |
| --- | --- |
| `{"name":"DevBox","tools":17}` | 打开 JSON 格式化，自动排版对象或数组 |
| `1700000000000` | 打开时间戳转换，识别 10 位秒级或 13 位毫秒级时间戳 |
| `?page=2&sort=desc` | 打开 URL 参数解析，按行展示参数名和值 |
| `https://example.com/items?page=2` | 打开 HTTP 请求，保留完整地址和查询参数 |
| `curl -H 'Accept: application/json' https://example.com` | 导入 HTTP 请求，填入地址和请求头 |
| `[::1]:8080` | 打开 TCP 调试，拆分主机和端口 |
| `127.0.0.1` | 打开 IP 地址查询，填入地址 |

还可以选中三段式 JWT 查看解码结果。
此外，如果没有读到文本、内容无法识别或选区超过 64 KiB 时，DevBox 会打开首页。**选中网络地址或 cURL 命令只会填入表单**，点击「发送」「检测连接」或「查询」后才会发起相应操作。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/images/home-dark.png">
  <img src="./docs/images/home-light.png" alt="DevBox 首页，左侧为工具列表，右侧可搜索并打开 17 个工具" width="880">
</picture>

## 工具一览

| 工具 | 用法 |
| --- | --- |
| JSON 格式化 | 格式化、压缩、定位语法错误，按层级折叠，并以只读方式展开字符串中嵌套的 JSON |
| Base64 编解码、URL 编码解码、Unicode 转换、HTML 实体 | 在 UTF-8 文本与 Base64、URL 组件编码、Unicode 转义或 HTML 实体之间转换 |
| JWT 解码 | 查看 Header、Payload 和签名字段。仅解码，不验证签名 |
| 时间戳转换 | 在秒、毫秒、本地时间和 UTC 之间转换 |
| 哈希计算 | 同时计算文本的 MD5、SHA-1、SHA-256 和 SHA-512 |
| 随机数生成、UUID 生成 | 自定义字符集、长度和数量，批量生成随机字符串，或生成可切换大小写和连字符的 UUID v4 |
| 正则测试 | 输入表达式、标志和测试文本，查看匹配位置与捕获组 |
| URL 参数解析 | 粘贴完整 URL 或查询字符串，查看参数表和重新编码的查询字符串 |
| IP 地址查询 | 查询本机公网 IP 或指定 IPv4、IPv6 地址，勾选多家服务对比结果 |
| HTTP 请求 | 编辑参数、请求头和请求体，导入或生成 cURL，查看响应头、响应体和耗时 |
| TCP 调试 | 检测域名或 IP 的端口连通性与耗时，连接成功后立即断开，不发送业务数据 |
| 颜色转换 | 在调色盘点选颜色，转换 HEX、RGB、HSL，查看六组配色方案和取色历史 |
| 图片 EXIF 信息 | 点击选择或拖入本机图片，搜索并复制相机、拍摄参数、GPS 等元数据 |

## 数据与权限

文本转换、JWT 解码、哈希计算、取色和 EXIF 读取都在本机完成。图片不会上传。主题、全局快捷键和最近 16 条取色记录保存在本机，取色记录可在「颜色转换 → 取色历史」中清空。

查询公网 IP 时，DevBox 会访问你勾选的 [IPWhois](https://ipwhois.io/)、[IP9](https://www.ip9.com.cn/) 或 [米人 API](https://api.mir6.com/)。查询指定公网地址时，该地址会发送给所选服务商。私有地址、回环地址等特殊地址在本机识别。

| 平台 | 全局快捷键与选区读取 |
| --- | --- |
| macOS | 如提示缺少权限，在「系统设置 → 隐私与安全性 → 辅助功能」中允许 DevBox，再重启应用。读取选区时会模拟复制，随后尝试恢复原剪贴板。连接局域网设备时，系统还可能请求「本地网络」权限。 |
| Windows | 通过 UI Automation 读取选区。目标应用需要提供可读取的文本选区。 |
| Linux | 从桌面主选区（PRIMARY）读取文本。当前使用的[全局快捷键库](https://github.com/tauri-apps/global-hotkey#platforms-supported)在 Linux 上仅支持 X11，原生 Wayland 会话下建议手动打开工具并粘贴。 |

## 本地开发

DevBox 使用 Tauri 2 和 Rust 实现桌面功能，界面使用 React、TypeScript 和 Vite。项目已包含 Tauri CLI，无需全局安装。

### 准备环境

安装 [Node.js](https://nodejs.org/)、[pnpm](https://pnpm.io/installation) 和 [Rust 稳定版](https://rustup.rs/)（含 Cargo）。可参考已验证的 macOS 环境，使用 Node.js 22.23、pnpm 11.1 和 Rust 1.96。

根据开发平台安装 [Tauri 2 系统依赖](https://v2.tauri.app/start/prerequisites/)。

- **macOS**　运行 `xcode-select --install` 安装 Xcode 命令行工具。
- **Windows**　安装 Microsoft C++ Build Tools，选择「使用 C++ 的桌面开发」，并确认已安装 WebView2 运行时。
- **Linux**　按发行版安装 WebKitGTK 4.1、AppIndicator、OpenSSL 等开发包及编译工具。

### 启动桌面版

克隆仓库后，在包含 `package.json` 的项目根目录运行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm tauri dev
```

`pnpm tauri dev` 会自动启动 Vite 并打开桌面窗口。开发服务固定使用 `127.0.0.1:1420`，请先停止单独运行的 `pnpm dev`。调试全局快捷键时，建议先从托盘退出已安装的 DevBox，避免两个实例占用同一组合键。

只调试界面时，可单独运行 `pnpm dev`，在浏览器打开 <http://127.0.0.1:1420/>。浏览器预览支持通过 Vite 代理查询 IP。全局快捷键、系统托盘、发送 HTTP 请求和 TCP 检测需要桌面版。

### 测试与检查

| 命令 | 用途 |
| --- | --- |
| `pnpm test` | 运行前端单元测试和组件测试 |
| `pnpm test:watch` | 监听文件变化并重新测试 |
| `pnpm build` | 执行 TypeScript 检查，将前端构建到 `dist/` |
| `cargo test --manifest-path src-tauri/Cargo.toml --locked` | 运行 Rust 测试。网络测试会临时监听本机回环端口，默认跳过外部 IP 服务测试 |

新增工具时，可以从 [工具注册表](./src/tools/registry.ts) 和 [工具接口](./src/tools/types.ts) 入手。全局快捷键的识别规则单独维护在 [selectionMatcher.ts](./src/tools/selectionMatcher.ts)，桌面命令和托盘逻辑位于 [src-tauri/src](./src-tauri/src/)。

## 构建桌面应用

完成开发环境配置并安装依赖后，在目标平台的项目根目录运行以下命令。

```sh
pnpm tauri build
```

Tauri 会先执行 `pnpm build`，再编译 Rust 并生成当前平台的应用包。默认输出目录为 `src-tauri/target/release/bundle/`。打包目标和图标见 [tauri.conf.json](./src-tauri/tauri.conf.json)，各平台的分发步骤见 [Tauri 分发指南](https://v2.tauri.app/distribute/)。

在 macOS 上，如果只需要本机运行的 `.app`，可以跳过 DMG 打包。

```sh
pnpm tauri build --bundles app
open src-tauri/target/release/bundle/macos/DevBox.app
```

也可以将生成的 `DevBox.app` 拖到「应用程序」目录。当前 macOS 配置使用本地临时签名（ad hoc），本机构建无需 Apple 开发者证书。

### 通过 GitHub Actions 发布

推送新的 Git 标签到 GitHub 后，[发布工作流](./.github/workflows/release.yml) 会并行构建以下安装包。全部构建成功后，工作流会在 [GitHub Releases](https://github.com/librexen/DevBox/releases) 发布对应标签的版本、自动生成的更新说明和 `SHA256SUMS.txt` 校验文件。

| 平台 | 架构 | 安装包 |
| --- | --- | --- |
| macOS | Apple Silicon、Intel | 分别提供 `.dmg` |
| Windows | x64 | NSIS 安装程序 `.exe` |
| Linux | x64 | `.deb`、`.AppImage` |

建议使用 `v主版本.次版本.修订号` 格式的标签。例如，确认当前提交可发布后，运行下面的命令。

```sh
git tag -a v0.2.0 -m "DevBox v0.2.0"
git push origin v0.2.0
```

对于 `v0.2.0` 或 `0.2.0` 这样的标签，工作流会将应用和安装包的版本临时设为 `0.2.0`，不会改写仓库文件。其他格式的标签也会发布，安装包沿用项目配置中的版本号。

只想验证构建时，在 [Actions](https://github.com/librexen/DevBox/actions/workflows/release.yml) 选择 **Run workflow**。手动运行会保留安装包 7 天，不创建标签或 Release。

## 开源协议

DevBox 采用 [MIT 许可证](./LICENSE)。
