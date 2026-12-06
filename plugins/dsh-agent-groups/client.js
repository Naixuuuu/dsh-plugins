window.__ModuleLoader__.load({
  id: 'dsh-agent-groups',
  factory: require => {
    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useMemo, useRef, useState } = React;

    const css = `
      .ag-dock{display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:12px;line-height:1.4;
        border:1px solid var(--dsw-alias-border-l2,#c8cbd3);border-radius:999px;padding:4px 10px;background:transparent;
        color:var(--dsw-alias-label-secondary,inherit);cursor:pointer;white-space:nowrap}
      .ag-dock:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(110,125,180,.12));color:var(--dsw-alias-label-primary,inherit)}
      .ag-dock[data-open="true"]{background:var(--dsw-alias-interactive-bg-hover,rgba(110,125,180,.12));color:var(--dsw-alias-label-primary,inherit)}
      .ag-dock .ag-caret{font-size:10px;opacity:.7;line-height:1}
      .ag-dock .ag-dot{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-business-primary,#596fa9)}
      .ag-topbar{display:flex;flex-direction:column;flex:none;width:100%;min-width:0;
        border-bottom:1px solid var(--dsw-alias-border-l1,#e2e5ec);background:var(--dsw-alias-bg-base,transparent)}
      .ag-topbar-row{display:flex;align-items:center;gap:8px;padding:6px 28px 6px 20px}
      .ag-topbar-body{padding:0 28px 10px 20px}
      .ag-panel{width:100%;min-width:0;max-height:min(52vh,480px);display:flex;flex-direction:column;overflow:hidden;
        background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#1b1f27);
        border:1px solid var(--dsw-alias-border-l1,#e2e5ec);border-radius:var(--dsw-radius-panel,14px);
        box-shadow:var(--dsw-elevation-raised,0 10px 30px rgba(10,16,28,.16));font-size:13px;line-height:1.55}
      .ag-panel *{box-sizing:border-box}
      .ag-head{display:flex;align-items:flex-start;gap:10px;padding:16px 18px;border-bottom:1px solid var(--dsw-alias-border-l1,#e2e5ec)}
      .ag-head h2{font-size:16px;font-weight:650;margin:0}
      .ag-head .ag-sub{font-size:12px;color:var(--dsw-alias-label-secondary,#5d6472);margin-top:2px}
      .ag-spacer{flex:1}
      .ag-x{border:0;background:transparent;color:inherit;font:inherit;font-size:20px;line-height:1;cursor:pointer;padding:2px 8px;border-radius:8px}
      .ag-x:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(110,125,180,.12))}
      .ag-tabs{display:flex;gap:4px;padding:10px 18px 0;border-bottom:1px solid var(--dsw-alias-border-l1,#e2e5ec)}
      .ag-tab{border:1px solid transparent;border-bottom:0;background:transparent;color:var(--dsw-alias-label-secondary,#5d6472);
        font:inherit;padding:7px 12px;border-radius:9px 9px 0 0;cursor:pointer}
      .ag-tab[data-active="true"]{background:var(--dsw-alias-bg-layer-2,#f5f7fa);color:var(--dsw-alias-label-primary,#1b1f27);
        border-color:var(--dsw-alias-border-l1,#e2e5ec);font-weight:600}
      .ag-body{padding:14px 18px 20px;overflow:auto;min-height:0}
      .ag-note{font-size:12px;color:var(--dsw-alias-label-secondary,#5d6472);margin:0 0 12px}
      .ag-card{border:1px solid var(--dsw-alias-border-l1,#e2e5ec);border-radius:12px;padding:12px 14px;margin-bottom:12px;
        background:var(--dsw-alias-bg-layer-2,#f7f8fb)}
      .ag-card-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
      .ag-card-head strong{font-size:13.5px}
      .ag-badge{font-size:11px;border-radius:999px;padding:1px 8px;background:var(--dsw-alias-interactive-bg-hover,rgba(110,125,180,.14));
        color:var(--dsw-alias-label-secondary,#5d6472)}
      .ag-grow{flex:1;min-width:0}
      .ag-switch{position:relative;flex:0 0 auto;width:36px;height:20px;padding:2px;border:0;border-radius:999px;
        background:var(--dsw-alias-border-l3,#c8cbd3);cursor:pointer}
      .ag-switch[aria-checked="true"]{background:var(--dsw-alias-brand-primary,#596fa9)}
      .ag-switch:disabled{opacity:.5;cursor:default}
      .ag-switch:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary,#596fa9));outline-offset:2px}
      .ag-thumb{display:block;width:16px;height:16px;border-radius:50%;background:var(--dsw-alias-label-primary-foreground,#fff);transition:transform .12s ease}
      .ag-switch[aria-checked="true"] .ag-thumb{transform:translateX(16px)}
      .ag-btn{font:inherit;font-size:12px;border:1px solid var(--dsw-alias-border-l2,#c8cbd3);border-radius:8px;padding:5px 10px;
        background:transparent;color:inherit;cursor:pointer;white-space:nowrap}
      .ag-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(110,125,180,.12))}
      .ag-btn:disabled{opacity:.45;cursor:default}
      .ag-btn[data-variant="primary"]{background:var(--dsw-alias-button-primary-fill,#596fa9);border-color:var(--dsw-alias-button-primary-fill,#596fa9);
        color:var(--dsw-alias-label-primary-foreground,#fff);font-weight:600}
      .ag-btn[data-variant="danger"]{color:var(--dsw-alias-state-error-primary,#c33e4c)}
      .ag-field{display:flex;flex-direction:column;gap:4px;margin-top:9px}
      .ag-field > label{font-size:11.5px;color:var(--dsw-alias-label-secondary,#5d6472)}
      .ag-field > label .ag-hint{color:var(--dsw-alias-label-tertiary,#8b93a3);margin-left:6px}
      .ag-input,.ag-textarea{width:100%;font:inherit;font-size:12.5px;color:inherit;background:var(--dsw-alias-bg-layer-1,#fff);
        border:1px solid var(--dsw-alias-border-l2,#c8cbd3);border-radius:8px;padding:7px 9px}
      .ag-input:focus-visible,.ag-textarea:focus-visible{outline:none;border-color:var(--dsw-alias-state-business-primary,#596fa9)}
      .ag-textarea{resize:vertical;min-height:96px;line-height:1.55}
      .ag-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
      .ag-member{border-top:1px dashed var(--dsw-alias-border-l1,#e2e5ec);padding:10px 0 2px;margin-top:10px}
      .ag-member-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      .ag-member-title{font-weight:600;font-size:12.5px}
      .ag-code{font-family:ui-monospace,Consolas,monospace;font-size:11.5px;color:var(--dsw-alias-label-secondary,#5d6472)}
      .ag-error{color:var(--dsw-alias-state-error-primary,#c33e4c);font-size:12px;margin-top:8px;overflow-wrap:anywhere}
      .ag-ok{color:var(--dsw-alias-state-success-primary,#2f8a5b);font-size:12px;margin-top:8px}
      .ag-opt{margin-top:10px;border:1px solid var(--dsw-alias-border-l1,#e2e5ec);border-radius:10px;padding:10px;
        background:var(--dsw-alias-bg-layer-1,#fff)}
      .ag-empty{text-align:center;padding:26px 10px;color:var(--dsw-alias-label-secondary,#5d6472)}
      .ag-foot{display:flex;gap:8px;align-items:center;padding:12px 18px;border-top:1px solid var(--dsw-alias-border-l1,#e2e5ec)}
      .ag-spin{display:inline-block;width:11px;height:11px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;
        animation:ag-spin .8s linear infinite;vertical-align:-1px}
      @keyframes ag-spin{to{transform:rotate(360deg)}}
      .ag-mini{font-size:11px;color:var(--dsw-alias-label-tertiary,#8b93a3)}
      .ag-preview{margin-top:12px;border:1px solid var(--dsw-alias-border-l1,#e2e5ec);border-radius:10px;padding:10px 12px;
        background:var(--dsw-alias-bg-layer-1,#fff)}
      .ag-preview summary{cursor:pointer;font-size:12px;color:var(--dsw-alias-label-secondary,#5d6472)}
      .ag-pre{margin:8px 0 0;padding:10px;border-radius:8px;background:var(--dsw-alias-bg-layer-2,#f5f7fa);
        font-family:ui-monospace,Consolas,monospace;font-size:11.5px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere;
        max-height:260px;overflow:auto;color:var(--dsw-alias-label-primary,#1b1f27)}
      .ag-folder{border:1px solid var(--dsw-alias-border-l1,#e2e5ec);border-radius:12px;margin-bottom:10px;
        background:var(--dsw-alias-bg-layer-2,#f7f8fb);overflow:hidden}
      .ag-folder>summary{cursor:pointer;padding:9px 12px;font-size:12.5px;font-weight:600;display:flex;align-items:center;gap:8px;
        list-style:none;color:var(--dsw-alias-label-primary,#1b1f27)}
      .ag-folder>summary::-webkit-details-marker{display:none}
      .ag-folder>summary::before{content:'▸';font-size:10px;opacity:.65}
      .ag-folder[open]>summary::before{content:'▾'}
      .ag-folder-body{padding:0 10px 10px}
      .ag-folder .ag-card{background:var(--dsw-alias-bg-layer-1,#fff)}
      .ag-select{font:inherit;font-size:12.5px;color:inherit;background:var(--dsw-alias-bg-layer-1,#fff);
        border:1px solid var(--dsw-alias-border-l2,#c8cbd3);border-radius:8px;padding:6px 8px;min-width:120px}
      .ag-select:focus-visible{outline:none;border-color:var(--dsw-alias-state-business-primary,#596fa9)}
      .ag-flowcard{border:1px solid var(--dsw-alias-border-l1,#e2e5ec);border-radius:12px;padding:10px 12px;margin-bottom:10px;
        background:var(--dsw-alias-bg-layer-2,#f7f8fb)}
      .ag-step{border:1px solid var(--dsw-alias-border-l1,#e2e5ec);border-radius:10px;padding:10px;margin-top:8px;
        background:var(--dsw-alias-bg-layer-1,#fff)}
      .ag-step-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    `;

    // ---------------------------------------------------------------- primitives

    function messageOf(error) {
      return error && typeof error.message === 'string' ? error.message : String(error);
    }

    function Switch({ checked, onChange, label, disabled }) {
      return h('button', {
        type: 'button', className: 'ag-switch', role: 'switch',
        'aria-checked': checked ? 'true' : 'false', 'aria-label': label || undefined, disabled,
        onClick: () => onChange(!checked),
      }, h('span', { className: 'ag-thumb' }));
    }

    function Field({ label, hint, children }) {
      return h('div', { className: 'ag-field' },
        h('label', null, label, hint ? h('span', { className: 'ag-hint' }, hint) : null),
        children);
    }

    function Input({ value, onChange, placeholder, list }) {
      return h('input', {
        className: 'ag-input', value: value || '', placeholder: placeholder || undefined, list: list || undefined,
        onChange: event => onChange(event.target.value),
      });
    }

    function Select({ value, onChange, options }) {
      return h('select', {
        className: 'ag-select', value: value || '',
        onChange: event => onChange(event.target.value),
      }, options.map(option => h('option', { key: option.value, value: option.value }, option.label)));
    }

    function Textarea({ value, onChange, rows, placeholder, readOnly }) {
      return h('textarea', {
        className: 'ag-textarea', value: value || '', rows: rows || 5, readOnly: readOnly === true,
        placeholder: placeholder || undefined,
        onChange: event => onChange(event.target.value),
      });
    }

    function Button({ children, onClick, variant, disabled, title }) {
      return h('button', {
        type: 'button', className: 'ag-btn', 'data-variant': variant, disabled, title: title || undefined, onClick,
      }, children);
    }

    // --------------------------------------------------------------------- drawer

    // The panel is one in-flow block inside the top bar, so the transcript keeps its
    // own space instead of being covered by a modal.
    function Drawer({ title, subtitle, onClose, children, footer }) {
      const ref = useRef(null);
      const closeRef = useRef(onClose);
      closeRef.current = onClose;
      useEffect(() => {
        const onKey = event => {
          if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeRef.current(); }
        };
        document.addEventListener('keydown', onKey, true);
        return () => document.removeEventListener('keydown', onKey, true);
      }, []);
      const head = h('div', { className: 'ag-head' },
        h('div', null,
          h('h2', null, title),
          subtitle ? h('div', { className: 'ag-sub' }, subtitle) : null),
        h('div', { className: 'ag-spacer' }),
        h('button', { type: 'button', className: 'ag-x', 'aria-label': '关闭', onClick: onClose }, '×'));
      return h('div', {
        className: 'ag-panel', role: 'dialog', 'aria-label': title, tabIndex: -1, ref,
      }, head, children, footer || null);
    }

    // --------------------------------------------------------------------- panel

    const TABS = [
      { id: 'use', label: '本会话' },
      { id: 'edit', label: '编辑定义' },
      { id: 'flow', label: '流程' },
    ];

    function AgentGroupsDialog({ sessionId, rpc, onClose }) {
      const [tab, setTab] = useState('use');
      const [loading, setLoading] = useState(true);
      const [error, setError] = useState('');
      const [notice, setNotice] = useState('');
      const [groups, setGroups] = useState([]);
      const [collections, setCollections] = useState([]);
      const [flows, setFlows] = useState([]);
      const [flowText, setFlowText] = useState('');
      const [session, setSession] = useState({ enabled: [], allowNewAgents: true, flowId: '' });
      const [roster, setRoster] = useState('');
      const [meta, setMeta] = useState({});
      const [dirty, setDirty] = useState(false);
      const [busy, setBusy] = useState(false);
      const [openGroup, setOpenGroup] = useState(-1);
      const [openAgent, setOpenAgent] = useState('');
      const [openFlow, setOpenFlow] = useState(-1);
      const [optimizing, setOptimizing] = useState({});
      const timers = useRef({});

      const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
          const state = await rpc('state', { sessionId });
          setGroups(state.groups || []);
          setCollections(state.collections || []);
          setFlows(state.flows || []);
          setFlowText(state.flow || '');
          setSession(state.session || { enabled: [], allowNewAgents: true, flowId: '' });
          setRoster(state.roster || '');
          setMeta(state.meta || {});
          setDirty(false);
        } catch (failure) {
          setError(messageOf(failure));
        } finally {
          setLoading(false);
        }
      }, [rpc, sessionId]);

      useEffect(() => { load(); }, [load]);

      useEffect(() => {
        const running = timers.current;
        return () => {
          Object.keys(running).forEach(key => clearInterval(running[key]));
        };
      }, []);

      const flushSession = useCallback(async next => {
        setSession(next);
        try {
          const state = await rpc('session', {
            sessionId, enabled: next.enabled, allowNewAgents: next.allowNewAgents, flowId: next.flowId,
          });
          setSession(state.session || next);
          setRoster(state.roster || '');
          setFlowText(state.flow || '');
          setError('');
        } catch (failure) {
          setError(messageOf(failure));
        }
      }, [rpc, sessionId]);

      const resetSession = useCallback(async () => {
        setError('');
        setNotice('');
        try {
          const state = await rpc('session/reset', { sessionId });
          setSession(state.session || { enabled: [], allowNewAgents: true, flowId: '' });
          setRoster(state.roster || '');
          setFlowText(state.flow || '');
          setNotice('已恢复本会话默认开关。');
        } catch (failure) {
          setError(messageOf(failure));
        }
      }, [rpc, sessionId]);

      const toggleGroup = useCallback(groupId => {
        const enabled = session.enabled.indexOf(groupId) >= 0
          ? session.enabled.filter(id => id !== groupId)
          : session.enabled.concat([groupId]);
        flushSession({ enabled, allowNewAgents: session.allowNewAgents, flowId: session.flowId });
      }, [session, flushSession]);

      const toggleAllow = useCallback(value => {
        flushSession({ enabled: session.enabled, allowNewAgents: value, flowId: session.flowId });
      }, [session, flushSession]);

      const selectFlow = useCallback(flowId => {
        flushSession({ enabled: session.enabled, allowNewAgents: session.allowNewAgents, flowId });
        setNotice(flowId === '' ? '本会话不再使用流程。' : '本会话流程已切换，下一步系统提示词就会带上它。');
      }, [session, flushSession]);

      const save = useCallback(async () => {
        setBusy(true);
        setError('');
        setNotice('');
        try {
          const state = await rpc('save', { sessionId, groups, collections, flows });
          setGroups(state.groups || groups);
          setCollections(state.collections || collections);
          setFlows(state.flows || flows);
          setSession(state.session || session);
          setRoster(state.roster || '');
          setFlowText(state.flow || '');
          setDirty(false);
          setNotice('已保存。新的派活立即使用新配置；已创建的子 Agent 不受影响。');
        } catch (failure) {
          setError(messageOf(failure));
        } finally {
          setBusy(false);
        }
      }, [rpc, sessionId, groups, collections, flows, session]);

      const patchGroup = useCallback((index, patch) => {
        setGroups(current => current.map((group, i) => (i === index ? Object.assign({}, group, patch) : group)));
        setDirty(true);
      }, []);

      const patchAgent = useCallback((groupIndex, agentIndex, patch) => {
        setGroups(current => current.map((group, i) => {
          if (i !== groupIndex) return group;
          const agents = group.agents.map((agent, j) => (j === agentIndex ? Object.assign({}, agent, patch) : agent));
          return Object.assign({}, group, { agents });
        }));
        setDirty(true);
      }, []);

      const addGroup = useCallback(() => {
        setGroups(current => {
          let index = current.length + 1;
          while (current.some(group => group.id === 'group-' + index)) index += 1;
          const next = current.concat([{
            id: 'group-' + index, name: '新组 ' + index, description: '', enabledByDefault: false, agents: [],
          }]);
          setOpenGroup(next.length - 1);
          return next;
        });
        setDirty(true);
        setTab('edit');
      }, []);

      const removeGroup = useCallback(index => {
        setGroups(current => current.filter((_, i) => i !== index));
        setDirty(true);
        setOpenGroup(-1);
        setOpenAgent('');
      }, []);

      const addAgent = useCallback(groupIndex => {
        setGroups(current => current.map((group, i) => {
          if (i !== groupIndex) return group;
          let index = group.agents.length + 1;
          while (group.agents.some(agent => agent.name === 'agent-' + index)) index += 1;
          const agents = group.agents.concat([{
            id: 'agent-' + index, name: 'agent-' + index, title: '', purpose: '', when: '',
            prompt: '', provider: '', model: '', effort: '', preset: '',
          }]);
          setOpenAgent(group.id + '/agent-' + index);
          return Object.assign({}, group, { agents });
        }));
        setDirty(true);
      }, []);

      const removeAgent = useCallback((groupIndex, agentIndex) => {
        setGroups(current => current.map((group, i) => {
          if (i !== groupIndex) return group;
          return Object.assign({}, group, { agents: group.agents.filter((_, j) => j !== agentIndex) });
        }));
        setDirty(true);
        setOpenAgent('');
      }, []);

      // --------------------------------------------------- collections & flows

      const patchCollection = useCallback((index, patch) => {
        setCollections(current => current.map((item, i) => (i === index ? Object.assign({}, item, patch) : item)));
        setDirty(true);
      }, []);

      const addCollection = useCallback(() => {
        setCollections(current => {
          let index = current.length + 1;
          while (current.some(item => item.id === 'collection-' + index)) index += 1;
          return current.concat([{ id: 'collection-' + index, name: '新集合 ' + index }]);
        });
        setDirty(true);
      }, []);

      const removeCollection = useCallback(index => {
        setCollections(current => {
          const removed = current[index];
          if (removed !== undefined) {
            setGroups(groupsNow => groupsNow.map(group => (
              group.collection === removed.id ? Object.assign({}, group, { collection: '' }) : group
            )));
          }
          return current.filter((_, i) => i !== index);
        });
        setDirty(true);
      }, []);

      const patchFlow = useCallback((index, patch) => {
        setFlows(current => current.map((flow, i) => (i === index ? Object.assign({}, flow, patch) : flow)));
        setDirty(true);
      }, []);

      const addFlow = useCallback(() => {
        setFlows(current => {
          let index = current.length + 1;
          while (current.some(flow => flow.id === 'flow-' + index)) index += 1;
          const next = current.concat([{
            id: 'flow-' + index,
            name: '新流程 ' + index,
            description: '',
            steps: [{
              id: 'step-1', title: '第一步', owner: '', task: '', acceptance: '', dependsOn: [],
            }],
          }]);
          setOpenFlow(next.length - 1);
          return next;
        });
        setDirty(true);
        setTab('flow');
      }, []);

      const removeFlow = useCallback(index => {
        setFlows(current => current.filter((_, i) => i !== index));
        setDirty(true);
        setOpenFlow(-1);
      }, []);

      const patchStep = useCallback((flowIndex, stepIndex, patch) => {
        setFlows(current => current.map((flow, i) => {
          if (i !== flowIndex) return flow;
          const steps = flow.steps.map((step, j) => (j === stepIndex ? Object.assign({}, step, patch) : step));
          return Object.assign({}, flow, { steps });
        }));
        setDirty(true);
      }, []);

      const addStep = useCallback(flowIndex => {
        setFlows(current => current.map((flow, i) => {
          if (i !== flowIndex) return flow;
          let index = flow.steps.length + 1;
          while (flow.steps.some(step => step.id === 'step-' + index)) index += 1;
          return Object.assign({}, flow, {
            steps: flow.steps.concat([{
              id: 'step-' + index, title: '步骤 ' + index, owner: '', task: '', acceptance: '', dependsOn: [],
            }]),
          });
        }));
        setDirty(true);
      }, []);

      const removeStep = useCallback((flowIndex, stepIndex) => {
        setFlows(current => current.map((flow, i) => {
          if (i !== flowIndex) return flow;
          return Object.assign({}, flow, { steps: flow.steps.filter((_, j) => j !== stepIndex) });
        }));
        setDirty(true);
      }, []);

      const stopPolling = useCallback(key => {
        if (timers.current[key]) clearInterval(timers.current[key]);
        delete timers.current[key];
      }, []);

      const setOptimizeState = useCallback((key, value) => {
        setOptimizing(current => {
          const next = Object.assign({}, current);
          next[key] = value;
          return next;
        });
      }, []);

      const startOptimize = useCallback(async (groupIndex, agentIndex) => {
        const group = groups[groupIndex];
        const agent = group && group.agents[agentIndex];
        if (!group || !agent) return;
        const key = group.id + '/' + agent.name;
        setError('');
        setNotice('');
        setOptimizeState(key, { status: 'starting', text: '', error: '' });
        try {
          const started = await rpc('optimize/start', { sessionId, groupId: group.id, agentName: agent.name });
          setOptimizeState(key, { status: 'running', child: started.child, text: '', error: '' });
          stopPolling(key);
          timers.current[key] = setInterval(async () => {
            try {
              const status = await rpc('optimize/status', { key: started.key, sessionId });
              if (status.status === 'running') return;
              stopPolling(key);
              setOptimizeState(key, {
                status: status.status, text: status.text || '', error: status.error || '', child: started.child,
              });
            } catch (failure) {
              stopPolling(key);
              setOptimizeState(key, { status: 'error', text: '', error: messageOf(failure) });
            }
          }, 1500);
        } catch (failure) {
          setOptimizeState(key, { status: 'error', text: '', error: messageOf(failure) });
        }
      }, [groups, rpc, sessionId, stopPolling, setOptimizeState]);

      const applyOptimized = useCallback((groupIndex, agentIndex, text) => {
        patchAgent(groupIndex, agentIndex, { prompt: text });
        setNotice('已填入编辑器，记得点「保存定义」。');
      }, [patchAgent]);

      const enabledCount = useMemo(() => {
        let count = 0;
        groups.forEach(group => {
          if (session.enabled.indexOf(group.id) >= 0) count += group.agents.length;
        });
        return count;
      }, [groups, session.enabled]);

      // ------------------------------------------------------------- rendering

      function renderUseCard(group) {
        const on = session.enabled.indexOf(group.id) >= 0;
        const head = h('div', { className: 'ag-card-head' },
          h(Switch, { checked: on, onChange: () => toggleGroup(group.id), label: group.name }),
          h('div', { className: 'ag-grow' },
            h('strong', null, group.name),
            h('span', { className: 'ag-code', style: { marginLeft: 8 } }, group.id),
            h('div', { className: 'ag-mini' }, group.description || '（无组说明）')),
          h('span', { className: 'ag-badge' }, group.agents.length + ' 名成员'));
        const rows = group.agents.map(agent => h('div', { key: agent.name, className: 'ag-mini', style: { padding: '2px 0' } },
          h('span', { className: 'ag-code' }, group.id + '/' + agent.name),
          ' · ' + (agent.title || '（未填标题）'),
          agent.model
            ? ' · 模型 ' + (agent.provider ? agent.provider + '/' : '') + agent.model
            : ' · 继承父会话模型'));
        const members = rows.length === 0
          ? h('div', { className: 'ag-mini', style: { marginTop: 6 } }, '这组还没有成员。')
          : h('div', { style: { marginTop: 8 } }, rows);
        return h('div', { className: 'ag-card', key: group.id }, head, members);
      }

      function renderUseFolders() {
        const buckets = collections.map(collection => ({
          key: collection.id,
          name: collection.name,
          groups: groups.filter(group => group.collection === collection.id),
        }));
        const known = collections.map(collection => collection.id);
        const loose = groups.filter(group => group.collection === '' || known.indexOf(group.collection) < 0);
        if (loose.length > 0) buckets.push({ key: '__loose', name: '未分组', groups: loose });
        return buckets.map(bucket => h('details', {
          key: bucket.key, className: 'ag-folder', open: true,
        },
        h('summary', null, bucket.name, h('span', { className: 'ag-badge' }, bucket.groups.length + ' 组')),
        h('div', { className: 'ag-folder-body' }, bucket.groups.map(renderUseCard))));
      }

      function renderUse() {
        const master = h('div', { className: 'ag-card' },
          h('div', { className: 'ag-card-head' },
            h(Switch, {
              checked: session.allowNewAgents !== false,
              onChange: toggleAllow,
              label: '允许主 Agent 新建子 Agent',
            }),
            h('div', { className: 'ag-grow' },
              h('strong', null, '允许主 Agent 新建子 Agent'),
              h('div', { className: 'ag-mini' },
                '关闭后，主 Agent 不能调用 team_delegate、subagent、subagent_fork 或 workflow，只能自己完成。')),
            h(Button, { onClick: resetSession }, '恢复默认')));
        const flowOptions = [{ value: '', label: '（不使用流程）' }].concat(
          flows.map(flow => ({ value: flow.id, label: flow.name + '（' + flow.steps.length + ' 步）' })),
        );
        const flowRow = h('div', { className: 'ag-card' },
          h('div', { className: 'ag-card-head' },
            h('div', { className: 'ag-grow' },
              h('strong', null, '本会话流程'),
              h('div', { className: 'ag-mini' },
                flows.length === 0
                  ? '还没有保存的流程。到「流程」页新建后，这里就能选。'
                  : '选中后流程会作为独立段落注入系统提示词，主 Agent 按步骤派活。')),
            h(Select, { value: session.flowId || '', onChange: selectFlow, options: flowOptions })));
        const list = groups.length === 0
          ? [h('div', { key: 'empty', className: 'ag-empty' }, '还没有 Agent 组。切到「编辑定义」新建一组。')]
          : (collections.length === 0 ? groups.map(renderUseCard) : renderUseFolders());
        const copy = async () => {
          try {
            await navigator.clipboard.writeText(roster + (flowText === '' ? '' : '\n\n' + flowText));
            setNotice('队伍说明已复制。');
          } catch (failure) {
            setError('复制失败：' + messageOf(failure));
          }
        };
        const preview = h('details', { className: 'ag-preview' },
          h('summary', null, '主 Agent 看到的队伍说明（roster）'),
          h('div', { className: 'ag-row', style: { marginTop: 8 } },
            h(Button, { onClick: copy, disabled: roster === '' && flowText === '' }, '复制')),
          h('pre', { className: 'ag-pre' },
            (roster === '' ? '（本会话没有注入队伍说明）' : roster)
            + (flowText === '' ? '' : '\n\n' + flowText)));
        return h('div', null,
          h('p', { className: 'ag-note' },
            '这些开关只影响本会话：关闭的组不会出现在主 Agent 的队伍说明里，也无法派活。当前可用成员 ' +
            enabledCount + ' 个。'),
          master,
          flowRow,
          list,
          preview);
      }

      function renderAgentEditor(group, agent, groupIndex, agentIndex, key) {
        const state = optimizing[key];
        const running = state && (state.status === 'starting' || state.status === 'running');
        const nameField = h('div', { style: { flex: '1 1 180px' } },
          h(Field, { label: '成员名', hint: '派活地址用' },
            h(Input, {
              value: agent.name,
              onChange: value => patchAgent(groupIndex, agentIndex, { name: value }),
            })));
        const titleField = h('div', { style: { flex: '1 1 180px' } },
          h(Field, { label: '标题' },
            h(Input, {
              value: agent.title, placeholder: '如：只读评审',
              onChange: value => patchAgent(groupIndex, agentIndex, { title: value }),
            })));
        const providerField = h('div', { style: { flex: '1 1 120px' } },
          h(Field, { label: 'provider', hint: '留空=继承' },
            h(Input, {
              value: agent.provider, placeholder: 'deepseek', list: 'ag-providers',
              onChange: value => patchAgent(groupIndex, agentIndex, { provider: value }),
            })));
        const modelField = h('div', { style: { flex: '1 1 160px' } },
          h(Field, { label: 'model', hint: '留空=继承父会话' },
            h(Input, {
              value: agent.model, placeholder: 'deepseek-chat', list: 'ag-models',
              onChange: value => patchAgent(groupIndex, agentIndex, { model: value }),
            })));
        const effortField = h('div', { style: { flex: '0 1 110px' } },
          h(Field, { label: 'effort', hint: '可选' },
            h(Input, {
              value: agent.effort, placeholder: 'high', list: 'ag-efforts',
              onChange: value => patchAgent(groupIndex, agentIndex, { effort: value }),
            })));
        const presetField = h('div', { style: { flex: '1 1 160px' } },
          h(Field, { label: '预设 id', hint: '可选：独立工具集' },
            h(Input, {
              value: agent.preset, placeholder: '如 standard',
              onChange: value => patchAgent(groupIndex, agentIndex, { preset: value }),
            })));
        const optimizeButton = h(Button, {
          onClick: () => startOptimize(groupIndex, agentIndex),
          disabled: running || dirty,
          title: dirty ? '先保存定义，再优化' : undefined,
        }, running ? h('span', null, h('span', { className: 'ag-spin' }), ' 优化中…') : 'AI 优化提示词');
        const runningNote = state && state.status === 'running'
          ? h('div', { className: 'ag-mini', style: { marginTop: 6 } },
            '优化子会话：' + (state.child || '') + '（可在子 Agent 目录打开，也可直接对话）')
          : null;
        const errorNote = state && state.error ? h('div', { className: 'ag-error' }, state.error) : null;
        const result = state && state.status === 'done'
          ? h('div', { className: 'ag-opt' },
            h('div', { className: 'ag-mini' }, '候选提示词'),
            h(Textarea, { value: state.text, readOnly: true, rows: 6 }),
            h('div', { className: 'ag-row', style: { marginTop: 8 } },
              h(Button, {
                variant: 'primary',
                onClick: () => applyOptimized(groupIndex, agentIndex, state.text),
              }, '替换当前提示词'),
              h(Button, {
                onClick: () => setOptimizing(current => {
                  const next = Object.assign({}, current);
                  delete next[key];
                  return next;
                }),
              }, '放弃')))
          : null;
        const optimizeBlock = state
          ? h('div', null, runningNote, errorNote, result)
          : null;
        return h('div', null,
          h('div', { className: 'ag-row' }, nameField, titleField),
          h(Field, { label: '职责', hint: '一两句话，写进队伍说明' },
            h(Input, {
              value: agent.purpose, placeholder: '如：只读评审，跑测试、看 diff、给结论，不改代码',
              onChange: value => patchAgent(groupIndex, agentIndex, { purpose: value }),
            })),
          h(Field, { label: '何时派它', hint: '可选' },
            h(Input, {
              value: agent.when, placeholder: '如：代码落地后需要独立验收时',
              onChange: value => patchAgent(groupIndex, agentIndex, { when: value }),
            })),
          h('div', { className: 'ag-row' }, providerField, modelField, effortField, presetField),
          h(Field, { label: '系统提示词', hint: '成员人格与工作方式' },
            h(Textarea, {
              value: agent.prompt, rows: 6,
              placeholder: '你是…；先…再…；交付时给出…',
              onChange: value => patchAgent(groupIndex, agentIndex, { prompt: value }),
            })),
          h('div', { className: 'ag-row', style: { marginTop: 8 } },
            optimizeButton,
            h('span', { className: 'ag-mini' },
              dirty
                ? '先点「保存定义」，优化会读取已保存的提示词'
                : '会开一个可见的子会话，跑完把候选提示词带回来')),
          optimizeBlock);
      }

      function renderAgentRow(group, agent, groupIndex, agentIndex) {
        const key = group.id + '/' + agent.name;
        const open = openAgent === key;
        const head = h('div', { className: 'ag-member-head' },
          h('span', { className: 'ag-member-title' }, agent.title || agent.name),
          h('span', { className: 'ag-code' }, key),
          h('div', { className: 'ag-grow' }),
          h(Button, { onClick: () => setOpenAgent(open ? '' : key) }, open ? '收起' : '编辑'),
          h(Button, { variant: 'danger', onClick: () => removeAgent(groupIndex, agentIndex) }, '删除'));
        return h('div', { className: 'ag-member', key },
          head,
          open ? renderAgentEditor(group, agent, groupIndex, agentIndex, key) : null);
      }

      function renderGroupEditor(group, groupIndex) {
        const nameBox = h('div', { style: { flex: '1 1 200px' } },
          h(Field, { label: '组名' },
            h(Input, { value: group.name, onChange: value => patchGroup(groupIndex, { name: value }) })));
        const idBox = h('div', { style: { flex: '1 1 140px' } },
          h(Field, { label: '组 id', hint: '小写字母/数字/连字符' },
            h(Input, { value: group.id, onChange: value => patchGroup(groupIndex, { id: value }) })));
        const collectionBox = h('div', { style: { flex: '1 1 160px' } },
          h(Field, { label: '所属集合', hint: '面板里按集合折叠' },
            h(Select, {
              value: group.collection || '',
              onChange: value => patchGroup(groupIndex, { collection: value }),
              options: [{ value: '', label: '（未分组）' }].concat(
                collections.map(item => ({ value: item.id, label: item.name })),
              ),
            })));
        const membersHead = h('div', { style: { marginTop: 12, display: 'flex', alignItems: 'center', gap: 8 } },
          h('strong', { style: { fontSize: 12.5 } }, '成员'),
          h('span', { className: 'ag-mini' }, '（' + group.agents.length + '）'),
          h('div', { className: 'ag-grow' }),
          h(Button, { onClick: () => addAgent(groupIndex) }, '+ 添加成员'));
        const members = group.agents.length === 0
          ? h('div', { className: 'ag-mini', style: { marginTop: 8 } }, '还没有成员，主 Agent 无法向这一组派活。')
          : group.agents.map((agent, agentIndex) => renderAgentRow(group, agent, groupIndex, agentIndex));
        return h('div', null,
          h('div', { className: 'ag-row', style: { marginTop: 10 } }, nameBox, idBox, collectionBox),
          h(Field, { label: '组说明' },
            h(Input, {
              value: group.description, placeholder: '这组负责什么，会写进主 Agent 的队伍说明',
              onChange: value => patchGroup(groupIndex, { description: value }),
            })),
          h('div', { style: { marginTop: 10 } },
            h(Switch, {
              checked: group.enabledByDefault === true,
              onChange: value => patchGroup(groupIndex, { enabledByDefault: value }),
              label: '新会话默认启用这一组',
            }),
            h('span', { className: 'ag-mini', style: { marginLeft: 8 } }, '新会话默认启用这一组')),
          membersHead,
          members);
      }

      function renderGroupCard(group, groupIndex) {
        const open = openGroup === groupIndex;
        const head = h('div', { className: 'ag-card-head' },
          h(Button, {
            onClick: () => {
              setOpenGroup(open ? -1 : groupIndex);
              setOpenAgent('');
            },
          }, open ? '收起' : '展开'),
          h('div', { className: 'ag-grow' },
            h('strong', null, group.name),
            ' ',
            h('span', { className: 'ag-code' }, group.id)),
          h(Button, { variant: 'danger', onClick: () => removeGroup(groupIndex) }, '删除组'));
        return h('div', { className: 'ag-card', key: group.id },
          head,
          open ? renderGroupEditor(group, groupIndex) : null);
      }

      function renderCollections() {
        const rows = collections.map((collection, index) => h('div', {
          className: 'ag-row', key: collection.id, style: { marginTop: 8 },
        },
        h('div', { style: { flex: '1 1 200px' } },
          h(Input, { value: collection.name, onChange: value => patchCollection(index, { name: value }) })),
        h('span', { className: 'ag-code' }, collection.id),
        h('span', { className: 'ag-mini' },
          groups.filter(group => group.collection === collection.id).length + ' 组'),
        h(Button, { variant: 'danger', onClick: () => removeCollection(index) }, '删除')));
        return h('div', { className: 'ag-card' },
          h('div', { className: 'ag-card-head' },
            h('div', { className: 'ag-grow' },
              h('strong', null, '组集合'),
              h('div', { className: 'ag-mini' },
                '集合只影响面板里的折叠分组（组太多时好找），不改变派活；一个组最多属于一个集合。')),
            h(Button, { onClick: addCollection }, '+ 新建集合')),
          collections.length === 0
            ? h('div', { className: 'ag-mini', style: { marginTop: 8 } }, '还没有集合；新建后可以在每个组里选择所属集合。')
            : rows);
      }

      function renderStepEditor(flow, flowIndex, step, stepIndex) {
        const titleField = h('div', { style: { flex: '1 1 200px' } },
          h(Field, { label: '标题' },
            h(Input, { value: step.title, onChange: value => patchStep(flowIndex, stepIndex, { title: value }) })));
        const ownerField = h('div', { style: { flex: '1 1 200px' } },
          h(Field, { label: '负责人', hint: '组id/成员名' },
            h(Input, {
              value: step.owner, placeholder: 'sci-design/planner', list: 'ag-owners',
              onChange: value => patchStep(flowIndex, stepIndex, { owner: value }),
            })));
        const acceptanceField = h(Field, { label: '验收', hint: '怎么算这一步完成' },
          h(Input, {
            value: step.acceptance, placeholder: '如：两版方案要素齐全且路线有实质差异',
            onChange: value => patchStep(flowIndex, stepIndex, { acceptance: value }),
          }));
        return h('div', { className: 'ag-step', key: step.id },
          h('div', { className: 'ag-step-head' },
            h('strong', null, (stepIndex + 1) + '. ' + (step.title || '（未命名）')),
            h('span', { className: 'ag-code' }, step.id),
            h('div', { className: 'ag-grow' }),
            h(Button, { variant: 'danger', onClick: () => removeStep(flowIndex, stepIndex) }, '删除')),
          h('div', { className: 'ag-row', style: { marginTop: 8 } }, titleField, ownerField),
          h(Field, { label: '任务', hint: '派给成员时附带的说明' },
            h(Textarea, {
              value: step.task, rows: 3,
              onChange: value => patchStep(flowIndex, stepIndex, { task: value }),
            })),
          acceptanceField);
      }

      function renderFlowCard(flow, index) {
        const open = openFlow === index;
        const selected = (session.flowId || '') === flow.id;
        const head = h('div', { className: 'ag-card-head' },
          h(Button, { onClick: () => setOpenFlow(open ? -1 : index) }, open ? '收起' : '编辑'),
          h('div', { className: 'ag-grow' },
            h('strong', null, flow.name),
            ' ',
            h('span', { className: 'ag-code' }, flow.id),
            h('div', { className: 'ag-mini' },
              (flow.description || '（无说明）') + ' · ' + flow.steps.length + ' 步'),
            selected ? h('div', { className: 'ag-ok' }, '本会话正在使用这个流程') : null),
          selected ? null : h(Button, { onClick: () => selectFlow(flow.id) }, '用于本会话'),
          h(Button, { variant: 'danger', onClick: () => removeFlow(index) }, '删除'));
        const body = open
          ? h('div', { style: { marginTop: 10 } },
            h('div', { className: 'ag-row' },
              h('div', { style: { flex: '1 1 200px' } },
                h(Field, { label: '流程名' },
                  h(Input, { value: flow.name, onChange: value => patchFlow(index, { name: value }) }))),
              h('div', { style: { flex: '1 1 140px' } },
                h(Field, { label: '流程 id', hint: '小写字母/数字/连字符' },
                  h(Input, { value: flow.id, onChange: value => patchFlow(index, { id: value }) })))),
            h(Field, { label: '流程说明' },
              h(Input, {
                value: flow.description, placeholder: '这套流程适合什么任务',
                onChange: value => patchFlow(index, { description: value }),
              })),
            h(Field, { label: '补充要求', hint: '会跟着流程写进系统提示词' },
              h(Textarea, {
                value: flow.notes, rows: 2,
                placeholder: '如：资源不可用（欠费）时立刻给用户发邮件告警',
                onChange: value => patchFlow(index, { notes: value }),
              })),
            flow.steps.map((step, stepIndex) => renderStepEditor(flow, index, step, stepIndex)),
            h('div', { className: 'ag-row', style: { marginTop: 8 } },
              h(Button, { onClick: () => addStep(index) }, '+ 添加步骤')))
          : null;
        return h('div', { className: 'ag-flowcard', key: flow.id }, head, body);
      }

      function renderFlows() {
        const cards = flows.map(renderFlowCard);
        const addRow = h('div', { className: 'ag-row', style: { marginTop: 4 } },
          h(Button, { onClick: addFlow }, '+ 新建流程'));
        const preview = h('details', { className: 'ag-preview' },
          h('summary', null, '主 Agent 看到的流程说明'),
          h('pre', { className: 'ag-pre' }, flowText === '' ? '（本会话没有选择流程）' : flowText));
        return h('div', null,
          h('p', { className: 'ag-note' },
            '流程会保存进同一个数据文件，可以存很多条；每个会话最多选一条，选中后作为独立段落注入系统提示词。'),
          cards,
          addRow,
          preview);
      }

      function renderEdit() {
        const cards = groups.map((group, index) => renderGroupCard(group, index));
        const addRow = h('div', { className: 'ag-row', style: { marginTop: 4 } },
          h(Button, { onClick: addGroup }, '+ 新建组'));
        return h('div', null,
          h('p', { className: 'ag-note' },
            '定义是全局的：所有会话共用这份名单，对话里只决定启用哪些组。' +
            '模型与提示词留空时，模型继承父会话，提示词只保留下面的角色说明。'),
          renderCollections(),
          cards,
          addRow);
      }

      const body = loading
        ? h('div', { className: 'ag-empty' }, h('span', { className: 'ag-spin' }), ' 读取配置…')
        : (tab === 'use' ? renderUse() : tab === 'flow' ? renderFlows() : renderEdit());

      const tabs = h('div', { className: 'ag-tabs' }, TABS.map(item => h('button', {
        key: item.id, type: 'button', className: 'ag-tab',
        'data-active': tab === item.id ? 'true' : 'false',
        onClick: () => setTab(item.id),
      }, item.label)));

      const footer = h('div', { className: 'ag-foot' },
        h('span', { className: 'ag-mini' }, dirty ? '有未保存的定义修改' : '定义已保存'),
        h('div', { className: 'ag-grow' }),
        tab === 'use' ? null : h(Button, { onClick: save, disabled: busy || !dirty, variant: 'primary' },
          busy ? '保存中…' : '保存定义'),
        h(Button, { onClick: onClose }, '关闭'));

      const ownerOptions = groups.flatMap(group => group.agents.map(agent => group.id + '/' + agent.name));
      const datalists = h('div', { style: { display: 'none' } },
        h('datalist', { id: 'ag-models' },
          ['deepseek-chat', 'deepseek-reasoner'].map(value => h('option', { key: value, value }))),
        h('datalist', { id: 'ag-providers' }, h('option', { value: 'deepseek' })),
        h('datalist', { id: 'ag-efforts' }, ['low', 'medium', 'high'].map(value => h('option', { key: value, value }))),
        h('datalist', { id: 'ag-owners' }, ownerOptions.map(value => h('option', { key: value, value }))));

      return h(Drawer, {
        title: 'Agent 组',
        subtitle: '选择本会话可用的组，编辑成员模型与提示词，控制是否允许派活。',
        onClose,
        footer,
      },
      tabs,
      h('div', { className: 'ag-body' },
        error ? h('div', { className: 'ag-error' }, error) : null,
        notice ? h('div', { className: 'ag-ok' }, notice) : null,
        body,
        meta.store
          ? h('div', { className: 'ag-mini', style: { marginTop: 14, overflowWrap: 'anywhere' } },
            '数据文件：' + meta.store + (meta.sessionKey ? ' · 本会话键：' + meta.sessionKey : ''))
          : null,
        datalists));
    }

    // ------------------------------------------------------------- dock entries

    // Two entries behind one open/closed store: the invisible `conversation.input.dock`
    // entry publishes the current Session, and the `conversation.hero.frame` layer draws
    // the bar at the top of the conversation (right under the header) with the panel below it.
    const overlay = {
      state: { open: false, sessionId: '' },
      listeners: new Set(),
      set(next) {
        overlay.state = Object.assign({}, overlay.state, next);
        overlay.listeners.forEach(listener => listener());
      },
      subscribe(listener) {
        overlay.listeners.add(listener);
        return () => overlay.listeners.delete(listener);
      },
    };

    function useOverlayState() {
      const [value, setValue] = useState(overlay.state);
      useEffect(() => overlay.subscribe(() => setValue(overlay.state)), []);
      return value;
    }

    // `conversation.session.header.actions` is a strictly Session-scoped list that is always
    // mounted (unlike the composer dock, which a takeover replaces); its `inject` factory is
    // the one place that receives the Session id. It renders nothing and only keeps the store
    // pointed at the current Session.
    function AgentGroupsSession({ sessionId }) {
      useEffect(() => {
        if (!sessionId) return;
        if (overlay.state.sessionId !== sessionId) overlay.set({ sessionId });
      }, [sessionId]);
      return null;
    }

    function AgentGroupsTopLayer({ hero, rpc, children, t }) {
      const state = useOverlayState();
      // The header entry publishes the Session id, but it can mount before the binding exists
      // (a fresh page load), leaving the store empty. The conversation body declares the id on
      // `data-conversation-session`, so the layer reads it from its own parent as a second,
      // load-order independent source.
      const [bodySessionId, setBodySessionId] = useState('');
      const nodeRef = useRef(null);
      const applyNode = useCallback(node => {
        nodeRef.current = node;
        const host = node === null ? null : node.parentElement;
        const found = host === null ? null : host.querySelector('[data-conversation-session]');
        const next = found === null ? '' : (found.getAttribute('data-conversation-session') || '');
        setBodySessionId(current => (current === next ? current : next));
      }, []);
      useEffect(() => {
        if (nodeRef.current !== null) applyNode(nodeRef.current);
      }, [hero, applyNode]);

      const sessionId = bodySessionId !== '' ? bodySessionId : (state.sessionId || '');
      const open = sessionId !== '' && state.open;
      const bar = (hero || sessionId === '')
        ? null
        : h('div', { className: 'ag-topbar' },
          h('div', { className: 'ag-topbar-row' },
            h('button', {
              type: 'button', className: 'ag-dock', 'data-open': open ? 'true' : 'false',
              title: open ? '收起 Agent 组面板' : 'Agent 组：选择本会话可用的组、编辑成员、控制派活',
              'aria-expanded': open ? 'true' : 'false',
              onClick: () => {
                if (overlay.state.sessionId !== sessionId) overlay.set({ sessionId });
                overlay.set(open ? { open: false } : { open: true });
              },
            },
            h('span', { className: 'ag-dot' }),
            t ? t('dock') : 'Agent 组',
            h('span', { className: 'ag-caret', 'aria-hidden': 'true' }, open ? '▾' : '▴'))),
          open
            ? h('div', { className: 'ag-topbar-body' },
              h(AgentGroupsDialog, {
                sessionId,
                rpc,
                onClose: () => overlay.set({ open: false }),
              }))
            : null);
      return h(React.Fragment, null,
        h('style', null, css),
        h('div', { ref: applyNode, style: { display: 'contents' } }, bar, children));
    }

    // -------------------------------------------------------------- plugin body

    const inject = ['slots', 'locale', 'connection'];

    function apply(ctx) {
      const rpc = async (endpoint, payload) => {
        const result = await ctx.connection.rpc.call('/api', 'agent-groups/' + endpoint, payload || {});
        if (!result || result.ok !== true) {
          const message = result && result.error && result.error.message
            ? result.error.message
            : 'Agent 组请求失败';
          throw new Error(message);
        }
        return result.value;
      };
      ctx.effect(() => ctx.locale.register('agent-groups', {
        zh: { dock: 'Agent 组' },
        en: { dock: 'Agent groups' },
      }));
      ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register({
        name: 'conversation.session.header.actions',
        id: 'agent-groups.session',
        order: 40,
        locale: 'agent-groups',
        inject: sessionId => ({ sessionId }),
      }, AgentGroupsSession));
      ctx.slots.inject('conversation.hero.frame', () => ctx.slots.register({
        name: 'conversation.hero.frame',
        id: 'agent-groups.top',
        locale: 'agent-groups',
        inject: () => ({ rpc }),
      }, AgentGroupsTopLayer));
    }

    return { apply, inject };
  },
});
