# @deepseek-ai/dsh-WSL-workspace

给 DeepSeek Harness 添加 **Windows / WSL 工作区**的插件包：从侧边栏添加并管理 Windows 与 WSL 工作区；WSL 工作区默认以 Linux 命令操作（`wsl_bash` 工具 + 提示词 + 环境变量）。

这是一个**可安装、可发布到 DSH 插件市场**的正规插件包（npm 包），不是动态 Cordis 插件。

## 功能

| 需求 | 实现 |
|------|------|
| 点击按钮弹出路径选择窗口 | 侧边栏底部「＋ 工作区」按钮 + 接管内置“＋”，弹窗选择 |
| 区分 Windows / WSL 工作区 | 弹窗第一屏两个选项：🪟 Windows 工作区 / 🐧 WSL 工作区 |
| 选择类别后打开对应路径选择 | Windows → 系统原生文件夹选择器；WSL → 发行版下拉 + Linux 目录浏览器 |
| 确认后操作对应工作区 | 创建为 DSH 真实工作区并自动打开其会话 |
| WSL 默认使用 Linux 命令 | `wsl_bash` 工具 + 提示词上下文 + `DSH_WSL_*` 环境变量 |
| 左侧视图区分 Windows / WSL | WSL 标题带 `🐧 发行版: 路径` 前缀并排在 Windows 之后；弹窗管理列表分组显示 |

## 包结构

```
dsh-WSL-workspace/            <- 仓库根 = 插件包
├── package.json              # name @deepseek-ai/dsh-WSL-workspace, dsh.client 声明
├── lib/
│   └── index.js              # Host 半边（Cordis export function apply）
├── src/
│   └── client.jsx            # 客户端源码（官方脚手架构建成 lib/client.js）
└── README.md
```

## 构建与安装

客户端（`src/client.jsx`）需用 **DSH 官方插件脚手架**打包成 `lib/client.js`（`window.__ModuleLoader__` 模块）：

```bash
# 用官方脚手架初始化/构建（RFC: pnpm create dsh-plugin）
pnpm create dsh-plugin
pnpm install
pnpm build
```

构建产物：
- `lib/index.js` — Host 插件（`export function apply(ctx)`）
- `lib/client.js` — 浏览器模块（由 `src/client.jsx` 打包）

### 挂载

通过 DSH 组合加载该包。在 profile 的 `cordis.patch.yml`（或对应 bundle 层）添加一行引用 `@deepseek-ai/dsh-WSL-workspace`，由 Loader 挂载 Host `apply` 并通过 `package.json dsh.client` 发现客户端模块。

## 当前状态

- ✅ **Host 半边**（`lib/index.js`）：`wsl.exe` 后端、`wsl_bash` 工具、提示词段、`DSH_WSL_*` 环境变量均基于真实服务实现。
- 🚧 **客户端 → Host RPC**：弹窗需要的 `wslwk/*`（probe/list-dir/create/delete 等）在动态插件里用 `harness.handle`（动态专用）。作为包插件，需通过框架的 `@Remote`/服务通道暴露 —— 这部分标注为 TODO，待用官方脚手架选定的 RPC 机制接线。
- 🚧 **客户端 bundle**：`src/client.jsx` 是参考源码；`stylesSheet` / `callRpc` 两个 shim 需接到脚手架的客户端 API。

## 说明

- 沙箱内运行 `wsl.exe` 会被拒绝（E_ACCESSDENIED），但插件在宿主进程内调用，不受此限制。
- 若 `wsl.exe` 可用但 UNC（`\\wsl$\...`）不可访问，可在 WSL 步骤填写「Windows 挂载根目录」（如 `D:\WSL`）走映射路径。
