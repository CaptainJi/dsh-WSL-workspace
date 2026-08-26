// @deepseek-ai/dsh-WSL-workspace — Host half
// -----------------------------------------------------------------------------
// A Cordis host plugin. Mounted via the DSH composition; the browser half ships
// through package.json `dsh.client` + exports["./client"] (built by the official
// DSH plugin scaffold, `pnpm create dsh-plugin`).
//
// What the host half does:
//   - wsl.exe backend: list distros, list Linux dirs, resolve Windows paths
//     (wslpath -w), run Linux commands via `bash -s` from stdin.
//   - register the dynamic `wsl_bash` model tool (Linux commands by default in
//     WSL workspaces).
//   - a system-prompt section that steers the agent to Linux commands while a
//     WSL workspace is active.
//   - DSH_WSL_WORKSPACE / DSH_WSL_DISTRO / DSH_WSL_PATH for executions inside a
//     WSL workspace.
//
// NOTE on client -> host RPC (wslwk/* handlers): the previous Dynamic plugin
// used `harness.handle`, which is Dynamic-only. A package plugin exposes RPC
// through the framework's @Remote / service channel (see e.g. dsh-workspace).
// The client-facing RPC surface below is intentionally kept as TODO until it is
// wired to the package RPC mechanism selected by the official scaffold.
export const inject = [
  'workspaceRegistry',
  'subprocess',
  'sandboxPolicy',
  'systemPrompt',
  'shellEnv',
  'tools',
  'timer',
];

export function apply(ctx) {
  // ---------------- path helpers ----------------
  const BS = String.fromCharCode(92); // backslash
  const UNC_PREFIX1 = BS + BS + 'wsl$' + BS; // \\wsl$\
  const UNC_PREFIX2 = BS + BS + 'wsl.localhost' + BS; // \\wsl.localhost\

  const shq = (s) => String(s).replace(/'/g, `'\\''`);
  const normLinux = (p) => {
    let s = String(p || '/').replace(/\\/g, '/');
    if (!s.startsWith('/')) s = '/' + s;
    s = s.replace(/\/+/g, '/');
    if (s.length > 1 && s.endsWith('/')) s = s.slice(0, -1);
    return s;
  };
  const parentLinux = (p) => (p === '/' ? '/' : (p.replace(/\/[^/]*\/?$/, '') || '/'));
  const joinLinux = (base, name) => (base === '/' ? '/' + name : base + '/' + name);
  const basenameOf = (p) => {
    const s = String(p || '').replace(/[\\/]+$/, '');
    const i = Math.max(s.lastIndexOf('\\'), s.lastIndexOf('/'));
    return i >= 0 ? s.slice(i + 1) : s;
  };

  // Windows vs WSL workspace classification (UNC \\wsl$\<distro>\<path>).
  function classifyPath(p) {
    const s = String(p || '').toLowerCase();
    let rest = null;
    if (s.startsWith(UNC_PREFIX1)) rest = s.slice(UNC_PREFIX1.length);
    else if (s.startsWith(UNC_PREFIX2)) rest = s.slice(UNC_PREFIX2.length);
    if (rest) {
      const slash = rest.indexOf('\\');
      if (slash > 0) {
        const distro = rest.slice(0, slash);
        const linux = '/' + rest.slice(slash + 1).replace(/\\/g, '/');
        return { kind: 'wsl', distro, wslPath: linux };
      }
    }
    return { kind: 'windows', distro: null, wslPath: null };
  }

  // wsl.exe may emit UTF-16LE when WSL_UTF8 is ignored; recover it.
  function decodeOut(text) {
    if (typeof text !== 'string') return '';
    if (text.indexOf('\u0000') < 0) return text.replace(/^\uFEFF/, '');
    const bytes = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      bytes[i] = code <= 0xff ? code : 0x3f;
    }
    return new TextDecoder('utf-16le').decode(bytes).replace(/^\uFEFF/, '');
  }

  async function runWsl(opts) {
    const argv = ['wsl.exe'];
    if (opts.distro) argv.push('-d', opts.distro, '--');
    argv.push(...opts.args);
    const spec = {
      argv,
      cwd: ctx.sandboxPolicy.workspaceRoot,
      stdio: {
        stdin: opts.stdin !== undefined ? { data: opts.stdin } : 'ignore',
        stdout: { maxBytes: 4 * 1024 * 1024, spill: { maxBytes: 32 * 1024 * 1024 } },
        stderr: { maxBytes: 4 * 1024 * 1024, spill: { maxBytes: 32 * 1024 * 1024 } },
      },
      graceMs: 1500,
      env: { WSL_UTF8: '1' },
    };
    if (opts.signal) spec.signal = opts.signal;
    let handle;
    try {
      handle = ctx.subprocess.spawn(spec);
    } catch (error) {
      return { ok: false, error: String((error && error.message) || error) };
    }
    let timer = null;
    timer = ctx.timer.timeout(() => { try { handle.terminate(); } catch {} }, opts.timeoutMs || 60000);
    try {
      const outcome = await handle.done;
      const stdout = decodeOut(handle.collected.stdout.readFrom(0).text);
      const stderr = decodeOut(handle.collected.stderr.readFrom(0).text);
      if (outcome.exitCode !== 0) {
        return { ok: false, exitCode: outcome.exitCode, stdout, stderr, error: (stderr || stdout || 'wsl.exe exited ' + outcome.exitCode).slice(0, 3000) };
      }
      return { ok: true, exitCode: outcome.exitCode, stdout, stderr };
    } catch (error) {
      return { ok: false, error: String((error && error.message) || error) };
    } finally {
      if (timer) timer();
    }
  }

  async function listDistros() {
    const res = await runWsl({ args: ['-l', '-q'], timeoutMs: 30000 });
    if (!res.ok) return [];
    return res.stdout.split(/\r?\n/).map(s => s.trim().replace(/\s*\(Default\)\s*$/i, '').trim()).filter(Boolean);
  }

  // ---------------- workspace metadata ----------------
  const TITLE_RE = /^🐧\s*([^:：]+?)\s*[:：]\s*(.+)$/;

  function parseTitle(title) {
    const m = TITLE_RE.exec(title || '');
    if (!m) return null;
    return { distro: m[1].trim(), wslPath: m[2].trim() };
  }

  function describe(ws) {
    const base = {
      workspaceId: String(ws.id),
      title: String(ws.title || ''),
      path: String(ws.path || ''),
      sessionIds: Array.isArray(ws.sessionIds) ? ws.sessionIds.map(String) : [],
      createdAt: String(ws.createdAt || ''),
    };
    const c = classifyPath(base.path);
    if (c.kind === 'wsl') {
      const t = parseTitle(base.title);
      return { ...base, kind: 'wsl', distro: (t && t.distro) || c.distro, wslPath: (t && t.wslPath && t.wslPath.startsWith('/')) ? t.wslPath : c.wslPath };
    }
    return { ...base, kind: 'windows', distro: null, wslPath: null };
  }

  function findWslByCwd(cwd) {
    if (typeof cwd !== 'string' || !cwd) return undefined;
    const key = cwd.toLowerCase().replace(/[\\/]+$/, '');
    const list = ctx.workspaceRegistry.list().map(describe).filter(d => d.kind === 'wsl');
    const exact = list.find(d => d.path.toLowerCase().replace(/[\\/]+$/, '') === key);
    if (exact) return exact;
    return list.find(d => {
      const p = d.path.toLowerCase().replace(/[\\/]+$/, '');
      return key.startsWith(p + '\\') || key.startsWith(p + '/');
    });
  }

  // TODO(package): the client-facing wslwk/* RPC handlers (probe / home /
  // list-dir / run / list / create / delete) were previously exposed through the
  // Dynamic-only `harness.handle`. In a package plugin they must be wired via the
  // framework @Remote / service channel used by the official scaffold. Until then
  // the browser half cannot reach the host; the wsl_bash tool and the prompt/env
  // context below are self-contained and work regardless.

  // ---------------- dynamic model tool: Linux commands for WSL workspaces ----------------
  const wslBash = {
    name: 'wsl_bash',
    description: 'Execute a Linux command inside the active WSL workspace (Linux commands by default in WSL workspaces). The command runs with bash inside the workspace WSL distro, working directory defaults to the workspace Linux path. Use this instead of pwsh when the current session belongs to a WSL workspace.',
    parameters: {
      command: { type: 'string', required: true, description: 'The Linux command to run (bash syntax).' },
      cwd: { type: 'string', description: 'Linux working directory (absolute path); defaults to the active WSL workspace path.' },
    },
    output: {
      schema: { type: 'json' },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    timeoutMs: 120000,
    async execute(args, exec) {
      const agent = exec && exec.agent;
      const cwd = agent && agent.session && agent.session.header ? agent.session.header.cwd : undefined;
      const target = typeof cwd === 'string' ? findWslByCwd(cwd) : undefined;
      if (!target) {
        return { ok: false, error: '当前会话不在 WSL 工作区中。请先在左侧「＋ 工作区」中创建并打开一个 WSL 工作区。' };
      }
      const workdir = args && typeof args.cwd === 'string' && args.cwd.trim() ? normLinux(args.cwd) : target.wslPath;
      const script = `cd -- '${shq(workdir)}'\n${String(args && args.command || '')}`;
      const res = await runWsl({ distro: target.distro, args: ['bash', '-s'], stdin: script, signal: exec.signal, timeoutMs: 120000 });
      return {
        ok: res.ok,
        distro: target.distro,
        cwd: workdir,
        exitCode: res.exitCode,
        stdout: res.stdout || '',
        stderr: res.stderr || '',
        error: res.error || null,
      };
    },
  };
  ctx.tools.register(wslBash);

  // ---------------- prompt context: default to Linux commands in WSL workspaces ----------------
  ctx.systemPrompt.section({
    name: 'wsl:workspace-mode',
    order: 116,
    text: (assemble) => {
      try {
        const agent = assemble && assemble.agent;
        const cwd = agent && agent.session && agent.session.header ? agent.session.header.cwd : undefined;
        const target = typeof cwd === 'string' ? findWslByCwd(cwd) : undefined;
        if (!target) return '';
        return '当前会话位于 WSL 工作区「' + target.title + '」（发行版 ' + target.distro + '，Linux 路径 ' + target.wslPath + '）。'
          + '\n操作该工作区时默认使用 Linux 命令：优先调用 wsl_bash 工具（而非 pwsh）执行命令。'
          + '文件工具（read/glob/grep/write/edit 等）可直接使用，其路径是该工作区在 Windows 侧的映射路径（' + target.path + '）。';
      } catch (e) { return ''; }
    },
  });

  // ---------------- shellEnv: DSH_WSL_* facts for executions inside WSL workspaces ----------------
  ctx.shellEnv.register({
    name: 'wsl-workspace',
    variables: {
      DSH_WSL_WORKSPACE: { description: '1 when the current session is inside a WSL workspace' },
      DSH_WSL_DISTRO: { description: 'WSL distro of the current WSL workspace' },
      DSH_WSL_PATH: { description: 'Linux path of the current WSL workspace' },
    },
    resolve(execution) {
      const agent = execution && execution.agent;
      const cwd = agent && agent.session && agent.session.header ? agent.session.header.cwd : undefined;
      const target = typeof cwd === 'string' ? findWslByCwd(cwd) : undefined;
      if (!target) return {};
      return { DSH_WSL_WORKSPACE: '1', DSH_WSL_DISTRO: target.distro, DSH_WSL_PATH: target.wslPath };
    },
  });
}
