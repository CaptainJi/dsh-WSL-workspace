# Windows/WSL 工作区选择器（动态 Cordis 插件）

在 Windows 上运行的 DeepSeek Harness 中，提供一个可以**添加 / 管理 Windows 与 WSL 工作区**的动态 Cordis 插件。

## 功能特性

| # | 需求 | 实现 |
|---|------|------|
| 1 | 点击“添加工作区”按钮弹出路径选择窗口 | 侧边栏底部「＋ 工作区」按钮 + 内置“＋”按钮，弹出全屏遮罩弹窗 |
| 2 | 窗口区分 Windows / WSL 工作区 | 弹窗第一屏两个大选项：🪟 Windows 工作区 / 🐧 WSL 工作区 |
| 3 | 选择类别后打开对应路径选择 | Windows → 系统原生文件夹选择器；WSL → 发行版下拉 + Linux 目录浏览器（可鼠标点击进入目录） |
| 4 | 确认后可操作对应工作区 | 创建为 DSH 真实工作区（持久化注册表）并自动打开其会话 |
| 5 | WSL 工作区默认使用 Linux 命令 | 注册 `wsl_bash` 工具 + 提示词上下文 + `DSH_WSL_*` 环境变量 |
| 6 | 左侧视图区分 Windows / WSL 工作区 | WSL 工作区标题带 `🐧 发行版: 路径` 前缀并排在 Windows 之后；弹窗管理列表按两组分组显示 |

## 目录结构

```
wsl-workspace-picker/
├── README.md     # 本说明
├── host.js       # Host 半边（code.host 的函数体）
└── client.js     # 浏览器半边（code.client 的函数体）
```

`host.js` / `client.js` 分别是调用 `cordis_define` 时传入 `code.host` / `code.client` 的**纯 JavaScript 函数体**（返回一个 Cordis Plugin 对象），无需 TypeScript/JSX/打包。

## 工作原理

- **Host 半边**（`host.js`）
  - 通过 `ctx.subprocess` 直接调用 `wsl.exe`：`-l -q` 列发行版、`ls -F1a` 浏览目录、`wslpath -w` 转 Windows 路径、`bash -s` 从 stdin 执行 Linux 命令（规避 wsl.exe 参数转义问题）。
  - 复用宿主持久化的 `workspaceRegistry` 创建/删除工作区；Windows/WSL 类型由路径（`\\wsl$\<发行版>\...` UNC 或挂载根目录映射）与标题标记派生，重启后仍可识别。
  - 注册动态工具 `wsl_bash`：在 WSL 发行版内用 bash 执行命令，cwd 默认是当前 WSL 工作区的 Linux 路径。
  - 注入系统提示词段（WSL 工作区下引导优先使用 `wsl_bash`）与 `DSH_WSL_WORKSPACE / DSH_WSL_DISTRO / DSH_WSL_PATH` 环境变量。
- **客户端半边**（`client.js`）
  - 在 `sidebar.footer.action` 注册「＋ 工作区」按钮，在 `shell.overlay` 注册弹窗。
  - 通过 `FlowAdapter` 接管内置目录流程插槽（`sidebar.workspaces.directoryFlow` / `conversation.hero.workspace.directoryFlow`），让内置“＋”按钮也打开本弹窗。
  - 通过 `host.call('wslwk/*')` 与 Host 通信。

## 加载方式

动态插件是**进程内**的，重启 DSH 后需要重新加载：

1. 通过 `cordis_define` 新建插件（`idPrefix: wslwk`），把 `host.js` / `client.js` 的内容分别作为 `code.host` / `code.client`。
2. 用返回的 `pluginId` / `packageId` 调用 `cordis_run` 激活（首次需在界面批准）。
3. 更新版本时，`cordis_define` 用 `kind: "existing"` 追加新包，`cordis_run` 用 `mode: "update"` 切换。

## 本机注意事项

- 沙箱内运行 `wsl.exe` 会被拒绝（E_ACCESSDENIED），但插件在宿主进程内调用，不受该限制。
- 若 `wsl.exe` 可用但 UNC（`\\wsl$\...`）不可访问，可在 WSL 步骤填写「Windows 挂载根目录」（如 `D:\WSL`）走映射路径。
