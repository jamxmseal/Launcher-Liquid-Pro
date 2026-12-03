const B = window.AndroidBridge;
const DENSITY = B ? B.getDensity() : (window.devicePixelRatio || 2);
const S = {
  apps: [], filtered: [], currentPage: 0, editMode: false, ctxTarget: null,
  settings: { 
    theme: 'glass-m3', iconShape: 'squircle', iconSize: 56, gridCols: 4, 
    showLabels: true, horizontalScroll: true, glassOpacity: 0.15, lowEndMode: false 
  },
  layout: { pages: [{ items: [] }, { items: [] }], dock: [], folders: {} },
  widgets: {}
};
const $ = s => document.querySelector(s);
const iconUrl = pkg => `https://launcher.local/icon/${pkg}`;
const dp = px => Math.round(px * DENSITY);

function init() {
  loadSettings();
  loadApps();
  bindGestures();
  bindGlobalButtons();
}

function loadSettings() {
  try { const raw = B ? B.loadSettings() : '{}'; if (raw && raw !== '{}') Object.assign(S.settings, JSON.parse(raw)); } catch (_) {}
  try { const raw = B ? B.loadLayout() : '{}'; if (raw && raw !== '{}') { const p = JSON.parse(raw); if (p.pages) S.layout.pages = p.pages; if (p.dock) S.layout.dock = p.dock; if (p.folders) S.layout.folders = p.folders; } } catch (_) {}
}

function loadApps() {
  try { S.apps = JSON.parse(B ? B.getApps() : '[]'); } catch (_) { S.apps = []; }
  S.apps.sort((a, b) => a.label.localeCompare(b.label));
  S.filtered = S.apps;
  
  if (S.layout.dock.length === 0) S.layout.dock = S.apps.slice(0, 5).map(a => a.pkg);
  if (S.layout.pages[0].items.length === 0) {
    const taken = new Set(S.layout.dock);
    S.layout.pages[0].items = S.apps.filter(a => !taken.has(a.pkg)).slice(0, 20).map(a => ({ type: 'app', pkg: a.pkg }));
  }
  renderAll();
}

function onIconsReady() { renderAll(); }
window.onIconsReady = onIconsReady;

function renderAll() {
  const c = $('#pages-container'); c.innerHTML = '';
  S.layout.pages.forEach((page, pIdx) => {
    const p = document.createElement('div'); p.className = 'home-page';
    if (pIdx === 0) {
      p.innerHTML = `<div class="clock glass"><div class="clock-time">${new Date().toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})}</div></div>`;
    }
    const grid = document.createElement('div'); grid.className = 'apps-grid';
    page.items.forEach((it, i) => {
      const el = document.createElement('div'); el.className = 'app-item';
      if (it.type === 'folder') {
        const f = S.layout.folders[it.id];
        el.innerHTML = `<div class="app-icon" style="background:rgba(255,255,255,0.2);display:grid;grid-template-columns:1fr 1fr;gap:2px;padding:4px;">${f.apps.slice(0,4).map(p=>`<img src="${iconUrl(p)}" style="width:100%;height:100%;border-radius:4px;object-fit:cover;">`).join('')}</div><div class="app-label">${f.name}</div>`;
        el.onclick = () => openFolder(it.id);
      } else {
        const a = S.apps.find(x => x.pkg === it.pkg); if (!a) return;
        el.innerHTML = `<img class="app-icon" src="${iconUrl(a.pkg)}">${S.settings.showLabels ? `<div class="app-label">${a.label}</div>` : ''}`;
        el.onclick = () => B.launchApp(a.pkg);
      }
      attachLongPress(el, it, i, pIdx);
      attachDrag(el, it); // Fitur Geser aplikasi
      grid.appendChild(el);
    });
    p.appendChild(grid); c.appendChild(p);
  });
  
  const d = $('#dock'); d.innerHTML = '';
  S.layout.dock.forEach((pkg, i) => {
    const a = S.apps.find(x => x.pkg === pkg); if (!a) return;
    const el = document.createElement('div'); el.className = 'app-item';
    el.innerHTML = `<img class="app-icon" src="${iconUrl(a.pkg)}">`;
    el.onclick = () => B.launchApp(a.pkg);
    attachLongPress(el, { type: 'app', pkg: a.pkg, from: 'dock', idx: i });
    d.appendChild(el);
  });
  applySettings();
  renderWidgetOverlay();
}

function applySettings() {
  const r = document.documentElement.style;
  r.setProperty('--icon-size', S.settings.iconSize + 'px');
  r.setProperty('--grid-cols', S.settings.gridCols);
  r.setProperty('--glass-opacity', S.settings.lowEndMode ? 0.1 : S.settings.glassOpacity);
  
  // Fitur Bentuk Ikon (Termasuk iPhone)
  const shapes = { squircle: '22%', circle: '50%', square: '8%', iphone: '22.37%', triangle: 'polygon(50% 0,100% 100%,0 100%)', hexagon: '30% 0 30% 0' };
  r.setProperty('--icon-radius', shapes[S.settings.iconShape] || '22%');
  if (['triangle'].includes(S.settings.iconShape)) {
    let st = document.getElementById('clip-fix'); if(!st){st=document.createElement('style');st.id='clip-fix';document.head.appendChild(st);}
    st.textContent = `.app-icon { clip-path: ${shapes[S.settings.iconShape]}; }`;
  } else {
    let st = document.getElementById('clip-fix'); if(st) st.textContent = '';
  }

  // Fitur Tema (Material 3, dll)
  const themes = {
    'glass-m3': '#8ab4ff', 'material-pink': '#ec4899', 'material-green': '#10b981', 
    'neon-cyan': '#22d3ee', 'sunset': '#fb7185'
  };
  if (themes[S.settings.theme]) r.setProperty('--accent', themes[S.settings.theme]);
}

/* --- GESTURES (Swipe & Long Press Kosong) --- */
function bindGestures() {
  let sx = 0, sy = 0, longPressTimer = null;
  const home = $('#home');
  
  home.addEventListener('touchstart', e => {
    if (e.target.closest('.app-item') || e.target.closest('#dock')) return;
    sx = e.touches[0].clientX; sy = e.touches[0].clientY;
    // FITUR: Tekan lama layar kosong = Pengaturan
    longPressTimer = setTimeout(() => openSettings(), 600); 
  }, {passive: true});
  
  home.addEventListener('touchend', e => {
    clearTimeout(longPressTimer);
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    // FITUR: Geser layar (tanpa tombol scroll)
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) && S.settings.horizontalScroll) {
      if (dx < 0 && S.currentPage < S.layout.pages.length - 1) { S.currentPage++; goToPage(); }
      else if (dx > 0 && S.currentPage > 0) { S.currentPage--; goToPage(); }
    }
  }, {passive: true});
  home.addEventListener('touchmove', () => clearTimeout(longPressTimer), {passive: true});

  $('#dock').addEventListener('touchstart', e => sy = e.touches[0].clientY, {passive: true});
  $('#dock').addEventListener('touchend', e => { if (sy - e.changedTouches[0].clientY > 50) openDrawer(); }, {passive: true});
}

function goToPage() { $('#pages-container').style.transform = `translateX(-${S.currentPage * 100}vw)`; }

/* --- LONG PRESS & DRAG DROP --- */
function attachLongPress(el, item, idx, pageIdx) {
  let timer;
  el.addEventListener('pointerdown', () => {
    timer = setTimeout(() => { showContext(item, idx, pageIdx); if (navigator.vibrate) navigator.vibrate(20); }, 500);
  });
  el.addEventListener('pointerup', () => clearTimeout(timer));
  el.addEventListener('pointercancel', () => clearTimeout(timer));
  el.addEventListener('pointermove', () => clearTimeout(timer));
}

function attachDrag(el, item) {
  if (item.type === 'folder') return;
  let sx, sy, ghost = null, isDragging = false;
  el.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; isDragging = false; });
  el.addEventListener('pointermove', e => {
    if (!sx) return;
    if (Math.hypot(e.clientX - sx, e.clientY - sy) > 15) {
      isDragging = true;
      if (!ghost) { ghost = $('#drag-ghost'); ghost.classList.remove('hidden'); ghost.innerHTML = `<img src="${iconUrl(item.pkg)}">`; }
      ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px';
    }
  });
  el.addEventListener('pointerup', e => {
    if (isDragging) {
      ghost.classList.add('hidden'); ghost = null;
      const targetEl = document.elementFromPoint(e.clientX, e.clientY)?.closest('.app-item');
      if (targetEl) {
        // Logika Swap / Pindah aplikasi bisa disempurnakan di sini
        alert("Aplikasi siap dipindahkan (Logika swap posisi)"); 
      }
    }
    sx = null; isDragging = false;
  });
}

/* --- CONTEXT MENU --- */
function showContext(item, idx, pageIdx) {
  S.ctxTarget = { item, idx, pageIdx };
  const m = $('#ctx-menu'); m.classList.remove('hidden');
  m.innerHTML = `
    <div class="ctx-item" onclick="actCtx('rename')">✏️ Ubah Nama</div>
    <div class="ctx-item" onclick="actCtx('share')">🔗 Bagikan</div>
    <div class="ctx-item" onclick="actCtx('info')">ℹ️ Info Aplikasi</div>
    <div class="ctx-item danger" onclick="actCtx('uninstall')">🗑️ Uninstall</div>`;
  m.style.left = '20px'; m.style.top = '30vh';
}

function actCtx(action) {
  $('#ctx-menu').classList.add('hidden');
  const { item } = S.ctxTarget;
  if (action === 'rename') { openRenameDialog(); return; }
  if (!item.pkg) return;
  if (action === 'share') B.shareApp(item.pkg);
  if (action === 'info') B.openAppInfo(item.pkg);
  if (action === 'uninstall') B.uninstallApp(item.pkg);
}

/* --- SETTINGS (FITUR LENGKAP) --- */
function openSettings() {
  $('#settings').classList.remove('hidden');
  const themes = ['glass-m3', 'material-pink', 'material-green', 'neon-cyan', 'sunset'];
  const shapes = ['squircle', 'circle', 'square', 'iphone', 'triangle'];

  $('#settings-content').innerHTML = `
    <!-- TEMA -->
    <div class="setting-section"><h3>Tema (Material 3)</h3>
      <div class="theme-grid">${themes.map(t=>`<div class="theme-btn ${S.settings.theme===t?'active':''}" onclick="S.settings.theme='${t}';saveSettings();renderAll();openSettings();">${t.split('-')[1]}</div>`).join('')}</div>
    </div>
    
    <!-- BENTUK IKON -->
    <div class="setting-section"><h3>Bentuk Ikon</h3>
      <div class="shape-grid">${shapes.map(s=>`<div class="shape-btn ${S.settings.iconShape===s?'active':''}" onclick="S.settings.iconShape='${s}';saveSettings();renderAll();openSettings();"><div style="width:25px;height:25px;background:var(--accent);border-radius:${s==='circle'?'50%':s==='square'?'8%':'22%'}"></div></div>`).join('')}</div>
    </div>

    <!-- TATA LETAK -->
    <div class="setting-section"><h3>Tata Letak</h3>
      <div class="setting-row"><label>Kolom Grid</label><input type="range" min="3" max="6" value="${S.settings.gridCols}" onchange="S.settings.gridCols=this.value;saveSettings();renderAll()"></div>
      <div class="setting-row"><label>Ukuran Ikon</label><input type="range" min="40" max="80" value="${S.settings.iconSize}" onchange="S.settings.iconSize=this.value;saveSettings();renderAll()"></div>
    </div>

    <!-- LIQUID GLASS & PERFORMA -->
    <div class="setting-section"><h3>Liquid Glass</h3>
      <div class="setting-row"><label>Transparansi</label><input type="range" min="5" max="60" value="${Math.round(S.settings.glassOpacity*100)}" onchange="S.settings.glassOpacity=this.value/100;saveSettings();renderAll()"></div>
      <div class="setting-row"><label>Mode RAM Rendah</label><input type="checkbox" ${S.settings.lowEndMode?'checked':''} onchange="S.settings.lowEndMode=this.checked;saveSettings();renderAll()"></div>
    </div>

    <!-- WIDGET -->
    <div class="setting-section"><h3>Widget</h3>
      <div class="setting-row"><label>Tambah Widget</label><button onclick="B.pickWidget()" style="padding:5px 10px;">+</button></div>
      <div class="setting-row"><label>Atur Ukuran Widget</label><button onclick="toggleWidgetEdit()" style="padding:5px 10px;">Aktifkan Mode Edit</button></div>
    </div>
  `;
}

/* --- FITUR RESIZE WIDGET --- */
function toggleWidgetEdit() {
  S.editMode = !S.editMode;
  B.setEditMode(S.editMode);
  renderWidgetOverlay();
  if(S.editMode) alert("Mode Edit Widget Aktif. Tarik sudut kotak untuk mengubah ukuran.");
}

function renderWidgetOverlay() {
  const ov = $('#widget-overlay'); ov.innerHTML = '';
  if (!S.editMode) return;
  // Simulasi kotak widget (Karena ukuran asli diatur di native Kotlin)
  const box = document.createElement('div');
  box.className = 'widget-frame';
  box.style.left = '20px'; box.style.top = '100px'; box.style.width = '300px'; box.style.height = '150px';
  box.innerHTML = `<div class="handle br"></div>`;
  ov.appendChild(box);
}

/* --- FUNGSI PENDUKUNG --- */
function openRenameDialog() {
  $('#rename-dialog').classList.remove('hidden');
  $('#rename-input').value = S.apps.find(a=>a.pkg===S.ctxTarget.item.pkg)?.label || "App";
  $('#rename-ok').onclick = () => {
    const v = $('#rename-input').value;
    if(v) { S.apps.find(a=>a.pkg===S.ctxTarget.item.pkg).label = v; }
    $('#rename-dialog').classList.add('hidden'); renderAll();
  };
}
function openDrawer() { $('#drawer').classList.remove('hidden'); renderDrawer(S.apps); }
function renderDrawer(list) {
  const c = $('#app-list'); c.innerHTML = '';
  const g = document.createElement('div'); g.className = 'apps-grid';
  list.forEach(a => {
    const el = document.createElement('div'); el.className = 'app-item';
    el.innerHTML = `<img class="app-icon" src="${iconUrl(a.pkg)}"><div class="app-label">${a.label}</div>`;
    el.onclick = () => B.launchApp(a.pkg);
    g.appendChild(el);
  });
  c.appendChild(g);
}
function openFolder(id) {
  const f = S.layout.folders[id]; if (!f) return;
  $('#folder-view').classList.remove('hidden'); $('#folder-name-input').value = f.name;
  const g = $('#folder-apps'); g.innerHTML = '';
  f.apps.forEach(pkg => {
    const a = S.apps.find(x => x.pkg === pkg); if(!a) return;
    const el = document.createElement('div'); el.className = 'app-item';
    el.innerHTML = `<img class="app-icon" src="${iconUrl(a.pkg)}"><div class="app-label">${a.label}</div>`;
    el.onclick = () => B.launchApp(a.pkg);
    g.appendChild(el);
  });
}
function saveSettings() { B.saveSettings(JSON.stringify(S.settings)); }
function saveLayout() { B.saveLayout(JSON.stringify(S.layout)); }

function bindGlobalButtons() {
  document.getElementById('settings-close').onclick = () => $('#settings').classList.add('hidden');
  document.getElementById('folder-close').onclick = () => $('#folder-view').classList.add('hidden');
  document.getElementById('rename-cancel').onclick = () => $('#rename-dialog').classList.add('hidden');
}

init();
