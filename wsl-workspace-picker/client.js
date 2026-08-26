// Windows/WSL Workspace Picker — Client half (code.client body, plugin idPrefix: wslwk)
return {
  apply(ctx) {
    styles.insert(`
.wslwk-backdrop{position:fixed;inset:0;z-index:1200;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.45);pointer-events:auto;}
.wslwk-card{width:min(580px,calc(100vw - 48px));max-height:calc(100vh - 96px);overflow:auto;box-sizing:border-box;background:var(--dsw-alias-bg-overlay,#20202a);border:1px solid var(--dsw-alias-border-l1,#3a3a46);border-radius:14px;padding:20px;color:var(--dsw-alias-label-primary,#e8e8f0);font:13px/1.55 system-ui,'Segoe UI',sans-serif;box-shadow:0 16px 48px rgba(0,0,0,.45);}
.wslwk-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;}
.wslwk-title{font-size:15px;font-weight:650;}
.wslwk-close{border:none;background:transparent;color:var(--dsw-alias-label-secondary,#9a9aab);font-size:18px;cursor:pointer;padding:2px 6px;border-radius:6px;}
.wslwk-close:hover{background:var(--dsw-alias-bg-layer-2,#2a2a36);color:var(--dsw-alias-label-primary,#e8e8f0);}
.wslwk-kind{display:block;width:100%;text-align:left;padding:14px 16px;margin:8px 0;border-radius:10px;background:var(--dsw-alias-bg-layer-1,#262631);border:1px solid var(--dsw-alias-border-l1,#3a3a46);cursor:pointer;color:var(--dsw-alias-label-primary,#e8e8f0);}
.wslwk-kind:hover{border-color:var(--dsw-alias-brand-primary,#4f8cff);}
.wslwk-k-title{font-size:14px;font-weight:600;}
.wslwk-k-sub{color:var(--dsw-alias-label-secondary,#9a9aab);font-size:12px;margin-top:2px;}
.wslwk-sec{font-size:12px;color:var(--dsw-alias-label-secondary,#9a9aab);margin:12px 0 6px;font-weight:600;}
.wslwk-err{color:var(--dsw-alias-state-error-primary,#ff5d5d);margin:8px 0;white-space:pre-wrap;word-break:break-word;}
.wslwk-ok{color:var(--dsw-alias-state-success-primary,#3ecf8e);margin:8px 0;}
.wslwk-muted{color:var(--dsw-alias-label-secondary,#9a9aab);font-size:12px;margin:4px 0;word-break:break-all;}
.wslwk-label{display:block;font-size:12px;color:var(--dsw-alias-label-secondary,#9a9aab);margin:12px 0 4px;}
.wslwk-input,.wslwk-select{width:100%;box-sizing:border-box;background:var(--dsw-alias-bg-layer-1,#262631);color:var(--dsw-alias-label-primary,#e8e8f0);border:1px solid var(--dsw-alias-border-l1,#3a3a46);border-radius:8px;padding:8px 10px;font-size:13px;}
.wslwk-input:focus,.wslwk-select:focus{outline:none;border-color:var(--dsw-alias-brand-primary,#4f8cff);}
.wslwk-pathbar{display:flex;gap:6px;}
.wslwk-pathbar .wslwk-input{flex:1;}
.wslwk-list{max-height:240px;overflow:auto;border:1px solid var(--dsw-alias-border-l1,#3a3a46);border-radius:8px;padding:4px;margin-top:6px;background:var(--dsw-alias-bg-base,#17171f);}
.wslwk-entry{display:flex;align-items:center;gap:8px;padding:4px 8px;border-radius:6px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.wslwk-entry:hover{background:var(--dsw-alias-bg-layer-2,#2a2a36);}
.wslwk-entry.file{cursor:default;color:var(--dsw-alias-label-secondary,#9a9aab);}
.wslwk-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:16px;}
.wslwk-btn{border:1px solid var(--dsw-alias-border-l1,#3a3a46);background:var(--dsw-alias-bg-layer-2,#2a2a36);color:var(--dsw-alias-label-primary,#e8e8f0);border-radius:8px;padding:8px 14px;cursor:pointer;font-size:13px;}
.wslwk-btn:hover:not(:disabled){border-color:var(--dsw-alias-brand-primary,#4f8cff);}
.wslwk-btn:disabled{opacity:.55;cursor:default;}
.wslwk-btn.primary{border:none;background:var(--dsw-alias-brand-primary,#4f8cff);color:#fff;font-weight:600;}
.wslwk-linkbtn{border:none;background:transparent;color:var(--dsw-alias-label-secondary,#9a9aab);cursor:pointer;padding:0;font-size:12px;margin-bottom:4px;}
.wslwk-linkbtn:hover{color:var(--dsw-alias-label-primary,#e8e8f0);}
.wslwk-item-row{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1,#3a3a46);margin:4px 0;background:var(--dsw-alias-bg-layer-1,#262631);}
.wslwk-item-main{flex:1;min-width:0;}
.wslwk-item-title{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.wslwk-item-path{color:var(--dsw-alias-label-secondary,#9a9aab);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.wslwk-badge{font-size:11px;padding:1px 8px;border-radius:999px;background:var(--dsw-alias-bg-layer-2,#2a2a36);border:1px solid var(--dsw-alias-border-l1,#3a3a46);color:var(--dsw-alias-label-secondary,#9a9aab);white-space:nowrap;}
.wslwk-mini{border:1px solid var(--dsw-alias-border-l1,#3a3a46);background:transparent;color:var(--dsw-alias-label-secondary,#9a9aab);border-radius:6px;padding:2px 8px;cursor:pointer;font-size:12px;}
.wslwk-mini:hover{color:var(--dsw-alias-label-primary,#e8e8f0);border-color:var(--dsw-alias-brand-primary,#4f8cff);}
.wslwk-mini.danger:hover{color:var(--dsw-alias-state-error-primary,#ff5d5d);border-color:var(--dsw-alias-state-error-primary,#ff5d5d);}
.wslwk-addbtn{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;height:32px;border:none;background:transparent;color:var(--dsw-alias-label-secondary,#9a9aab);border-radius:6px;cursor:pointer;font-size:13px;white-space:nowrap;}
.wslwk-addbtn:hover{color:var(--dsw-alias-label-primary,#e8e8f0);background:var(--dsw-alias-bg-layer-2,#2a2a36);}
.wslwk-addbtn.rail{width:32px;margin:0 auto;}
`);

    let dialogOpen = false;
    const subs = new Set();
    const setOpen = (v) => { dialogOpen = !!v; for (const fn of Array.from(subs)) { try { fn(); } catch {} } };
    const getOpen = () => dialogOpen;
    const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };
    function useDialogOpen() {
      if (typeof React.useSyncExternalStore === 'function') return React.useSyncExternalStore(subscribe, getOpen);
      const [v, setV] = React.useState(getOpen());
      React.useEffect(() => subscribe(() => setV(getOpen())), []);
      return v;
    }

    const workspaces = ctx.get('workspaces');
    const sessions = ctx.get('sessions');
    const timer = ctx.get('timer');

    async function openWorkspace(workspaceId) {
      if (!workspaces) return false;
      for (let i = 0; i < 40; i++) {
        try {
          const sessionId = await workspaces.connectWorkspace(workspaceId);
          if (sessions && sessionId) sessions.open(sessionId);
          return true;
        } catch (e) {
          if (i === 39) return false;
          if (timer) { try { await timer.timeout(150); } catch {} }
        }
      }
      return false;
    }

    const el = React.createElement;

    function AddButton(props) {
      const wide = !!props.wide;
      return el('button', {
        type: 'button',
        className: 'wslwk-addbtn' + (wide ? '' : ' rail'),
        title: '添加/管理工作区（Windows / WSL）',
        onClick: () => setOpen(true),
      }, wide ? '＋ 工作区' : '＋');
    }

    function WorkspaceDialog() {
      const open = useDialogOpen();
      const [step, setStep] = React.useState('choose');
      const [error, setError] = React.useState(null);
      const [busy, setBusy] = React.useState(false);
      const [winPath, setWinPath] = React.useState('');

      React.useEffect(() => {
        if (open) { setStep('choose'); setError(null); setBusy(false); setWinPath(''); }
      }, [open]);

      async function pickWindows() {
        setBusy(true); setError(null);
        try {
          const p = workspaces ? await workspaces.pickDirectory() : null;
          if (p) setWinPath(p);
        } catch (e) { setError(String((e && e.message) || e)); }
        setBusy(false);
      }

      async function confirmWindows() {
        if (!winPath) { setError('请先选择文件夹'); return; }
        setBusy(true); setError(null);
        try {
          const created = await host.call('wslwk/create', { kind: 'windows', winPath });
          const ok = await openWorkspace(created.workspaceId);
          if (ok) setOpen(false);
          else setError('工作区已创建，但打开会话失败（可稍后在列表中点击「打开」）');
        } catch (e) { setError(String((e && e.message) || e)); }
        setBusy(false);
      }

      if (!open) return null;

      const header = el('div', { className: 'wslwk-head' },
        el('div', { className: 'wslwk-title' }, '工作区管理'),
        el('button', { type: 'button', className: 'wslwk-close', onClick: () => setOpen(false) }, '✕')
      );

      let body;
      if (step === 'choose') {
        body = el('div', null,
          el('div', { className: 'wslwk-muted' }, '请选择要添加的工作区类型'),
          el('button', { type: 'button', className: 'wslwk-kind', onClick: () => setStep('windows') },
            el('div', { className: 'wslwk-k-title' }, '🪟 Windows 工作区'),
            el('div', { className: 'wslwk-k-sub' }, '选择 Windows 本地文件夹作为工作区')
          ),
          el('button', { type: 'button', className: 'wslwk-kind', onClick: () => setStep('wsl') },
            el('div', { className: 'wslwk-k-title' }, '🐧 WSL 工作区'),
            el('div', { className: 'wslwk-k-sub' }, '选择 WSL 发行版内的目录，默认使用 Linux 命令操作')
          )
        );
      } else if (step === 'windows') {
        body = el('div', null,
          el('button', { type: 'button', className: 'wslwk-linkbtn', onClick: () => setStep('choose') }, '← 返回'),
          el('div', { className: 'wslwk-sec' }, '🪟 Windows 工作区'),
          el('button', { type: 'button', className: 'wslwk-btn', disabled: busy, onClick: pickWindows }, '选择文件夹...'),
          winPath ? el('div', { className: 'wslwk-muted' }, '已选择: ' + winPath) : null,
          error ? el('div', { className: 'wslwk-err' }, String(error)) : null,
          el('div', { className: 'wslwk-actions' },
            el('button', { type: 'button', className: 'wslwk-btn primary', disabled: busy || !winPath, onClick: confirmWindows }, busy ? '处理中...' : '确认添加'),
            el('button', { type: 'button', className: 'wslwk-btn', disabled: busy, onClick: () => setStep('choose') }, '取消')
          )
        );
      } else {
        body = el('div', { className: 'wslwk-muted' }, '该流程即将在后续提交中实现');
      }

      return el('div', {
        className: 'wslwk-backdrop',
        onClick: (e) => { if (e.target === e.currentTarget && !busy) setOpen(false); },
      }, el('div', { className: 'wslwk-card' }, header, body));
    }

    const slots = ctx.get('slots');
    if (!slots) return;
    slots.inject('sidebar.footer.action', () => slots.register(
      { name: 'sidebar.footer.action', id: 'wslwk-add', order: 30, label: () => '工作区' },
      (props) => el(AddButton, { wide: props.wide })
    ));
    slots.inject('shell.overlay', () => slots.register(
      { name: 'shell.overlay', id: 'wslwk-dialog', order: 40 },
      () => el(WorkspaceDialog, {})
    ));
  },
};
