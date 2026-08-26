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
  },
};
