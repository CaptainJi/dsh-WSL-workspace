// Windows/WSL Workspace Picker — Host half (code.host body, plugin idPrefix: wslwk)
return {
  inject: ['workspaceRegistry', 'subprocess', 'sandboxPolicy', 'systemPrompt', 'shellEnv', 'tools', 'timer'],
  apply(ctx) {
    // ---------------- 路径辅助函数 ----------------
    const BS = String.fromCharCode(92); // 反斜杠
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

    // 识别 Windows 工作区路径 vs WSL 工作区路径（UNC 形式 \\wsl$\<发行版>\<路径>）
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

    // ---------------- wsl.exe 执行后端 ----------------
    // wsl.exe 在 WSL_UTF8 被忽略时可能输出 UTF-16LE；这里兜底还原。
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

    // ---------------- 工作区元数据 ----------------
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

    // ---------------- RPC 处理器 ----------------
    harness.handle('wslwk/probe', async () => {
      let distros = [];
      let error = null;
      try { distros = await listDistros(); } catch (e) { error = String((e && e.message) || e); }
      if (distros.length === 0 && !error) error = 'wsl.exe 未找到任何 WSL 发行版';
      return { wslOk: distros.length > 0, distros, error };
    });

    harness.handle('wslwk/home', async (args) => {
      const distro = args && typeof args.distro === 'string' ? args.distro.trim() : '';
      if (!distro) return { ok: false, error: '缺少发行版名称' };
      const res = await runWsl({ distro, args: ['sh', '-c', 'echo $HOME'], timeoutMs: 30000 });
      if (!res.ok) return res;
      const home = (res.stdout || '').split(/\r?\n/)[0].trim();
      return { ok: !!home, path: home || '/', error: home ? null : '无法获取 HOME' };
    });

    harness.handle('wslwk/list-dir', async (args) => {
      const distro = args && typeof args.distro === 'string' ? args.distro.trim() : '';
      if (!distro) return { ok: false, error: '缺少发行版名称' };
      const p = normLinux(args && args.path);
      const res = await runWsl({ distro, args: ['ls', '-F1a', '--', p], timeoutMs: 30000 });
      if (!res.ok) return res;
      const entries = (res.stdout || '').split(/\r?\n/).filter(Boolean).map(line => {
        let name = line;
        let dir = false;
        if (name.endsWith('/')) { dir = true; name = name.slice(0, -1); }
        else if (name.endsWith('*') || name.endsWith('@') || name.endsWith('|') || name.endsWith('=')) name = name.slice(0, -1);
        return { name, dir };
      }).filter(e => e.name && e.name !== '.' && e.name !== '..');
      entries.sort((a, b) => (b.dir ? 1 : 0) - (a.dir ? 1 : 0) || a.name.localeCompare(b.name, 'en'));
      return { ok: true, path: p, entries };
    });

    harness.handle('wslwk/run', async (args) => {
      const distro = args && typeof args.distro === 'string' ? args.distro.trim() : '';
      const command = args && typeof args.command === 'string' ? args.command : '';
      if (!distro || !command.trim()) return { ok: false, error: '缺少发行版或命令' };
      const script = args && typeof args.cwd === 'string' && args.cwd.trim()
        ? `cd -- '${shq(normLinux(args.cwd))}'\n${command}`
        : command;
      const res = await runWsl({ distro, args: ['bash', '-s'], stdin: script, timeoutMs: 120000 });
      return { ok: res.ok, exitCode: res.exitCode, stdout: res.stdout || '', stderr: res.stderr || '', error: res.error || null };
    });

    harness.handle('wslwk/list', async () => {
      return { items: ctx.workspaceRegistry.list().map(describe) };
    });

    harness.handle('wslwk/create', async (args) => {
      const kind = args && args.kind;
      if (kind === 'windows') {
        const winPath = args && typeof args.winPath === 'string' ? args.winPath.trim() : '';
        if (!winPath) throw new Error('缺少 Windows 工作区路径');
        const title = args && typeof args.title === 'string' && args.title.trim() ? args.title.trim() : basenameOf(winPath);
        const ws = await ctx.workspaceRegistry.create(winPath, title);
        const desc = describe(ws);
        if (desc.kind !== 'windows' && typeof ws.setTitle === 'function') {
          try { await ws.setTitle(title); } catch {}
        }
        return describe(ws);
      }
      if (kind === 'wsl') {
        const distro = args && typeof args.distro === 'string' ? args.distro.trim() : '';
        const wslPath = normLinux(args && typeof args.wslPath === 'string' ? args.wslPath : '');
        const fallbackRoot = args && typeof args.fallbackRoot === 'string' ? args.fallbackRoot.trim() : '';
        if (!distro || !wslPath || wslPath === '/') throw new Error('WSL 工作区需要发行版名称和一个非根目录的 Linux 路径');
        const title = args && typeof args.title === 'string' && args.title.trim() ? args.title.trim() : `🐧 ${distro}: ${wslPath}`;
        let win = null;
        let mode = 'unc';
        const wp = await runWsl({ distro, args: ['wslpath', '-w', wslPath], timeoutMs: 30000 });
        if (wp.ok) {
          const line = (wp.stdout || '').split(/\r?\n/)[0].trim();
          if (line) win = line;
        }
        const rootPath = fallbackRoot ? fallbackRoot.replace(/[\\/]+$/, '') + '\\' + wslPath.slice(1).replace(/\//g, '\\') : null;
        const attempt = async (p) => {
          try { return { ws: await ctx.workspaceRegistry.create(p, title) }; }
          catch (e) { return { error: e }; }
        };
        let created = win ? await attempt(win) : { error: new Error('wslpath 未能解析路径') };
        if (created.error && rootPath) { created = await attempt(rootPath); mode = 'root'; }
        if (created.error) {
          const hint = mode === 'unc' && fallbackRoot ? '（若 UNC 路径不可用，请填写「Windows 挂载根目录」）' : '';
          throw new Error('无法创建 WSL 工作区: ' + String((created.error && created.error.message) || created.error) + hint);
        }
        const ws = created.ws;
        const desc = describe(ws);
        if (desc.kind !== 'wsl' && typeof ws.setTitle === 'function') {
          try { await ws.setTitle(title); } catch {}
        }
        try { await ctx.workspaceRegistry.insertBefore(ws.id); } catch {}
        return describe(ws);
      }
      throw new Error('未知的工作区类型: ' + String(kind));
    });

    harness.handle('wslwk/delete', async (args) => {
      const workspaceId = args && args.workspaceId;
      if (!workspaceId) throw new Error('缺少 workspaceId');
      return { ok: await ctx.workspaceRegistry.delete(workspaceId) };
    });

    // ---------------- 动态工具：WSL 工作区默认 Linux 命令 ----------------
    const wslBash = harness.defineTool({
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
    });
    harness.registerTool(ctx, wslBash);

    // ---------------- 提示词上下文：WSL 工作区默认使用 Linux 命令 ----------------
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

    // ---------------- shellEnv：WSL 工作区执行时的 DSH_WSL_* 环境变量 ----------------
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
  },
};
