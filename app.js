// ==================== 数据管理 ====================
const STORE_KEY = 'automation_rules';

const TRIGGERS = {
  time: { label: '到达指定时间', icon: '⏰', config: [
    { key: 'time', type: 'time', label: '时间' },
    { key: 'repeat', type: 'select', label: '重复', options: ['一次', '每天', '工作日', '周末', '自定义'] }
  ]},
  wifi: { label: '连接到WiFi', icon: '📶', config: [
    { key: 'ssid', type: 'text', label: 'WiFi名称' }
  ]},
  location: { label: '到达/离开地点', icon: '📍', config: [
    { key: 'place', type: 'text', label: '地点' },
    { key: 'type', type: 'select', label: '类型', options: ['到达时', '离开时'] }
  ]},
  battery: { label: '电量低于', icon: '🔋', config: [
    { key: 'level', type: 'number', label: '电量(%)' }
  ]},
  charging: { label: '充电状态变化', icon: '🔌', config: [
    { key: 'state', type: 'select', label: '状态', options: ['开始充电', '停止充电'] }
  ]},
  app: { label: '打开应用', icon: '📱', config: [
    { key: 'appName', type: 'text', label: '应用名称' }
  ]},
  manual: { label: '手动触发', icon: '👆', config: [] }
};

const ACTIONS = {
  notify: { label: '发送通知', icon: '🔔', desc: '弹出一条通知提醒', params: [
    { key: 'title', type: 'text', label: '标题' },
    { key: 'content', type: 'text', label: '内容' }
  ]},
  wifi_on: { label: '开启WiFi', icon: '📶', desc: '打开WiFi开关', params: [] },
  wifi_off: { label: '关闭WiFi', icon: '📶', desc: '关闭WiFi开关', params: [] },
  bluetooth_on: { label: '开启蓝牙', icon: '🔵', desc: '打开蓝牙', params: [] },
  bluetooth_off: { label: '关闭蓝牙', icon: '🔵', desc: '关闭蓝牙', params: [] },
  dnd_on: { label: '开启勿扰', icon: '🌙', desc: '开启勿扰模式', params: [] },
  dnd_off: { label: '关闭勿扰', icon: '🌙', desc: '关闭勿扰模式', params: [] },
  brightness: { label: '调节亮度', icon: '☀️', desc: '设置屏幕亮度', params: [
    { key: 'level', type: 'number', label: '亮度(0-100)' }
  ]},
  volume: { label: '调节音量', icon: '🔊', desc: '设置媒体音量', params: [
    { key: 'level', type: 'number', label: '音量(0-100)' }
  ]},
  open_app: { label: '打开应用', icon: '📱', desc: '启动指定应用', params: [
    { key: 'appName', type: 'text', label: '应用名称' }
  ]},
  send_msg: { label: '发送消息', icon: '💬', desc: '发送短信/微信', params: [
    { key: 'target', type: 'text', label: '收件人' },
    { key: 'content', type: 'text', label: '消息内容' }
  ]},
  call: { label: '拨打电话', icon: '📞', desc: '拨打指定号码', params: [
    { key: 'number', type: 'text', label: '电话号码' }
  ]},
  alarm: { label: '设置闹钟', icon: '⏰', desc: '设置一个闹钟', params: [
    { key: 'time', type: 'time', label: '时间' }
  ]},
  wait: { label: '等待', icon: '⏳', desc: '延迟执行后续动作', params: [
    { key: 'seconds', type: 'number', label: '秒数' }
  ]}
};

const ICONS = ['🏠', '📱', '💼', '🌙', '☀️', '🚗', '📶', '🔋', '🔔', '⏰', '📍', '🎵', '📞', '💬', '🔵', '🎯', '🚀', '⚡'];

let rules = [];
let editingRule = null;
let currentFilter = 'all';
let searchQuery = '';

// ==================== 初始化 ====================
function init() {
  loadRules();
  renderList();
  bindEvents();
  updateStats();
  handleShortcut();
  initInstallPrompt();
}

// 处理 PWA shortcut 跳转（?action=new / settings）
function handleShortcut() {
  try {
    const p = new URLSearchParams(location.search);
    const a = p.get('action');
    if (a === 'new') openEditor(null);
    else if (a === 'settings') showPage('settings');
  } catch (e) {}
}

// PWA 安装提示
let deferredPrompt = null;
function initInstallPrompt() {
  const btn = document.getElementById('btnInstall');
  if (!btn) return;
  // 已在独立模式运行则不再显示
  if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone) {
    btn.style.display = 'none';
    return;
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    btn.style.display = '';
  });
  btn.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    try { await deferredPrompt.userChoice; } catch (e) {}
    deferredPrompt = null;
    btn.style.display = 'none';
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    btn.style.display = 'none';
    if (typeof showToast === 'function') showToast('已安装到主屏幕');
  });
}

function loadRules() {
  try {
    rules = JSON.parse(localStorage.getItem(STORE_KEY)) || [];
  } catch(e) { rules = []; }
}

function saveRules() {
  localStorage.setItem(STORE_KEY, JSON.stringify(rules));
  updateStats();
}

function updateStats() {
  const total = rules.length;
  const on = rules.filter(r => r.enabled).length;
  document.getElementById('statsText').textContent = `共 ${total} 条 · ${on} 条启用`;
}

// ==================== 页面切换 ====================
function showPage(name) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  if (name === 'list') document.getElementById('pageList').classList.add('active');
  else if (name === 'edit') document.getElementById('pageEdit').classList.add('active');
  else if (name === 'settings') document.getElementById('pageSettings').classList.add('active');

  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  if (name === 'list' || name === 'settings') {
    document.querySelector(`.nav-item[data-nav="${name}"]`).classList.add('active');
  }
}

// ==================== 列表渲染 ====================
function renderList() {
  const container = document.getElementById('ruleList');
  let filtered = rules;

  if (currentFilter === 'on') filtered = filtered.filter(r => r.enabled);
  else if (currentFilter === 'off') filtered = filtered.filter(r => !r.enabled);

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    filtered = filtered.filter(r =>
      r.name.toLowerCase().includes(q) ||
      (r.note && r.note.toLowerCase().includes(q))
    );
  }

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📭</div>
        <p>${searchQuery ? '没有找到匹配的规则' : '还没有自动化规则<br>点击右下角 + 新建一条'}</p>
      </div>`;
    return;
  }

  container.innerHTML = filtered.map(rule => {
    const trigger = TRIGGERS[rule.trigger.type];
    const actionNames = rule.actions.map(a => ACTIONS[a.type]?.label || a.type).join('、');
    return `
      <div class="rule-card ${rule.enabled ? '' : 'disabled'}" data-id="${rule.id}">
        <div class="rule-icon">${rule.icon}</div>
        <div class="rule-info">
          <div class="rule-name">${escapeHtml(rule.name)}</div>
          <div class="rule-desc">
            当 <b>${trigger?.icon} ${trigger?.label}</b> 时<br>
            则 ${escapeHtml(actionNames)}
          </div>
        </div>
        <div class="rule-actions">
          <label class="switch" onclick="event.stopPropagation()">
            <input type="checkbox" ${rule.enabled ? 'checked' : ''} onchange="toggleRule('${rule.id}')">
            <span class="slider"></span>
          </label>
          <button class="rule-menu-btn" onclick="event.stopPropagation(); showContextMenu(event, '${rule.id}')">⋮</button>
        </div>
      </div>`;
  }).join('');

  // 绑定点击编辑
  container.querySelectorAll('.rule-card').forEach(card => {
    card.addEventListener('click', () => editRule(card.dataset.id));
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ==================== 编辑页 ====================
function openEditor(rule) {
  editingRule = rule ? JSON.parse(JSON.stringify(rule)) : {
    id: 'rule_' + Date.now(),
    name: '',
    icon: '🏠',
    trigger: { type: 'time', config: {} },
    actions: [],
    note: '',
    enabled: true,
    createdAt: Date.now()
  };
  renderEditor();
  showPage('edit');
  document.getElementById('editTitle').textContent = rule ? '编辑自动化' : '新建自动化';
}

function renderEditor() {
  const r = editingRule;
  document.getElementById('fName').value = r.name;
  document.getElementById('fNote').value = r.note || '';
  document.getElementById('fEnabled').checked = r.enabled;
  document.getElementById('fTrigger').value = r.trigger.type;

  // 图标
  document.getElementById('iconPicker').innerHTML = ICONS.map(ic =>
    `<div class="icon-option ${ic === r.icon ? 'selected' : ''}" data-icon="${ic}">${ic}</div>`
  ).join('');
  document.querySelectorAll('.icon-option').forEach(opt => {
    opt.addEventListener('click', () => {
      editingRule.icon = opt.dataset.icon;
      document.querySelectorAll('.icon-option').forEach(o => o.classList.remove('selected'));
      opt.classList.add('selected');
    });
  });

  renderTriggerConfig();
  renderActionList();
}

function renderTriggerConfig() {
  const type = document.getElementById('fTrigger').value;
  editingRule.trigger.type = type;
  const trigger = TRIGGERS[type];
  const container = document.getElementById('triggerConfig');

  if (!trigger.config.length) {
    container.innerHTML = '<div style="font-size:13px;color:var(--text-secondary)">无需额外配置</div>';
    return;
  }

  container.innerHTML = trigger.config.map(cfg => {
    const val = editingRule.trigger.config[cfg.key] || '';
    if (cfg.type === 'select') {
      return `<div class="config-row">
        <label>${cfg.label}</label>
        <select data-key="${cfg.key}">
          ${cfg.options.map(o => `<option ${o === val ? 'selected' : ''}>${o}</option>`).join('')}
        </select>
      </div>`;
    }
    return `<div class="config-row">
      <label>${cfg.label}</label>
      <input type="${cfg.type}" data-key="${cfg.key}" value="${escapeHtml(String(val))}">
    </div>`;
  }).join('');

  container.querySelectorAll('input, select').forEach(input => {
    input.addEventListener('change', () => {
      editingRule.trigger.config[input.dataset.key] = input.value;
    });
  });
}

function renderActionList() {
  const container = document.getElementById('actionList');
  if (editingRule.actions.length === 0) {
    container.innerHTML = '<div style="font-size:13px;color:var(--text-secondary);padding:8px 0">暂无动作，请添加</div>';
    return;
  }
  container.innerHTML = editingRule.actions.map((a, i) => {
    const action = ACTIONS[a.type];
    const paramStr = Object.entries(a.params || {}).map(([k,v]) => `${k}: ${v}`).join(', ');
    return `
      <div class="action-item">
        <span class="action-icon">${action?.icon || '⚡'}</span>
        <div class="action-info">
          <div class="action-name">${action?.label || a.type}</div>
          ${paramStr ? `<div class="action-detail">${escapeHtml(paramStr)}</div>` : ''}
        </div>
        <button class="action-del" onclick="removeAction(${i})">🗑️</button>
      </div>`;
  }).join('');
}

function removeAction(index) {
  editingRule.actions.splice(index, 1);
  renderActionList();
}

function showActionModal() {
  const modal = document.getElementById('actionModal');
  const body = document.getElementById('actionOptions');
  body.innerHTML = Object.entries(ACTIONS).map(([key, a]) => `
    <div class="action-option" data-type="${key}">
      <span class="opt-icon">${a.icon}</span>
      <div class="opt-info">
        <div class="opt-name">${a.label}</div>
        <div class="opt-desc">${a.desc}</div>
      </div>
    </div>`).join('');

  body.querySelectorAll('.action-option').forEach(opt => {
    opt.addEventListener('click', () => {
      const type = opt.dataset.type;
      const action = ACTIONS[type];
      const params = {};
      // 简单参数用默认值
      (action.params || []).forEach(p => {
        params[p.key] = p.type === 'time' ? '08:00' : p.type === 'number' ? '50' : '';
      });
      editingRule.actions.push({ type, params });
      renderActionList();
      closeModal();
    });
  });

  modal.classList.add('show');
}

function closeModal() {
  document.getElementById('actionModal').classList.remove('show');
}

function saveRule() {
  const name = document.getElementById('fName').value.trim();
  if (!name) { showToast('请输入规则名称'); return; }
  if (editingRule.actions.length === 0) { showToast('请至少添加一个动作'); return; }

  editingRule.name = name;
  editingRule.note = document.getElementById('fNote').value.trim();
  editingRule.enabled = document.getElementById('fEnabled').checked;
  editingRule.trigger.type = document.getElementById('fTrigger').value;

  const existing = rules.findIndex(r => r.id === editingRule.id);
  if (existing >= 0) rules[existing] = editingRule;
  else rules.unshift(editingRule);

  saveRules();
  renderList();
  showPage('list');
  showToast('已保存');
}

function editRule(id) {
  const rule = rules.find(r => r.id === id);
  if (rule) openEditor(rule);
}

function toggleRule(id) {
  const rule = rules.find(r => r.id === id);
  if (rule) {
    rule.enabled = !rule.enabled;
    saveRules();
    renderList();
    showToast(rule.enabled ? '已启用' : '已停用');
  }
}

function deleteRule(id) {
  rules = rules.filter(r => r.id !== id);
  saveRules();
  renderList();
  showToast('已删除');
}

function duplicateRule(id) {
  const rule = rules.find(r => r.id === id);
  if (rule) {
    const copy = JSON.parse(JSON.stringify(rule));
    copy.id = 'rule_' + Date.now();
    copy.name = rule.name + ' (副本)';
    copy.createdAt = Date.now();
    rules.unshift(copy);
    saveRules();
    renderList();
    showToast('已复制');
  }
}

// ==================== 长按菜单 ====================
function showContextMenu(e, id) {
  closeContextMenu();
  const menu = document.createElement('div');
  menu.className = 'context-menu';
  menu.id = 'contextMenu';
  menu.innerHTML = `
    <div class="context-menu-item" onclick="editRule('${id}');closeContextMenu()">✏️ 编辑</div>
    <div class="context-menu-item" onclick="duplicateRule('${id}');closeContextMenu()">📋 复制</div>
    <div class="context-menu-item danger" onclick="deleteRule('${id}');closeContextMenu()">🗑️ 删除</div>`;
  document.body.appendChild(menu);

  const rect = e.target.getBoundingClientRect();
  menu.style.top = (rect.bottom + 4) + 'px';
  menu.style.right = (window.innerWidth - rect.right) + 'px';

  setTimeout(() => {
    document.addEventListener('click', closeContextMenu, { once: true });
  }, 10);
}

function closeContextMenu() {
  const m = document.getElementById('contextMenu');
  if (m) m.remove();
}

// ==================== 导入导出 ====================
function exportRules() {
  const data = JSON.stringify(rules, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'automation_rules.json';
  a.click();
  URL.revokeObjectURL(url);
  showToast('已导出');
}

function importRules(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const imported = JSON.parse(e.target.result);
      if (!Array.isArray(imported)) throw new Error('格式错误');
      imported.forEach(r => {
        r.id = 'rule_' + Date.now() + '_' + Math.random().toString(36).slice(2,6);
        rules.unshift(r);
      });
      saveRules();
      renderList();
      showToast(`已导入 ${imported.length} 条规则`);
    } catch(err) {
      showToast('导入失败：文件格式错误');
    }
  };
  reader.readAsText(file);
}

// ==================== Toast ====================
let toastTimer;
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2000);
}

// ==================== 事件绑定 ====================
function bindEvents() {
  // 底部导航
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', () => {
      const nav = item.dataset.nav;
      if (nav === 'add') { openEditor(null); }
      else if (nav === 'settings') { showPage('settings'); }
      else { showPage('list'); }
    });
  });

  document.getElementById('btnAdd').addEventListener('click', () => openEditor(null));
  document.getElementById('btnSettings').addEventListener('click', () => showPage('settings'));
  document.getElementById('btnBack').addEventListener('click', () => showPage('list'));
  document.getElementById('btnSettingsBack').addEventListener('click', () => showPage('list'));
  document.getElementById('btnSave').addEventListener('click', saveRule);

  // 触发器切换
  document.getElementById('fTrigger').addEventListener('change', renderTriggerConfig);

  // 添加动作
  document.getElementById('btnAddAction').addEventListener('click', showActionModal);
  document.getElementById('modalClose').addEventListener('click', closeModal);
  document.getElementById('actionModal').addEventListener('click', (e) => {
    if (e.target.id === 'actionModal') closeModal();
  });

  // 搜索
  document.getElementById('searchInput').addEventListener('input', (e) => {
    searchQuery = e.target.value;
    renderList();
  });

  // 筛选
  document.querySelectorAll('#filterTabs .tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('#filterTabs .tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      currentFilter = tab.dataset.filter;
      renderList();
    });
  });

  // 设置页
  document.getElementById('btnExport').addEventListener('click', exportRules);
  document.getElementById('btnImport').addEventListener('click', () => {
    document.getElementById('fileInput').click();
  });
  document.getElementById('fileInput').addEventListener('change', (e) => {
    if (e.target.files[0]) importRules(e.target.files[0]);
    e.target.value = '';
  });
  document.getElementById('btnClearAll').addEventListener('click', () => {
    if (confirm('确定要清空所有规则吗？此操作不可恢复。')) {
      rules = [];
      saveRules();
      renderList();
      showToast('已清空');
    }
  });
}

// ==================== 启动 ====================
init();
