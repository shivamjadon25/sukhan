import { TRIM_SIZES, THEMES, FONTS, PAGE_TYPES, LANGUAGES, getFontsForLanguage } from './data/presets.js?v=58';
import { PAGE_BORDERS, ALL_VECTORS } from './data/vectors.js?v=58';
import { store } from './state.js?v=58';
import { renderPageHTML } from './renderer.js?v=58';
import { downloadWordDoc } from './docExport.js?v=58';

let activeTab = 'content';
let suppressInspectorRender = false;
let lastScrolledPageIdx = -1;
let lastBodySelection = { start: 0, end: 0 };
let editingBlockField = null; // 'title' | 'subtitle' | 'body' | 'poet' | null
let interactionMode = 'move'; // 'move' | 'text'
let vectorCategoryFilter = 'all';
const pickedVectorIds = new Set();
const multiSelectedLayerIds = new Set();

function getLayerLabel(layer) {
  if (!layer) return 'Layer';
  if (layer.kind === 'png') return layer.name || 'Uploaded Image';
  if (layer.kind === 'vector') {
    const vec = ALL_VECTORS.find(v => v.id === layer.vectorId);
    return vec ? vec.name : (layer.vectorId || 'Vector');
  }
  if (layer.kind === 'content') return `Content: ${(layer.text || '').slice(0, 18) || 'Block'}`;
  if (layer.kind === 'text') return `Text: ${(layer.text || '').slice(0, 18) || 'Note'}`;
  return 'Layer';
}

function addVectorLayerById(vecId) {
  const vec = ALL_VECTORS.find(v => v.id === vecId);
  const isDivider = vec?.category === 'divider';
  const isWatermark = vec?.category === 'watermark';
  store.addLayerToActivePage({
    kind: 'vector',
    vectorId: vecId,
    x: 50,
    y: isWatermark ? 50 : isDivider ? 28 : 24,
    widthPct: isWatermark ? 60 : isDivider ? 45 : 26,
    opacity: isWatermark ? 0.12 : 0.9,
    visible: true
  });
}

function duplicateLayerById(layerId) {
  const layer = (store.getActivePage()?.layers || []).find(l => l.id === layerId);
  if (!layer) return;
  const copy = JSON.parse(JSON.stringify(layer));
  delete copy.id;
  copy.x = Math.min(95, (Number(copy.x) || 50) + 4);
  copy.y = Math.min(95, (Number(copy.y) || 50) + 4);
  store.addLayerToActivePage(copy);
}

function renderFontPicker(pickerId, selectedId, langId, placeholder = 'Theme Default') {
  const fonts = getFontsForLanguage(langId);
  const current = fonts.find(f => f.id === selectedId);
  const sampleText = langId === 'hindi' ? 'शायरी • कफ़न' : langId === 'urdu' ? 'سخن • غزل' : 'Poetry • Abc';
  return `
    <div class="font-picker" data-font-picker="${pickerId}">
      <button type="button" class="font-picker-trigger" data-fp-toggle="${pickerId}">
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${current ? current.name : placeholder}</span>
        <span class="font-picker-sample" style="font-family:${current ? current.css : 'inherit'};">${current ? sampleText : '▾'}</span>
      </button>
      <div class="font-picker-menu hidden" id="fp-menu-${pickerId}">
        ${placeholder !== 'Font...' ? `
          <button type="button" class="font-picker-item ${!selectedId ? 'active' : ''}" data-fp-pick="${pickerId}" data-font-id="">
            <span class="font-picker-name">${placeholder}</span>
            <span class="font-picker-sample">Default</span>
          </button>
        ` : ''}
        ${fonts.map(f => `
          <button type="button" class="font-picker-item ${selectedId === f.id ? 'active' : ''}" data-fp-pick="${pickerId}" data-font-id="${f.id}">
            <span class="font-picker-name">${f.name}</span>
            <span class="font-picker-sample" style="font-family:${f.css};">${f.lang === 'hindi' ? 'शायरी' : f.lang === 'urdu' ? 'سخن' : 'Poetry'}</span>
          </button>
        `).join('')}
      </div>
    </div>
  `;
}

// DOM refs
const pagesListEl = document.getElementById('pages-list');
const pageCountEl = document.getElementById('page-count');
const canvasViewportEl = document.getElementById('canvas-viewport');
const floatingEditorBarEl = document.getElementById('floating-editor-bar');
const inspectorBodyEl = document.getElementById('inspector-body');
const printContainerEl = document.getElementById('print-container');
const dynamicPrintStyleEl = document.getElementById('dynamic-print-page-style');
const badgeThemeSizeEl = document.getElementById('badge-theme-size');
const zoomLabelEl = document.getElementById('zoom-label');
const addPageDropdownEl = document.getElementById('add-page-dropdown');

// Escape helper for form values
function escAttr(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// =========================================================
// RENDER ALL
// =========================================================
function setInteractionMode(mode) {
  if (interactionMode === 'text' && mode === 'move') {
    syncAllEditablesOnActivePage();
  }
  interactionMode = mode;
  editingBlockField = mode === 'text' ? 'all' : null;
  document.querySelectorAll('[data-mode-btn]').forEach(b => b.classList.toggle('active', b.dataset.modeBtn === mode));
  renderCanvas();
}

document.querySelectorAll('[data-mode-btn]').forEach(btn => {
  btn.addEventListener('click', () => setInteractionMode(btn.dataset.modeBtn));
});

function renderAll() {
  const state = store.state;
  const theme = store.getTheme();
  const trim = store.getTrimSize();

  badgeThemeSizeEl.textContent = `${theme.name} • ${trim.widthMm}×${trim.heightMm}mm`;
  zoomLabelEl.textContent = `${Math.round(state.zoom * 100)}%`;

  renderPagesSidebar();
  renderCanvas();
  renderFloatingEditorBar();
  if (!suppressInspectorRender) {
    renderInspector();
  }

  if (lastScrolledPageIdx !== state.activePageIndex) {
    lastScrolledPageIdx = state.activePageIndex;
    const activePageEl = canvasViewportEl.querySelector(`[data-page-idx="${state.activePageIndex}"]`);
    if (activePageEl && typeof activePageEl.scrollIntoView === 'function') {
      activePageEl.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    }
    const activeCardEl = pagesListEl.querySelector('.page-card.active');
    if (activeCardEl && typeof activeCardEl.scrollIntoView === 'function') {
      activeCardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }
}

// =========================================================
// LEFT SIDEBAR: PAGES LIST
// =========================================================
function renderPagesSidebar() {
  const state = store.state;
  pageCountEl.textContent = state.pages.length;

  pagesListEl.innerHTML = state.pages.map((p, idx) => {
    const typeInfo = PAGE_TYPES.find(t => t.id === p.type) || { name: p.type, icon: '📄' };
    const isActive = idx === state.activePageIndex;
    return `
      <div class="page-card ${isActive ? 'active' : ''}" data-idx="${idx}">
        <div class="page-card-top">
          <span class="page-card-num">Page ${idx + 1}</span>
          <span class="page-card-type">${typeInfo.name}</span>
        </div>
        <div class="page-card-title">${escAttr(p.title || (p.body ? p.body.slice(0, 28) : 'Untitled Page'))}</div>
        <div class="page-card-actions">
          <button class="mini-btn" data-act="up" data-idx="${idx}" title="Move Up" ${idx === 0 ? 'disabled' : ''}>↑</button>
          <button class="mini-btn" data-act="down" data-idx="${idx}" title="Move Down" ${idx === state.pages.length - 1 ? 'disabled' : ''}>↓</button>
          <button class="mini-btn" data-act="dup" data-idx="${idx}" title="Duplicate">Copy</button>
          <button class="mini-btn" data-act="del" data-idx="${idx}" title="Delete" ${state.pages.length <= 1 ? 'disabled' : ''}>×</button>
        </div>
      </div>
    `;
  }).join('');
}

function syncAllEditablesOnActivePage() {
  const activeWrap = canvasViewportEl.querySelector(`[data-page-idx="${store.state.activePageIndex}"]`);
  activeWrap?.querySelectorAll('[data-editable]').forEach(ed => syncEditableToStore(ed));
  activeWrap?.querySelectorAll('[data-editable-layer]').forEach(ed => {
    const layerId = ed.dataset.editableLayer;
    const layer = store.getActivePage()?.layers?.find(l => l.id === layerId);
    if (layer) {
      layer.text = serializeEditableBody(ed);
      store.save();
    }
  });
}

pagesListEl.addEventListener('click', (e) => {
  const actBtn = e.target.closest('[data-act]');
  if (actBtn) {
    e.stopPropagation();
    const idx = Number(actBtn.dataset.idx);
    const act = actBtn.dataset.act;
    if (act === 'up') store.movePage(idx, idx - 1);
    if (act === 'down') store.movePage(idx, idx + 1);
    if (act === 'dup') {
      store.setActivePage(idx);
      store.duplicateActivePage();
    }
    if (act === 'del') store.deletePage(idx);
    return;
  }

  const card = e.target.closest('.page-card');
  if (card) {
    syncAllEditablesOnActivePage();
    editingBlockField = null;
    store.setActivePage(Number(card.dataset.idx));
  }
});

// Add Page Dropdown
function buildAddPageDropdown() {
  addPageDropdownEl.innerHTML = PAGE_TYPES.map(t => `
    <button class="add-page-option" data-new-type="${t.id}">
      <span>${t.name}</span>
    </button>
  `).join('');
}
buildAddPageDropdown();

document.getElementById('btn-add-page-menu').addEventListener('click', (e) => {
  e.stopPropagation();
  addPageDropdownEl.classList.toggle('hidden');
});

addPageDropdownEl.addEventListener('click', (e) => {
  const opt = e.target.closest('[data-new-type]');
  if (!opt) return;
  const type = opt.dataset.newType;
  const defaults = {
    type,
    title: type === 'toc' ? 'Fehrist • Contents' : type === 'cover' ? store.state.book.title : 'Untitled',
    showPageNumber: type !== 'cover' && type !== 'title',
    showHeader: type !== 'cover' && type !== 'title',
    verticalAlign: type === 'toc' || type === 'nazm' ? 'top' : 'center',
    textAlign: type === 'toc' ? 'left' : 'center'
  };
  store.addPage(defaults);
  addPageDropdownEl.classList.add('hidden');
});

document.addEventListener('click', () => {
  addPageDropdownEl.classList.add('hidden');
  document.querySelectorAll('.font-picker-menu').forEach(m => m.classList.add('hidden'));
});

// =========================================================
// CENTER CANVAS: SINGLE / SPREAD / GRID + DRAG/RESIZE
// =========================================================
function applyAutoPoemWidth(containerEl) {
  if (!containerEl) return;
  containerEl.querySelectorAll('.piece-body').forEach(bodyEl => {
    const lines = bodyEl.querySelectorAll('.sher-line');
    if (lines.length === 0) return;

    const isAuto = bodyEl.dataset.autoWidth === 'true' || bodyEl.style.width === 'auto';
    const stackEl = bodyEl.closest('.page-inner-stack');
    const maxAvail = stackEl ? stackEl.clientWidth : bodyEl.parentElement.clientWidth;

    const cs = getComputedStyle(bodyEl);
    const probe = document.createElement('span');
    probe.style.position = 'fixed';
    probe.style.left = '-9999px';
    probe.style.top = '0';
    probe.style.visibility = 'hidden';
    probe.style.whiteSpace = 'nowrap';
    probe.style.display = 'inline-block';
    probe.style.width = 'auto';
    probe.style.fontFamily = cs.fontFamily;
    probe.style.fontSize = cs.fontSize;
    probe.style.fontWeight = cs.fontWeight;
    probe.style.fontStyle = cs.fontStyle;
    probe.style.letterSpacing = cs.letterSpacing;
    probe.style.wordSpacing = cs.wordSpacing;
    document.body.appendChild(probe);

    let maxLineW = 0;
    let longestLine = null;
    lines.forEach(line => {
      line.classList.remove('is-longest-line');
      probe.textContent = line.textContent.trim();
      const w = probe.getBoundingClientRect().width;
      if (w > maxLineW) {
        maxLineW = w;
        longestLine = line;
      }
    });
    probe.remove();

    if (longestLine) longestLine.classList.add('is-longest-line');

    if (isAuto && maxLineW > 0 && maxAvail > 0) {
      const padL = parseFloat(cs.paddingLeft) || 0;
      const padR = parseFloat(cs.paddingRight) || 0;
      const targetW = Math.min(maxAvail, Math.ceil(maxLineW + padL + padR + 2));
      bodyEl.style.display = 'block';
      bodyEl.style.width = `${targetW}px`;
      const parentLayer = bodyEl.closest('.layer-content-block');
      if (parentLayer) {
        const lcs = getComputedStyle(parentLayer);
        const lPad = (parseFloat(lcs.paddingLeft) || 0) + (parseFloat(lcs.paddingRight) || 0);
        parentLayer.style.width = `${Math.ceil(maxLineW + lPad + 2)}px`;
      }
    }
  });
}

function renderCanvas() {
  const state = store.state;
  const trim = store.getTrimSize();
  const opts = { trimSize: trim, interactive: true, selectedLayerId: state.selectedLayerId, editingField: editingBlockField };

  canvasViewportEl.className = 'canvas-viewport';
  canvasViewportEl.style.transform = `scale(${state.zoom})`;

  if (state.viewMode === 'single') {
    const page = store.getActivePage();
    if (!page) return;
    canvasViewportEl.innerHTML = `
      <div class="page-wrapper-shadow" data-page-idx="${state.activePageIndex}">
        ${renderPageHTML(page, state.activePageIndex, state, opts)}
      </div>
    `;
  } else if (state.viewMode === 'spread') {
    canvasViewportEl.classList.add('spread-mode');
    // Pair pages as book spread: page 0 alone (cover/right), or (1,2), (3,4)...
    const idx = state.activePageIndex;
    let indices = [];
    if (idx === 0) {
      indices = [0];
    } else {
      const leftIdx = idx % 2 === 1 ? idx : idx - 1;
      indices = [leftIdx];
      if (leftIdx + 1 < state.pages.length) indices.push(leftIdx + 1);
    }
    canvasViewportEl.innerHTML = indices.map(i => `
      <div class="page-wrapper-shadow clickable ${i === idx ? 'active-outline' : ''}" data-page-idx="${i}">
        ${renderPageHTML(state.pages[i], i, state, { ...opts, interactive: i === idx })}
      </div>
    `).join('');
  } else {
    canvasViewportEl.classList.add('grid-mode');
    canvasViewportEl.innerHTML = state.pages.map((p, i) => `
      <div class="page-wrapper-shadow clickable ${i === state.activePageIndex ? 'active-outline' : ''}" data-page-idx="${i}">
        ${renderPageHTML(p, i, state, { ...opts, interactive: i === state.activePageIndex })}
      </div>
    `).join('');
  }
  applyAutoPoemWidth(canvasViewportEl);
}

// Click page in spread/grid to select; drag/resize layers on active page & across pages
let dragState = null;

function clearDropTargets() {
  document.querySelectorAll('.drop-target').forEach(el => el.classList.remove('drop-target'));
}

function findDropTarget(clientX, clientY) {
  const wrappers = canvasViewportEl.querySelectorAll('.page-wrapper-shadow[data-page-idx]');
  for (const w of wrappers) {
    const r = w.getBoundingClientRect();
    if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
      return { pageIdx: Number(w.dataset.pageIdx), el: w, rect: r, isSidebar: false };
    }
  }
  const thumbs = pagesListEl.querySelectorAll('.page-thumb-card[data-idx]');
  for (const t of thumbs) {
    const r = t.getBoundingClientRect();
    if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
      return { pageIdx: Number(t.dataset.idx), el: t, rect: r, isSidebar: true };
    }
  }
  return null;
}

function updateDropTargetHighlight(clientX, clientY, sourcePageIdx) {
  clearDropTargets();
  const dropTarget = findDropTarget(clientX, clientY);
  if (dropTarget && dropTarget.pageIdx !== sourcePageIdx) {
    dropTarget.el.classList.add('drop-target');
  }
}

canvasViewportEl.addEventListener('mousedown', (e) => {
  const poemResize = e.target.closest('[data-poem-resize]');
  if (poemResize) {
    e.preventDefault();
    e.stopPropagation();
    const stackEl = poemResize.closest('.page-inner-stack');
    const bodyEl = poemResize.closest('.piece-body');
    const page = store.getActivePage();
    if (!stackEl || !bodyEl || !page) return;
    const stackWidth = stackEl.getBoundingClientRect().width;
    const currPct = page.poemWidthPct === 'auto'
      ? Math.round((bodyEl.getBoundingClientRect().width / stackWidth) * 100)
      : (Number(page.poemWidthPct) || 72);
    dragState = {
      mode: 'poem-resize',
      side: poemResize.dataset.poemResize,
      startX: e.clientX,
      stackWidth,
      origPct: currPct
    };
    return;
  }

  const resizeHandle = e.target.closest('[data-resize="true"]');
  const layerEl = e.target.closest('.page-layer');

  if (resizeHandle && layerEl) {
    e.preventDefault();
    e.stopPropagation();
    const pageEl = layerEl.closest('.book-page');
    const rect = pageEl.getBoundingClientRect();
    const layerId = layerEl.dataset.layerId;
    const layer = store.getActivePage()?.layers?.find(l => l.id === layerId);
    if (!layer) return;
    dragState = {
      mode: 'resize',
      layerId,
      startX: e.clientX,
      pageWidth: rect.width,
      origWidthPct: layer.widthPct || 30
    };
    return;
  }

  if (layerEl) {
    if (interactionMode === 'text' && e.target.closest('[contenteditable="true"]')) {
      store.state.selectedLayerId = layerEl.dataset.layerId;
      return;
    }
    e.stopPropagation();
    const pageEl = layerEl.closest('.book-page');
    const rect = pageEl.getBoundingClientRect();
    const layerId = layerEl.dataset.layerId;
    const layer = store.getActivePage()?.layers?.find(l => l.id === layerId);
    if (!layer) return;
    const isTextLayer = layer.kind === 'text' || layer.kind === 'content';
    if (!isTextLayer) e.preventDefault();
    store.state.selectedLayerId = layerId;
    dragState = {
      mode: 'move',
      layerId,
      editLayerId: isTextLayer ? layerId : null,
      hasMoved: !isTextLayer,
      sourcePageIdx: store.state.activePageIndex,
      startX: e.clientX,
      startY: e.clientY,
      pageWidth: rect.width,
      pageHeight: rect.height,
      origX: layer.x,
      origY: layer.y
    };
    if (!isTextLayer) {
      document.body.classList.add('is-cross-dragging');
      renderCanvas();
      renderInspector();
    }
    return;
  }

  // In Select Text mode, never intercept mouse inside text
  if (interactionMode === 'text' && e.target.closest('[contenteditable="true"]')) {
    return;
  }

  const explicitHandle = e.target.closest('[data-move-handle]');
  const moveHandle = explicitHandle || (interactionMode === 'move' ? e.target.closest('[data-move-block]') : null);
  if (moveHandle) {
    e.stopPropagation();
    const moveBlock = moveHandle.closest('[data-move-block]') || moveHandle;
    const pageEl = moveHandle.closest('.book-page');
    const rect = pageEl.getBoundingClientRect();
    const blockRect = moveBlock.getBoundingClientRect();
    const trim = store.getTrimSize();
    const blockType = moveBlock.dataset.moveBlock || moveHandle.dataset.moveHandle; // 'title' | 'body'
    const page = store.getActivePage();
    if (!page) return;
    const editTarget = !explicitHandle ? e.target.closest('[data-dbl-edit]') : null;
    const editField = editTarget ? editTarget.dataset.dblEdit : null;
    if (!editField) e.preventDefault();
    const pxPerMmY = rect.height / trim.heightMm;
    const origX = blockType === 'title' ? (page.titleOffsetX || 0) : (page.bodyOffsetX || 0);
    const origY = blockType === 'title' ? (page.titleOffsetY || 0) : (page.bodyOffsetY || 0);
    const pageCenterY = rect.top + rect.height / 2;
    const blockCenterY = blockRect.top + blockRect.height / 2;
    const centerY = +(origY + (pageCenterY - blockCenterY) / pxPerMmY).toFixed(1);
    dragState = {
      mode: 'move-block',
      blockType,
      editField,
      hasMoved: !editField,
      sourcePageIdx: store.state.activePageIndex,
      startX: e.clientX,
      startY: e.clientY,
      pxPerMmX: rect.width / trim.widthMm,
      pxPerMmY,
      origX,
      origY,
      centerY
    };
    if (!editField) document.body.classList.add('is-cross-dragging');
    return;
  }

  // Allow native text selection inside contenteditable title & body without clearing selection
  if (e.target.closest('[contenteditable="true"]')) {
    return;
  }

  const wrapper = e.target.closest('.page-wrapper-shadow');
  if (wrapper && wrapper.dataset.pageIdx !== undefined) {
    const idx = Number(wrapper.dataset.pageIdx);
    if (idx !== store.state.activePageIndex) {
      syncAllEditablesOnActivePage();
      editingBlockField = null;
      store.setActivePage(idx);
      return;
    }
  }

  if (store.state.selectedLayerId) {
    store.state.selectedLayerId = null;
    renderCanvas();
    renderInspector();
  }
});

window.addEventListener('mousemove', (e) => {
  if (!dragState) return;
  const page = store.getActivePage();
  if (!page) return;

  if ((dragState.mode === 'move' || dragState.mode === 'move-block') && !dragState.hasMoved) {
    if (Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY) <= 4) return;
    dragState.hasMoved = true;
    window.getSelection()?.removeAllRanges();
    document.body.classList.add('is-cross-dragging');
  }

  if (dragState.mode === 'poem-resize') {
    const dx = e.clientX - dragState.startX;
    const deltaPct = (dx / dragState.stackWidth) * 100 * (dragState.side === 'left' ? -2 : 2);
    page.poemWidthPct = Math.max(25, Math.min(100, Math.round(dragState.origPct + deltaPct)));
    renderCanvas();
    return;
  }

  if (dragState.mode === 'move-block') {
    const dxMm = +((e.clientX - dragState.startX) / dragState.pxPerMmX).toFixed(1);
    const dyMm = +((e.clientY - dragState.startY) / dragState.pxPerMmY).toFixed(1);
    let nx = +(dragState.origX + dxMm).toFixed(1);
    let ny = +(dragState.origY + dyMm).toFixed(1);
    const snapX = Math.abs(nx) <= 4;
    const snapY = Math.abs(ny - dragState.centerY) <= 4;
    if (snapX) nx = 0;
    if (snapY) ny = dragState.centerY;

    if (dragState.blockType === 'title') {
      page.titleOffsetX = nx;
      page.titleOffsetY = ny;
    } else {
      page.bodyOffsetX = nx;
      page.bodyOffsetY = ny;
    }
    renderCanvas();
    const activeWrap = canvasViewportEl.querySelector(`[data-page-idx="${store.state.activePageIndex}"]`);
    activeWrap?.querySelector('.center-guide-v')?.classList.toggle('snapped', snapX);
    activeWrap?.querySelector('.center-guide-h')?.classList.toggle('snapped', snapY);
    updateDropTargetHighlight(e.clientX, e.clientY, dragState.sourcePageIdx);
    return;
  }

  const layer = page.layers?.find(l => l.id === dragState.layerId);
  if (!layer) return;

  if (dragState.mode === 'move') {
    const dxPct = ((e.clientX - dragState.startX) / dragState.pageWidth) * 100;
    const dyPct = ((e.clientY - dragState.startY) / dragState.pageHeight) * 100;
    let nx = +(dragState.origX + dxPct).toFixed(1);
    let ny = +(dragState.origY + dyPct).toFixed(1);
    const snapX = Math.abs(nx - 50) <= 4;
    const snapY = Math.abs(ny - 50) <= 4;
    if (snapX) nx = 50;
    if (snapY) ny = 50;
    layer.x = nx;
    layer.y = ny;
    renderCanvas();
    const activeWrap = canvasViewportEl.querySelector(`[data-page-idx="${store.state.activePageIndex}"]`);
    activeWrap?.querySelector('.center-guide-v')?.classList.toggle('snapped', snapX);
    activeWrap?.querySelector('.center-guide-h')?.classList.toggle('snapped', snapY);
    updateDropTargetHighlight(e.clientX, e.clientY, dragState.sourcePageIdx);
    return;
  } else if (dragState.mode === 'resize') {
    const dxPct = ((e.clientX - dragState.startX) / dragState.pageWidth) * 100;
    layer.widthPct = Math.max(5, Math.min(100, +(dragState.origWidthPct + dxPct * 1.5).toFixed(1)));
  }
  renderCanvas();
});

function focusEditableAtPoint(el, clientX, clientY) {
  if (!el) return;
  el.focus();
  if (typeof document.caretRangeFromPoint === 'function') {
    const range = document.caretRangeFromPoint(clientX, clientY);
    if (range && el.contains(range.startContainer)) {
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
  }
}

window.addEventListener('mouseup', (e) => {
  if (!dragState) return;
  const ds = dragState;
  dragState = null;
  document.body.classList.remove('is-cross-dragging');
  clearDropTargets();

  if (!ds.hasMoved) {
    if (ds.mode === 'move' && ds.editLayerId) {
      setInteractionMode('text');
      const el = canvasViewportEl.querySelector(`[data-editable-layer="${ds.editLayerId}"]`);
      focusEditableAtPoint(el, e.clientX, e.clientY);
      renderInspector();
      return;
    }
    if (ds.mode === 'move-block' && ds.editField) {
      if (ds.editField === 'body' && store.getActivePage()?.type === 'toc') return;
      setInteractionMode('text');
      const el = canvasViewportEl.querySelector(`[data-editable="${ds.editField}"]`);
      focusEditableAtPoint(el, e.clientX, e.clientY);
      return;
    }
  }

  if ((ds.mode === 'move' || ds.mode === 'move-block') && ds.sourcePageIdx !== undefined) {
    const target = findDropTarget(e.clientX, e.clientY);
    if (target && target.pageIdx !== ds.sourcePageIdx) {
      const dropX = target.isSidebar
        ? 50
        : Math.max(5, Math.min(95, +(((e.clientX - target.rect.left) / target.rect.width) * 100).toFixed(1)));
      const dropY = target.isSidebar
        ? 50
        : Math.max(5, Math.min(95, +(((e.clientY - target.rect.top) / target.rect.height) * 100).toFixed(1)));
      if (ds.mode === 'move') {
        store.moveLayerToPage(ds.sourcePageIdx, ds.layerId, target.pageIdx, { x: dropX, y: dropY });
      } else {
        store.moveBlockToPage(ds.sourcePageIdx, ds.blockType, target.pageIdx, { x: dropX, y: dropY });
      }
      return;
    }
  }

  if (ds.mode === 'move') {
    const page = store.getActivePage();
    const layer = page?.layers?.find(l => l.id === ds.layerId);
    if (layer) {
      layer.x = Math.max(0, Math.min(100, layer.x));
      layer.y = Math.max(0, Math.min(100, layer.y));
    }
  }

  store.notify();
});

// =========================================================
// ON-PAGE TEXT EDITOR BAR & LIVE SYNC
// =========================================================
let savedPageRange = null;
let applyingPageStyle = false;

function renderFloatingEditorBar() {
  if (!floatingEditorBarEl) return;
  const book = store.state.book;
  floatingEditorBarEl.innerHTML = `
    <span style="font-size:11px;color:var(--ui-muted);margin-right:4px;">Selection Style:</span>
    <button type="button" class="rt-btn" data-page-rt="bold" title="Bold selected text"><b>B</b></button>
    <button type="button" class="rt-btn" data-page-rt="italic" title="Italic selected text"><i>I</i></button>
    <button type="button" class="rt-btn" data-page-rt="underline" title="Underline selected text"><u>U</u></button>
    <div style="width:170px;">
      ${renderFontPicker('page-rt-font', '', book.language, 'Font for selection...')}
    </div>
    <select class="rt-select" id="page-rt-size" style="width:66px;flex:0 0 66px;" title="Size for selected text">
      <option value="">Size</option>
      ${[8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36].map(sz => `<option value="${sz}">${sz}pt</option>`).join('')}
    </select>
    <input type="color" id="page-rt-color" value="#000000" title="Color for selected text" style="width:26px;height:24px;padding:1px;" />
    <button type="button" class="rt-btn" data-page-rt="clear" title="Remove formatting">Clear</button>
  `;
}

function findEditableForRange(range) {
  if (!range) return null;
  for (const node of [range.commonAncestorContainer, range.startContainer, range.endContainer]) {
    if (!node) continue;
    const el = node.nodeType === 1 ? node : node.parentElement;
    const ed = el?.closest?.('[data-editable]');
    if (ed) return ed;
  }
  for (const node of [range.commonAncestorContainer, range.startContainer, range.endContainer]) {
    if (!node) continue;
    const el = node.nodeType === 1 ? node : node.parentElement;
    const ed = el?.closest?.('.page-inner-stack');
    if (ed) return ed;
  }
  return null;
}

function positionFloatingEditorBar(range) {
  if (!floatingEditorBarEl || !range) return;
  const rect = range.getBoundingClientRect();
  if (!rect || (rect.width === 0 && rect.height === 0)) return;
  floatingEditorBarEl.classList.remove('hidden');
  const barW = floatingEditorBarEl.offsetWidth || 380;
  const left = Math.max(12, Math.min(window.innerWidth - barW - 12, rect.left + rect.width / 2 - barW / 2));
  const top = Math.max(54, rect.top - 46);
  floatingEditorBarEl.style.left = `${left}px`;
  floatingEditorBarEl.style.top = `${top}px`;
}

function capturePageSelection() {
  if (applyingPageStyle) return;
  const sel = window.getSelection?.();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
    if (floatingEditorBarEl && !document.activeElement?.closest?.('#floating-editor-bar')) {
      floatingEditorBarEl.classList.add('hidden');
    }
    return;
  }
  const range = sel.getRangeAt(0);
  if (findEditableForRange(range)) {
    savedPageRange = range.cloneRange();
    positionFloatingEditorBar(range);
  }
}

canvasViewportEl.addEventListener('dblclick', (e) => {
  const target = e.target.closest('[data-dbl-edit]');
  if (!target) return;
  if (target.dataset.dblEdit === 'body' && store.getActivePage()?.type === 'toc') return;
  setInteractionMode('text');
});

canvasViewportEl.addEventListener('mouseup', capturePageSelection);
canvasViewportEl.addEventListener('keyup', capturePageSelection);
document.addEventListener('selectionchange', capturePageSelection);

function serializeEditableBody(bodyEl) {
  const stanzas = [...bodyEl.querySelectorAll('.stanza')];
  if (stanzas.length > 0) {
    return stanzas.map(st => {
      const sherLines = [...st.querySelectorAll('.sher-line')];
      if (sherLines.length > 0) {
        return sherLines.map(l => l.innerHTML.replace(/&nbsp;/g, ' ').trim()).join('\n');
      }
      return st.innerHTML
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<div>/gi, '\n')
        .replace(/<\/div>/gi, '')
        .trim();
    }).join('\n\n');
  }
  return bodyEl.innerHTML
    .replace(/<div[^>]*class="poem-width-handle[^"]*"[^>]*><\/div>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .trim();
}

function syncEditableToStore(editableEl) {
  const field = editableEl?.dataset?.editable;
  if (!field) return;
  if (field === 'title') {
    store.getActivePage().title = editableEl.innerHTML.replace(/<br\s*\/?>/gi, ' ').trim();
  } else if (field === 'subtitle') {
    store.getActivePage().subtitle = editableEl.innerHTML.replace(/<br\s*\/?>/gi, ' ').trim();
  } else if (field === 'poet') {
    store.getActivePage().poet = editableEl.innerHTML.replace(/<br\s*\/?>/gi, ' ').trim();
  } else if (field === 'translation') {
    store.getActivePage().translation = editableEl.innerHTML.replace(/<br\s*\/?>/gi, '\n').trim();
  } else if (field === 'body') {
    store.getActivePage().body = serializeEditableBody(editableEl);
  }
  store.save();
  // Update active page card title in-place without rebuilding sidebar DOM during focusout/click
  const activeCardTitle = pagesListEl.querySelector('.page-card.active .page-card-title');
  if (activeCardTitle) {
    const p = store.getActivePage();
    activeCardTitle.textContent = (p.title || (p.body ? p.body.replace(/<[^>]+>/g, '').slice(0, 28) : 'Untitled Page'));
  }
  if (activeTab === 'content') renderInspector();
}

canvasViewportEl.addEventListener('input', (e) => {
  const editable = e.target.closest('[data-editable]');
  if (editable) {
    syncEditableToStore(editable);
    return;
  }
  const layerEd = e.target.closest('[data-editable-layer]');
  if (layerEd) {
    const layer = store.getActivePage()?.layers?.find(l => l.id === layerEd.dataset.editableLayer);
    if (layer) {
      layer.text = serializeEditableBody(layerEd);
      store.save();
    }
  }
});

canvasViewportEl.addEventListener('focusout', (e) => {
  const editable = e.target.closest('[data-editable]');
  if (editable) syncEditableToStore(editable);
});

function applyPageSelectionStyle(styleProp, styleVal, mode = 'span') {
  const sel = window.getSelection?.();
  const targetRange = (sel && sel.rangeCount > 0 && !sel.isCollapsed) ? sel.getRangeAt(0) : savedPageRange;
  if (!targetRange) return;
  const editable = findEditableForRange(targetRange);
  if (!editable) return;

  // Focus the contenteditable element so document.execCommand works even after clicking <select> or <input type="color">
  applyingPageStyle = true;
  try {
    editable.focus({ preventScroll: true });
    sel.removeAllRanges();
    sel.addRange(targetRange);
    const range = sel.getRangeAt(0);

    if (mode === 'clear') {
      const txt = range.toString();
      range.deleteContents();
      const tn = document.createTextNode(txt);
      range.insertNode(tn);
      const newRange = document.createRange();
      newRange.selectNodeContents(tn);
      sel.removeAllRanges();
      sel.addRange(newRange);
      savedPageRange = newRange.cloneRange();
    } else {
      const makeStyledSpan = () => {
        const el = document.createElement('span');
        if (mode === 'bold') el.style.fontWeight = 'bold';
        else if (mode === 'italic') el.style.fontStyle = 'italic';
        else if (mode === 'underline') el.style.textDecoration = 'underline';
        else el.style[styleProp] = styleVal;
        return el;
      };

      const frag = range.extractContents();
      if (frag.querySelector('div, p, h1, h2')) {
        // Multi-line selection: wrap each text node inside the extracted fragment so block/line structure stays intact
        const walker = document.createTreeWalker(frag, NodeFilter.SHOW_TEXT);
        const textNodes = [];
        let n;
        while ((n = walker.nextNode())) {
          if (n.nodeValue && n.nodeValue.trim() !== '') textNodes.push(n);
        }
        const createdSpans = [];
        textNodes.forEach(tn => {
          const sp = makeStyledSpan();
          tn.parentNode.insertBefore(sp, tn);
          sp.appendChild(tn);
          createdSpans.push(sp);
        });
        range.insertNode(frag);
        if (createdSpans.length > 0) {
          const newRange = document.createRange();
          newRange.setStartBefore(createdSpans[0]);
          newRange.setEndAfter(createdSpans[createdSpans.length - 1]);
          sel.removeAllRanges();
          sel.addRange(newRange);
          savedPageRange = newRange.cloneRange();
          positionFloatingEditorBar(newRange);
        }
      } else {
        const el = makeStyledSpan();
        el.appendChild(frag);
        range.insertNode(el);
        const newRange = document.createRange();
        newRange.selectNodeContents(el);
        sel.removeAllRanges();
        sel.addRange(newRange);
        savedPageRange = newRange.cloneRange();
        positionFloatingEditorBar(newRange);
      }
    }

    // Sync all editable fields on the active page
    syncEditableToStore(editable);
    const activeWrap = canvasViewportEl.querySelector(`[data-page-idx="${store.state.activePageIndex}"]`);
    activeWrap?.querySelectorAll('[data-editable]').forEach(ed => {
      if (ed !== editable) syncEditableToStore(ed);
    });
  } finally {
    setTimeout(() => { applyingPageStyle = false; }, 50);
  }
}

if (floatingEditorBarEl) {
  floatingEditorBarEl.addEventListener('mousedown', (e) => {
    capturePageSelection();
    if (e.target.closest('.rt-btn') || e.target.closest('.font-picker-trigger') || e.target.closest('.font-picker-item')) {
      e.preventDefault();
    }
  });

  floatingEditorBarEl.addEventListener('click', (e) => {
    const fpToggle = e.target.closest('[data-fp-toggle]');
    if (fpToggle) {
      e.stopPropagation();
      const menu = document.getElementById(`fp-menu-${fpToggle.dataset.fpToggle}`);
      document.querySelectorAll('.font-picker-menu').forEach(m => { if (m !== menu) m.classList.add('hidden'); });
      menu?.classList.toggle('hidden');
      return;
    }
    const fpPick = e.target.closest('[data-fp-pick]');
    if (fpPick) {
      e.stopPropagation();
      document.getElementById(`fp-menu-${fpPick.dataset.fpPick}`)?.classList.add('hidden');
      const f = FONTS.find(item => item.id === fpPick.dataset.fontId);
      if (f) applyPageSelectionStyle('fontFamily', f.css.replace(/"/g, "'"));
      return;
    }
    const rtBtn = e.target.closest('[data-page-rt]');
    if (rtBtn) {
      applyPageSelectionStyle('', '', rtBtn.dataset.pageRt);
    }
  });

  floatingEditorBarEl.addEventListener('change', (e) => {
    if (e.target.id === 'page-rt-size' && e.target.value) {
      applyPageSelectionStyle('fontSize', `${e.target.value}pt`);
      e.target.value = '';
    } else if (e.target.id === 'page-rt-color') {
      applyPageSelectionStyle('color', e.target.value);
    }
  });
}

// =========================================================
// RIGHT INSPECTOR (4 TABS)
// =========================================================
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    activeTab = btn.dataset.tab;
    renderInspector();
  });
});

function renderInspector() {
  const state = store.state;
  const page = store.getActivePage();
  const book = state.book;
  const theme = store.getTheme();
  if (!page) return;

  if (activeTab === 'content') {
    inspectorBodyEl.innerHTML = `
      <div class="section-card">
        <div class="section-title">Page Content</div>
        <div class="form-grid">
          <div class="form-group">
            <label>Page Type</label>
            <select data-page-bind="type">
              ${PAGE_TYPES.map(t => `<option value="${t.id}" ${page.type === t.id ? 'selected' : ''}>${t.name}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Script Direction</label>
            <select data-page-bind="dir">
              <option value="ltr" ${page.dir === 'ltr' ? 'selected' : ''}>LTR (English / Hindi)</option>
              <option value="rtl" ${page.dir === 'rtl' ? 'selected' : ''}>RTL (Urdu / Arabic)</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label>Title / Heading</label>
          <input type="text" data-page-bind="title" value="${escAttr(page.title)}" placeholder="Shayari or Nazm title" />
        </div>
        <div class="form-group">
          <label>Subtitle / Section Tag</label>
          <input type="text" data-page-bind="subtitle" value="${escAttr(page.subtitle)}" placeholder="e.g., Sher • I or Ghazal" />
        </div>
        ${page.type === 'toc' ? `
          <div class="section-card" style="padding:10px 0 0;border-bottom:none;">
            <div class="section-title">Fehrist / Table of Contents Style</div>
            <div class="form-grid">
              <div class="form-group">
                <label>Leader Line</label>
                <select data-page-bind="tocLeader">
                  <option value="dotted" ${(page.tocLeader || 'dotted') === 'dotted' ? 'selected' : ''}>Dotted (.......)</option>
                  <option value="dashed" ${page.tocLeader === 'dashed' ? 'selected' : ''}>Dashed (- - - -)</option>
                  <option value="solid" ${page.tocLeader === 'solid' ? 'selected' : ''}>Solid Line (____)</option>
                  <option value="none" ${page.tocLeader === 'none' ? 'selected' : ''}>None (Blank)</option>
                </select>
              </div>
              <div class="form-group">
                <label>Row Gap (pt)</label>
                <div class="stepper">
                  <button type="button" data-step-prop="tocRowGapPt" data-step="-1" data-min="2" data-max="24" data-curr="${page.tocRowGapPt ?? 7}">−</button>
                  <input type="number" min="2" max="24" step="1" data-page-num="tocRowGapPt" value="${page.tocRowGapPt ?? 7}" />
                  <button type="button" data-step-prop="tocRowGapPt" data-step="1" data-min="2" data-max="24" data-curr="${page.tocRowGapPt ?? 7}">+</button>
                </div>
              </div>
            </div>
            <div class="form-group">
              <label>Entry Font Size (pt)</label>
              <div class="stepper">
                <button type="button" data-step-prop="tocFontSizePt" data-step="-0.5" data-min="7" data-max="18" data-curr="${page.tocFontSizePt ?? 10.5}">−</button>
                <input type="number" min="7" max="18" step="0.5" data-page-num="tocFontSizePt" value="${page.tocFontSizePt ?? 10.5}" />
                <button type="button" data-step-prop="tocFontSizePt" data-step="0.5" data-min="7" data-max="18" data-curr="${page.tocFontSizePt ?? 10.5}">+</button>
              </div>
            </div>
            <label class="checkbox-row">
              <input type="checkbox" data-page-check="tocShowPoet" ${page.tocShowPoet !== false ? 'checked' : ''} />
              Show Poet / Takhallus next to titles
            </label>
            <label class="checkbox-row">
              <input type="checkbox" data-page-check="tocShowNumbers" ${page.tocShowNumbers !== false ? 'checked' : ''} />
              Show Page Numbers
            </label>
            <div class="form-group">
              <label>Include in Fehrist</label>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">
                ${[
                  ['shayari', 'Shayari'],
                  ['nazm', 'Nazm'],
                  ['ghazal', 'Ghazal'],
                  ['dedication', 'Dedication'],
                  ['quote', 'Quote / Art']
                ].map(([tid, tlabel]) => {
                  const inc = Array.isArray(page.tocIncludeTypes) ? page.tocIncludeTypes : ['shayari', 'nazm', 'ghazal', 'dedication', 'quote'];
                  return `<label class="checkbox-row" style="font-size:11.5px;">
                    <input type="checkbox" data-toc-include="${tid}" ${inc.includes(tid) ? 'checked' : ''} />
                    ${tlabel}
                  </label>`;
                }).join('')}
              </div>
            </div>
            <label class="checkbox-row">
              <input type="checkbox" data-page-check="tocCustomMode" ${page.tocCustomMode ? 'checked' : ''} />
              Use Custom Manual Fehrist Entries
            </label>
            ${!page.tocCustomMode ? `
              <div class="form-grid">
                <div class="form-group">
                  <label>Start at Entry #</label>
                  <input type="number" min="1" step="1" data-page-num="tocStartEntry" value="${page.tocStartEntry ?? 1}" />
                </div>
                <div class="form-group">
                  <label>Entries Per Page (0=All)</label>
                  <input type="number" min="0" step="1" data-page-num="tocMaxEntries" value="${page.tocMaxEntries ?? 0}" />
                </div>
              </div>
              <button type="button" class="btn btn-secondary btn-xs" id="btn-add-next-toc">+ Add Next Fehrist Page (Multi-Page)</button>
            ` : ''}
            ${page.tocCustomMode ? `
              <div class="form-group">
                <label>Custom Entries (Title | Page# per line)</label>
                <textarea rows="5" data-page-bind="body" placeholder="Khamoshi | 4&#10;Chaand aur Shaam | 5">${escAttr(page.body)}</textarea>
              </div>
              <div class="form-grid" style="align-items:end;">
                <div class="form-group">
                  <label>Number of Fehrist Pages</label>
                  <input id="toc-manual-page-count" type="number" min="1" max="15" step="1" value="2" />
                </div>
                <button type="button" class="btn btn-secondary btn-xs" id="btn-split-manual-toc" style="height:32px;justify-content:center;">Split Across Pages</button>
              </div>
            ` : ''}
          </div>
        ` : `
          <div class="form-group">
            <label>Shayari / Nazm / Body Text</label>
            <textarea id="page-body-textarea" rows="8" data-page-bind="body" placeholder="Write your verse here... Blank line creates a new stanza.">${escAttr(page.body)}</textarea>
          </div>
        `}
        <div class="form-group">
          <label>Poet / Takhallus / Attribution</label>
          <input type="text" data-page-bind="poet" value="${escAttr(page.poet)}" placeholder="e.g., — Mirza Ghalib" />
        </div>
        <div class="form-group">
          <label>Translation / Meaning / Footnote</label>
          <textarea rows="3" data-page-bind="translation" placeholder="Optional translation or word meanings...">${escAttr(page.translation)}</textarea>
        </div>
      </div>

      <div class="section-card">
        <div class="section-title">Multiple Content Areas &amp; Layers</div>
        <div class="form-grid">
          <button type="button" class="btn btn-secondary" id="btn-add-content-area">+ New Content Area</button>
          <button type="button" class="btn btn-secondary" id="btn-copy-content-area">Copy Content Area</button>
        </div>
        <div class="form-grid">
          <button type="button" class="btn btn-secondary" id="btn-add-text-layer">+ Floating Text</button>
          <button type="button" class="btn btn-secondary" id="btn-jump-vectors">+ Vector Art / PNG</button>
        </div>
      </div>
    `;
  } else if (activeTab === 'typography') {
    const langFonts = getFontsForLanguage(book.language);
    const titleSize = page.titleSizePt ?? (page.type === 'cover' ? 28 : book.typography.titleSizePt);
    const bodySize = page.bodySizePt ?? book.typography.bodySizePt;
    const lineHeight = page.lineHeight ?? book.typography.lineHeight;
    const letterSpacing = page.letterSpacing ?? book.typography.letterSpacing;
    const wordSpacing = page.wordSpacing ?? 0;
    const stanzaGap = page.stanzaGapPt ?? 12;
    const poemWidth = page.poemWidthPct ?? 72;

    inspectorBodyEl.innerHTML = `
      <div class="section-card">
        <div class="section-title">Font &amp; Size</div>
        <div class="form-group">
          <label>Title Font</label>
          ${renderFontPicker('titleFont', page.titleFont, book.language, 'Theme Default')}
        </div>
        <div class="form-group">
          <label>Title Size (pt)</label>
          <div class="stepper">
            <button type="button" data-step-prop="titleSizePt" data-step="-1" data-min="10" max="60" data-max="60" data-curr="${titleSize}">−</button>
            <input type="number" min="10" max="60" step="1" data-page-num="titleSizePt" value="${titleSize}" />
            <button type="button" data-step-prop="titleSizePt" data-step="1" data-min="10" data-max="60" data-curr="${titleSize}">+</button>
          </div>
        </div>
        <div class="form-group">
          <label>Body / Shayari Font</label>
          ${renderFontPicker('bodyFont', page.bodyFont, book.language, 'Theme Default')}
        </div>
        <div class="form-group">
          <label>Body Size (pt)</label>
          <div class="stepper">
            <button type="button" data-step-prop="bodySizePt" data-step="-0.5" data-min="7" data-max="32" data-curr="${bodySize}">−</button>
            <input type="number" min="7" max="32" step="0.5" data-page-num="bodySizePt" value="${bodySize}" />
            <button type="button" data-step-prop="bodySizePt" data-step="0.5" data-min="7" data-max="32" data-curr="${bodySize}">+</button>
          </div>
        </div>
      </div>

      <div class="section-card">
        <div class="section-title">Separate Title &amp; Content Alignment</div>
        <div class="form-group">
          <label>Title Position / Alignment</label>
          <div class="btn-group-row btn-group-row-3">
            ${['left', 'center', 'right'].map(a => `
              <button type="button" class="pill-btn ${(page.titleAlign || 'center') === a ? 'active' : ''}" data-set-prop="titleAlign" data-val="${a}">${a[0].toUpperCase() + a.slice(1)}</button>
            `).join('')}
          </div>
        </div>
        <div class="form-group">
          <label>Content Text Alignment</label>
          <div class="btn-group-row">
            ${['left', 'center', 'right', 'justify'].map(a => `
              <button type="button" class="pill-btn ${(page.textAlign || 'center') === a ? 'active' : ''}" data-set-prop="textAlign" data-val="${a}">${a[0].toUpperCase() + a.slice(1)}</button>
            `).join('')}
          </div>
        </div>
        <div class="form-group">
          <label>Vertical Position</label>
          <div class="btn-group-row btn-group-row-3">
            ${['top', 'center', 'bottom'].map(v => `
              <button type="button" class="pill-btn ${(page.verticalAlign || 'center') === v ? 'active' : ''}" data-set-prop="verticalAlign" data-val="${v}">${v[0].toUpperCase() + v.slice(1)}</button>
            `).join('')}
          </div>
        </div>
        <div class="form-grid">
          <div class="form-group">
            <label>Line Spacing</label>
            <select data-page-num-select="lineHeight">
              ${[1.0, 1.15, 1.35, 1.5, 1.75, 2.0, 2.25, 2.5].map(lh => `
                <option value="${lh}" ${Number(lineHeight) === lh ? 'selected' : ''}>${lh}</option>
              `).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Stanza Gap (pt)</label>
            <div class="stepper">
              <button type="button" data-step-prop="stanzaGapPt" data-step="-2" data-min="0" data-curr="${stanzaGap}">−</button>
              <input type="number" min="0" step="1" data-page-num="stanzaGapPt" value="${stanzaGap}" />
              <button type="button" data-step-prop="stanzaGapPt" data-step="2" data-min="0" data-curr="${stanzaGap}">+</button>
            </div>
          </div>
        </div>
        <div class="form-grid">
          <div class="form-group">
            <label>Letter Spacing (px)</label>
            <div class="stepper">
              <button type="button" data-step-prop="letterSpacing" data-step="-0.5" data-min="-2" data-max="8" data-curr="${letterSpacing}">−</button>
              <input type="number" min="-2" max="8" step="0.5" data-page-num="letterSpacing" value="${letterSpacing}" />
              <button type="button" data-step-prop="letterSpacing" data-step="0.5" data-min="-2" data-max="8" data-curr="${letterSpacing}">+</button>
            </div>
          </div>
          <div class="form-group">
            <label>Word Spacing (px)</label>
            <div class="stepper">
              <button type="button" data-step-prop="wordSpacing" data-step="-1" data-min="-6" data-max="20" data-curr="${wordSpacing}">−</button>
              <input type="number" min="-6" max="20" step="0.5" data-page-num="wordSpacing" value="${wordSpacing}" />
              <button type="button" data-step-prop="wordSpacing" data-step="1" data-min="-6" data-max="20" data-curr="${wordSpacing}">+</button>
            </div>
          </div>
        </div>
        <button type="button" class="btn btn-ghost btn-xs" id="btn-reset-spacing">Reset Letter &amp; Word Spacing (0)</button>
      </div>

      <div class="section-card">
        <div class="section-title">Poem Block Width &amp; Indents (MS Word Style)</div>
        <div class="form-group">
          <label>Block Width (use Auto to avoid big word gaps)</label>
          <div class="btn-group-row btn-group-row-6" style="margin-bottom:6px;">
            <button type="button" class="pill-btn ${poemWidth === 'auto' ? 'active' : ''}" data-set-prop="poemWidthPct" data-val="auto">Auto</button>
            ${[50, 65, 75, 85, 100].map(w => `
              <button type="button" class="pill-btn ${Number(poemWidth) === w ? 'active' : ''}" data-set-num-prop="poemWidthPct" data-val="${w}">${w}%</button>
            `).join('')}
          </div>
          <div class="stepper">
            <button type="button" data-step-prop="poemWidthPct" data-step="-5" data-min="25" data-max="100" data-curr="${poemWidth === 'auto' ? 70 : poemWidth}">−</button>
            <input type="number" min="25" max="100" step="1" data-page-num="poemWidthPct" value="${poemWidth === 'auto' ? 70 : poemWidth}" />
            <button type="button" data-step-prop="poemWidthPct" data-step="5" data-min="25" data-max="100" data-curr="${poemWidth === 'auto' ? 70 : poemWidth}">+</button>
          </div>
        </div>
        <div class="form-grid">
          <div class="form-group">
            <label>Left Indent (mm)</label>
            <div class="stepper">
              <button type="button" data-step-prop="bodyIndentLeft" data-step="-2" data-min="0" data-max="60" data-curr="${page.bodyIndentLeft || 0}">−</button>
              <input type="number" min="0" max="60" step="1" data-page-num="bodyIndentLeft" value="${page.bodyIndentLeft || 0}" />
              <button type="button" data-step-prop="bodyIndentLeft" data-step="2" data-min="0" data-max="60" data-curr="${page.bodyIndentLeft || 0}">+</button>
            </div>
          </div>
          <div class="form-group">
            <label>Right Indent (mm)</label>
            <div class="stepper">
              <button type="button" data-step-prop="bodyIndentRight" data-step="-2" data-min="0" data-max="60" data-curr="${page.bodyIndentRight || 0}">−</button>
              <input type="number" min="0" max="60" step="1" data-page-num="bodyIndentRight" value="${page.bodyIndentRight || 0}" />
              <button type="button" data-step-prop="bodyIndentRight" data-step="2" data-min="0" data-max="60" data-curr="${page.bodyIndentRight || 0}">+</button>
            </div>
          </div>
        </div>
        <div class="form-group">
          <label>Block Position on Page</label>
          <div class="btn-group-row btn-group-row-3">
            ${['left', 'center', 'right'].map(pos => `
              <button type="button" class="pill-btn ${(page.poemAlign || 'center') === pos ? 'active' : ''}" data-set-prop="poemAlign" data-val="${pos}">${pos[0].toUpperCase() + pos.slice(1)}</button>
            `).join('')}
          </div>
        </div>
        <button type="button" class="btn ${page.equalWidthShers ? 'btn-primary' : 'btn-secondary'}" id="btn-toggle-equal-shers" style="justify-content:center;">
          Match Longest Line (Justify): ${page.equalWidthShers ? 'ON' : 'OFF'}
        </button>
      </div>

      <div class="section-card">
        <div class="section-title">Move Title &amp; Content (mm)</div>
        <div class="form-grid">
          <div class="form-group">
            <label>Title X (mm)</label>
            <input type="number" step="1" data-page-num="titleOffsetX" value="${page.titleOffsetX || 0}" />
          </div>
          <div class="form-group">
            <label>Title Y (mm)</label>
            <input type="number" step="1" data-page-num="titleOffsetY" value="${page.titleOffsetY || 0}" />
          </div>
        </div>
        <div class="form-grid">
          <div class="form-group">
            <label>Content X (mm)</label>
            <input type="number" step="1" data-page-num="bodyOffsetX" value="${page.bodyOffsetX || 0}" />
          </div>
          <div class="form-group">
            <label>Content Y (mm)</label>
            <input type="number" step="1" data-page-num="bodyOffsetY" value="${page.bodyOffsetY || 0}" />
          </div>
        </div>
        <button class="btn btn-ghost btn-xs" id="btn-reset-positions">Reset Positions</button>
        <button class="btn btn-secondary" id="btn-apply-typo-all">Apply Typography &amp; Layout to All Pages</button>
      </div>
    `;
  } else if (activeTab === 'vectors') {
    const layers = page.layers || [];
    const selectedLayer = layers.find(l => l.id === state.selectedLayerId);
    const activeLayerIds = new Set(layers.map(l => l.id));
    for (const id of [...multiSelectedLayerIds]) {
      if (!activeLayerIds.has(id)) multiSelectedLayerIds.delete(id);
    }
    const filteredVectors = vectorCategoryFilter === 'all'
      ? ALL_VECTORS
      : ALL_VECTORS.filter(v => v.category === vectorCategoryFilter);
    const accentColor = page.customAccent || theme.accent;

    inspectorBodyEl.innerHTML = `
      <div class="section-card">
        <div class="section-title">Upload Custom PNG / Vector Image</div>
        <label class="btn btn-secondary" style="justify-content:center;">
          Upload PNG / SVG / JPG
          <input id="input-upload-png" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden />
        </label>
        ${state.assets.length > 0 ? `
          <div class="form-group">
            <label>Uploaded Assets (click to add to page)</label>
            <div class="asset-grid">
              ${state.assets.map(a => `
                <div class="asset-thumb" data-place-asset="${a.id}" title="Click to add to current page">
                  <img src="${a.dataUrl}" alt="${escAttr(a.name)}" />
                  <span>${escAttr(a.name)}</span>
                </div>
              `).join('')}
            </div>
          </div>
        ` : '<span style="font-size:11px;color:var(--ui-muted);">Upload any PNG, SVG, or JPG to place &amp; customize anywhere on the page.</span>'}
      </div>

      <div class="section-card">
        <div class="section-title">Vector Library (${filteredVectors.length})</div>
        <div style="font-size:11px;color:var(--ui-muted);">Click any vector to add it (click again to add duplicates), or check multiple to add together. Move anywhere: top, below title, bottom, or watermark.</div>
        <div class="vector-filter-bar">
          <button type="button" class="vector-filter-btn ${vectorCategoryFilter === 'all' ? 'active' : ''}" data-vec-filter="all">All</button>
          <button type="button" class="vector-filter-btn ${vectorCategoryFilter === 'art' ? 'active' : ''}" data-vec-filter="art">Art &amp; Motifs</button>
          <button type="button" class="vector-filter-btn ${vectorCategoryFilter === 'divider' ? 'active' : ''}" data-vec-filter="divider">Dividers</button>
          <button type="button" class="vector-filter-btn ${vectorCategoryFilter === 'watermark' ? 'active' : ''}" data-vec-filter="watermark">Watermarks</button>
        </div>
        ${pickedVectorIds.size > 0 ? `
          <div class="form-grid" style="margin-top:4px;">
            <button type="button" class="btn btn-primary btn-xs" id="btn-add-picked-vectors">+ Add Selected (${pickedVectorIds.size})</button>
            <button type="button" class="btn btn-ghost btn-xs" id="btn-clear-picked-vectors">Clear Selection</button>
          </div>
        ` : ''}
        <div class="vector-grid">
          ${filteredVectors.map(v => `
            <div class="vector-option" data-place-vector="${v.id}" title="Click to add ${escAttr(v.name)} to page">
              <input type="checkbox" class="vec-pick-box" data-vec-pick="${v.id}" ${pickedVectorIds.has(v.id) ? 'checked' : ''} title="Select for batch add" />
              ${v.svg}
              <span>${v.name}</span>
            </div>
          `).join('')}
        </div>
      </div>

      ${layers.length > 0 ? `
        <div class="section-card">
          <div class="section-title">Vectors &amp; Layers on Page (${layers.length})</div>
          <div class="layer-list">
            ${layers.map(l => `
              <div class="layer-row ${l.id === state.selectedLayerId ? 'active' : ''} ${l.visible === false ? 'is-hidden' : ''}" data-select-layer="${l.id}">
                <input type="checkbox" data-layer-multi="${l.id}" ${multiSelectedLayerIds.has(l.id) ? 'checked' : ''} title="Multi-select layer" />
                <span class="layer-row-name">${escAttr(getLayerLabel(l))}</span>
                <div class="layer-row-actions">
                  <button type="button" class="btn btn-ghost btn-xs" data-toggle-layer-vis="${l.id}" title="${l.visible === false ? 'Show' : 'Hide'}">${l.visible === false ? 'Hidden' : 'Visible'}</button>
                  <button type="button" class="btn btn-ghost btn-xs" data-dup-layer="${l.id}" title="Duplicate">⧉</button>
                  <button type="button" class="btn btn-danger btn-xs" data-del-layer="${l.id}" title="Delete">✕</button>
                </div>
              </div>
            `).join('')}
          </div>
          ${multiSelectedLayerIds.size > 1 ? `
            <div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--ui-border);display:flex;flex-direction:column;gap:6px;">
              <div style="font-size:11px;font-weight:600;color:var(--ui-muted);">Bulk Edit (${multiSelectedLayerIds.size} selected)</div>
              <div class="form-grid">
                <button type="button" class="btn btn-secondary btn-xs" id="btn-bulk-show">Show All</button>
                <button type="button" class="btn btn-secondary btn-xs" id="btn-bulk-hide">Hide All</button>
              </div>
              <div class="form-grid">
                <div class="form-group">
                  <label>Set Size %</label>
                  <input type="number" id="inp-bulk-size" min="5" max="150" value="35" />
                </div>
                <div class="form-group">
                  <label>Set Opacity (0.05-1)</label>
                  <input type="number" id="inp-bulk-opacity" min="0.05" max="1" step="0.05" value="0.9" />
                </div>
              </div>
              <div class="form-grid">
                <button type="button" class="btn btn-secondary btn-xs" id="btn-bulk-apply">Apply Size &amp; Opacity</button>
                <button type="button" class="btn btn-danger btn-xs" id="btn-bulk-delete">Delete Selected</button>
              </div>
            </div>
          ` : ''}
        </div>
      ` : ''}

      ${selectedLayer ? `
        <div class="section-card" style="border-color:#3b82f6;">
          <div class="section-title" style="color:#60a5fa;">Customize: ${escAttr(getLayerLabel(selectedLayer))}</div>
          <label class="checkbox-row">
            <input type="checkbox" data-layer-check="visible" ${selectedLayer.visible !== false ? 'checked' : ''} />
            Visible on Page
          </label>
          ${selectedLayer.kind === 'content' ? `
            <div class="form-group">
              <label>Content Text</label>
              <textarea rows="4" data-layer-bind="text">${escAttr(selectedLayer.text || '')}</textarea>
            </div>
            <div class="form-grid">
              <div class="form-group">
                <label>Font Size (${selectedLayer.fontSizePt ?? 12}pt)</label>
                <input type="number" min="7" max="36" step="0.5" data-layer-num="fontSizePt" value="${selectedLayer.fontSizePt ?? 12}" />
              </div>
              <div class="form-group">
                <label>Alignment</label>
                <select data-layer-bind="textAlign">
                  <option value="left" ${selectedLayer.textAlign === 'left' ? 'selected' : ''}>Left</option>
                  <option value="center" ${(selectedLayer.textAlign || 'center') === 'center' ? 'selected' : ''}>Center</option>
                  <option value="right" ${selectedLayer.textAlign === 'right' ? 'selected' : ''}>Right</option>
                </select>
              </div>
            </div>
            <div class="form-group">
              <label>Width (${selectedLayer.widthPct === 'auto' ? 'Auto' : (selectedLayer.widthPct || 60) + '%'})</label>
              <input type="range" min="15" max="100" step="1" data-layer-num="widthPct" value="${selectedLayer.widthPct === 'auto' ? 65 : (selectedLayer.widthPct || 60)}" />
            </div>
            <label class="checkbox-row">
              <input type="checkbox" data-layer-check="equalWidthShers" ${selectedLayer.equalWidthShers ? 'checked' : ''} />
              Match Longest Line (Justify)
            </label>
          ` : selectedLayer.kind === 'text' ? `
            <div class="form-group">
              <label>Text Content</label>
              <textarea rows="2" data-layer-bind="text">${escAttr(selectedLayer.text || '')}</textarea>
            </div>
            <div class="form-group">
              <label>Font Size (${selectedLayer.fontSizePt || 11}pt)</label>
              <input type="range" min="7" max="32" step="1" data-layer-num="fontSizePt" value="${selectedLayer.fontSizePt || 11}" />
            </div>
          ` : `
            <div class="form-group">
              <label>Size / Width (${selectedLayer.widthPct || 30}%)</label>
              <input type="range" min="5" max="150" step="1" data-layer-num="widthPct" value="${selectedLayer.widthPct || 30}" />
            </div>
          `}
          <div class="form-grid">
            <div class="form-group">
              <label>Opacity (${Math.round((selectedLayer.opacity ?? 1) * 100)}%)</label>
              <input type="range" min="0.05" max="1" step="0.05" data-layer-num="opacity" value="${selectedLayer.opacity ?? 1}" />
            </div>
            <div class="form-group">
              <label>Rotation (${selectedLayer.rotation || 0}°)</label>
              <input type="range" min="-180" max="180" step="5" data-layer-num="rotation" value="${selectedLayer.rotation || 0}" />
            </div>
          </div>
          ${selectedLayer.kind !== 'png' ? `
            <div class="form-grid">
              <div class="form-group">
                <label>Color</label>
                <input type="color" data-layer-bind="color" value="${selectedLayer.color || accentColor}" />
              </div>
              <div class="form-group" style="justify-content:flex-end;">
                <button type="button" class="btn btn-ghost btn-xs" id="btn-reset-layer-color">Reset Color</button>
              </div>
            </div>
          ` : ''}
          <div class="form-grid">
            <div class="form-group">
              <label>X Pos (${selectedLayer.x}%)</label>
              <input type="number" min="0" max="100" data-layer-num="x" value="${selectedLayer.x}" />
            </div>
            <div class="form-group">
              <label>Y Pos (${selectedLayer.y}%)</label>
              <input type="number" min="0" max="100" data-layer-num="y" value="${selectedLayer.y}" />
            </div>
          </div>
          <div class="form-group">
            <label>Quick Placement</label>
            <div class="btn-group-row btn-group-row-5">
              <button type="button" data-layer-preset="top">Top</button>
              <button type="button" data-layer-preset="below-title">Title</button>
              <button type="button" data-layer-preset="center">Center</button>
              <button type="button" data-layer-preset="bottom">Bottom</button>
              <button type="button" data-layer-preset="watermark">Watermark</button>
            </div>
          </div>
          <div class="form-grid">
            <button type="button" class="btn btn-secondary btn-xs" id="btn-dup-selected-layer">Duplicate</button>
            <button type="button" class="btn btn-danger btn-xs" id="btn-delete-layer">Remove Layer</button>
          </div>
        </div>
      ` : ''}

      <div class="section-card">
        <div class="section-title">Page Border Frame</div>
        <div class="form-group">
          <select data-page-bind="border">
            ${PAGE_BORDERS.map(b => `<option value="${b.id}" ${page.border === b.id ? 'selected' : ''}>${b.name}</option>`).join('')}
          </select>
        </div>
      </div>
    `;
  } else if (activeTab === 'page') {
    inspectorBodyEl.innerHTML = `
      <div class="section-card">
        <div class="section-title">Page Colors &amp; Paper</div>
        <div class="form-grid" style="grid-template-columns:repeat(3,1fr);">
          <div class="form-group">
            <label>Paper Bg</label>
            <input type="color" data-page-bind="customBg" value="${page.customBg || theme.bg}" />
          </div>
          <div class="form-group">
            <label>Ink Text</label>
            <input type="color" data-page-bind="customText" value="${page.customText || theme.text}" />
          </div>
          <div class="form-group">
            <label>Accent</label>
            <input type="color" data-page-bind="customAccent" value="${page.customAccent || theme.accent}" />
          </div>
        </div>
        <div class="form-grid">
          <div class="form-group">
            <label>Paper Texture</label>
            <select data-page-bind="paperTexture">
              <option value="">Theme Default</option>
              <option value="none" ${page.paperTexture === 'none' ? 'selected' : ''}>Clean Smooth</option>
              <option value="grain" ${page.paperTexture === 'grain' ? 'selected' : ''}>Fine Paper Grain</option>
              <option value="vignette" ${page.paperTexture === 'vignette' ? 'selected' : ''}>Aged Vignette</option>
            </select>
          </div>
          <div class="form-group" style="justify-content:flex-end;">
            <button class="btn btn-ghost btn-xs" id="btn-reset-page-colors">Reset to Theme</button>
          </div>
        </div>
      </div>

      <div class="section-card">
        <div class="section-title">Header &amp; Page Numbers</div>
        <label class="checkbox-row">
          <input type="checkbox" data-page-check="showPageNumber" ${page.showPageNumber !== false ? 'checked' : ''} />
          Show Page Number on this page
        </label>
        <label class="checkbox-row">
          <input type="checkbox" data-page-check="showHeader" ${page.showHeader ? 'checked' : ''} />
          Show Running Header
        </label>
        <div class="form-group">
          <label>Custom Header Text (optional)</label>
          <input type="text" data-page-bind="headerText" value="${escAttr(page.headerText)}" placeholder="${escAttr(book.title)}" />
        </div>
        <div class="form-grid">
          <div class="form-group">
            <label>Number Format</label>
            <select data-book-num-fmt>
              <option value="numeric" ${book.pageNumbering.format === 'numeric' ? 'selected' : ''}>1, 2, 3</option>
              <option value="padded" ${book.pageNumbering.format === 'padded' ? 'selected' : ''}>01, 02, 03</option>
              <option value="dashed" ${book.pageNumbering.format === 'dashed' ? 'selected' : ''}>— 1 —</option>
              <option value="roman" ${book.pageNumbering.format === 'roman' ? 'selected' : ''}>i, ii, iii</option>
            </select>
          </div>
          <div class="form-group">
            <label>Number Position</label>
            <select data-book-num-pos>
              <option value="bottom-center" ${book.pageNumbering.position === 'bottom-center' ? 'selected' : ''}>Bottom Center</option>
              <option value="bottom-outer" ${book.pageNumbering.position === 'bottom-outer' ? 'selected' : ''}>Bottom Outer</option>
              <option value="top-outer" ${book.pageNumbering.position === 'top-outer' ? 'selected' : ''}>Top Outer</option>
            </select>
          </div>
        </div>
      </div>

      <div class="section-card">
        <div class="section-title">Book Print Margins (mm)</div>
        <div class="form-grid-4">
          <div class="form-group">
            <label>Top</label>
            <input type="number" min="4" max="50" data-margin="top" value="${book.margins.top}" />
          </div>
          <div class="form-group">
            <label>Bottom</label>
            <input type="number" min="4" max="50" data-margin="bottom" value="${book.margins.bottom}" />
          </div>
          <div class="form-group">
            <label>Inner</label>
            <input type="number" min="4" max="50" data-margin="inner" value="${book.margins.inner}" />
          </div>
          <div class="form-group">
            <label>Outer</label>
            <input type="number" min="4" max="50" data-margin="outer" value="${book.margins.outer}" />
          </div>
        </div>
        <label class="checkbox-row">
          <input type="checkbox" data-margin-mirror ${book.margins.mirror ? 'checked' : ''} />
          Mirror Inner/Outer Margins (Bookbinding)
        </label>
        <label class="checkbox-row">
          <input type="checkbox" data-print-opt="showMarginGuides" ${book.printOptions.showMarginGuides ? 'checked' : ''} />
          Show Safe Margin Guides (Screen only)
        </label>
        <label class="checkbox-row">
          <input type="checkbox" data-print-opt="showCenterGuides" ${book.printOptions.showCenterGuides !== false ? 'checked' : ''} />
          Show Center Reference Lines (V &amp; H)
        </label>
        <label class="checkbox-row">
          <input type="checkbox" data-print-opt="cropMarks" ${book.printOptions.cropMarks ? 'checked' : ''} />
          Show Print Crop Marks on PDF
        </label>
      </div>
    `;
  }
}

// Inspector Event Delegation
inspectorBodyEl.addEventListener('input', (e) => {
  const el = e.target;
  suppressInspectorRender = true;
  try {
    if (el.dataset.pageBind) {
      store.updateActivePage({ [el.dataset.pageBind]: el.value });
    } else if (el.dataset.pageNum) {
      store.updateActivePage({ [el.dataset.pageNum]: Number(el.value) });
    } else if (el.dataset.layerBind && store.state.selectedLayerId) {
      store.updateLayer(store.state.selectedLayerId, { [el.dataset.layerBind]: el.value });
    } else if (el.dataset.layerNum && store.state.selectedLayerId) {
      store.updateLayer(store.state.selectedLayerId, { [el.dataset.layerNum]: Number(el.value) });
    } else if (el.dataset.margin) {
      store.state.book.margins[el.dataset.margin] = Number(el.value);
      store.notify();
    }

    // Update range label & paired inputs in-place without rebuilding inspector DOM
    if (el.dataset.pageNum) {
      const group = el.closest('.form-group');
      if (group) {
        group.querySelectorAll(`[data-page-num="${el.dataset.pageNum}"]`).forEach(sibling => {
          if (sibling !== el) sibling.value = el.value;
        });
      }
    }
    if (el.type === 'range' || el.dataset.pageNum === 'poemWidthPct') {
      const label = el.closest('.form-group')?.querySelector('label');
      if (label) {
        const val = el.dataset.layerNum === 'opacity'
          ? `${Math.round(Number(el.value) * 100)}%`
          : el.value;
        label.textContent = label.textContent.replace(/\([^)]*\)/, `(${val}${label.textContent.includes('pt)') ? 'pt' : label.textContent.includes('%)') ? '%' : label.textContent.includes('px)') ? 'px' : label.textContent.includes('°)') ? '°' : ''})`);
      }
    }
  } finally {
    suppressInspectorRender = false;
  }
});

function saveBodySelection() {
  const ta = document.getElementById('page-body-textarea');
  if (!ta) return;
  if (ta.selectionStart !== ta.selectionEnd) {
    lastBodySelection = { start: ta.selectionStart, end: ta.selectionEnd };
  }
}

inspectorBodyEl.addEventListener('mouseup', saveBodySelection);
inspectorBodyEl.addEventListener('keyup', saveBodySelection);
inspectorBodyEl.addEventListener('select', saveBodySelection);
inspectorBodyEl.addEventListener('mousedown', (e) => {
  if (e.target.closest('.rt-btn') || e.target.closest('.font-picker')) {
    saveBodySelection();
    if (e.target.closest('.rt-btn')) e.preventDefault();
  }
});

function applySelectionStyle(styleProp, styleVal, wrapTag = 'span') {
  const ta = document.getElementById('page-body-textarea');
  if (!ta) return;
  let start = ta.selectionStart;
  let end = ta.selectionEnd;
  if (start === end && lastBodySelection.start !== lastBodySelection.end) {
    start = lastBodySelection.start;
    end = lastBodySelection.end;
  }
  if (start === end) {
    alert('Please highlight/select the words in the Shayari / Nazm box first.');
    return;
  }
  const text = ta.value;
  const selected = text.slice(start, end);
  let replacement = selected;
  if (wrapTag === 'clear') {
    replacement = selected.replace(/<\/?(span|b|i|u|strong|em)(\s+style="[^"]*")?\s*>/gi, '');
  } else if (wrapTag === 'b' || wrapTag === 'i' || wrapTag === 'u') {
    replacement = `<${wrapTag}>${selected}</${wrapTag}>`;
  } else {
    replacement = `<span style="${styleProp}:${styleVal};">${selected}</span>`;
  }
  const updated = text.slice(0, start) + replacement + text.slice(end);
  ta.value = updated;
  lastBodySelection = { start, end: start + replacement.length };
  store.updateActivePage({ body: updated });
}

inspectorBodyEl.addEventListener('change', (e) => {
  const el = e.target;
  if (el.id === 'rt-font' && el.value) {
    const f = FONTS.find(item => item.id === el.value);
    if (f) applySelectionStyle('font-family', f.css.replace(/"/g, "'"));
    el.value = '';
    return;
  }
  if (el.id === 'rt-size' && el.value) {
    applySelectionStyle('font-size', `${el.value}pt`);
    el.value = '';
    return;
  }
  if (el.id === 'rt-color') {
    applySelectionStyle('color', el.value);
    return;
  }
  if (el.dataset.pageNumSelect) {
    store.updateActivePage({ [el.dataset.pageNumSelect]: Number(el.value) });
  } else if (el.dataset.pageNum) {
    store.updateActivePage({ [el.dataset.pageNum]: Number(el.value) });
  } else if (el.dataset.tocInclude) {
    const page = store.getActivePage();
    if (!page) return;
    const curr = Array.isArray(page.tocIncludeTypes) ? [...page.tocIncludeTypes] : ['shayari', 'nazm', 'ghazal', 'dedication', 'quote'];
    const tid = el.dataset.tocInclude;
    const next = el.checked ? [...new Set([...curr, tid])] : curr.filter(x => x !== tid);
    store.updateActivePage({ tocIncludeTypes: next });
  } else if (el.dataset.layerCheck && store.state.selectedLayerId) {
    const patch = { [el.dataset.layerCheck]: el.checked };
    if (el.dataset.layerCheck === 'equalWidthShers' && el.checked) {
      patch.widthPct = 'auto';
    }
    store.updateLayer(store.state.selectedLayerId, patch);
  } else if (el.dataset.pageCheck) {
    store.updateActivePage({ [el.dataset.pageCheck]: el.checked });
  } else if (el.dataset.marginMirror !== undefined) {
    store.state.book.margins.mirror = el.checked;
    store.notify();
  } else if (el.dataset.printOpt) {
    store.state.book.printOptions[el.dataset.printOpt] = el.checked;
    store.notify();
  } else if (el.dataset.bookNumFmt !== undefined) {
    store.state.book.pageNumbering.format = el.value;
    store.notify();
  } else if (el.dataset.bookNumPos !== undefined) {
    store.state.book.pageNumbering.position = el.value;
    store.notify();
  } else if (el.id === 'input-upload-png' && el.files?.[0]) {
    const file = el.files[0];
    const reader = new FileReader();
    reader.onload = () => {
      const asset = store.addAsset(file.name, reader.result);
      store.addLayerToActivePage({
        kind: 'png',
        src: asset.dataUrl,
        name: asset.name,
        x: 50,
        y: 25,
        widthPct: 28,
        opacity: 1,
        rotation: 0
      });
    };
    reader.readAsDataURL(file);
  }
});

inspectorBodyEl.addEventListener('click', (e) => {
  const fpToggle = e.target.closest('[data-fp-toggle]');
  if (fpToggle) {
    e.stopPropagation();
    const id = fpToggle.dataset.fpToggle;
    const menu = document.getElementById(`fp-menu-${id}`);
    document.querySelectorAll('.font-picker-menu').forEach(m => {
      if (m !== menu) m.classList.add('hidden');
    });
    menu?.classList.toggle('hidden');
    return;
  }
  const fpPick = e.target.closest('[data-fp-pick]');
  if (fpPick) {
    e.stopPropagation();
    const pickerId = fpPick.dataset.fpPick;
    const fontId = fpPick.dataset.fontId;
    document.getElementById(`fp-menu-${pickerId}`)?.classList.add('hidden');
    if (pickerId === 'rt-font' && fontId) {
      const f = FONTS.find(item => item.id === fontId);
      if (f) applySelectionStyle('font-family', f.css.replace(/"/g, "'"));
    } else if (pickerId === 'titleFont' || pickerId === 'bodyFont') {
      store.updateActivePage({ [pickerId]: fontId });
    }
    return;
  }
  const rtBtn = e.target.closest('[data-rt]');
  if (rtBtn) {
    const mode = rtBtn.dataset.rt;
    if (mode === 'bold') applySelectionStyle('', '', 'b');
    if (mode === 'italic') applySelectionStyle('', '', 'i');
    if (mode === 'underline') applySelectionStyle('', '', 'u');
    if (mode === 'clear') applySelectionStyle('', '', 'clear');
    return;
  }
  const stepBtn = e.target.closest('[data-step-prop]');
  if (stepBtn) {
    const prop = stepBtn.dataset.stepProp;
    const step = Number(stepBtn.dataset.step);
    const min = stepBtn.dataset.min !== undefined && stepBtn.dataset.min !== '' ? Number(stepBtn.dataset.min) : -Infinity;
    const max = stepBtn.dataset.max !== undefined && stepBtn.dataset.max !== '' ? Number(stepBtn.dataset.max) : Infinity;
    const curr = Number(stepBtn.dataset.curr);
    const next = Math.max(min, Math.min(max, +(curr + step).toFixed(2)));
    store.updateActivePage({ [prop]: next });
    return;
  }
  const setPropBtn = e.target.closest('[data-set-prop]');
  if (setPropBtn) {
    store.updateActivePage({ [setPropBtn.dataset.setProp]: setPropBtn.dataset.val });
    return;
  }
  const setNumPropBtn = e.target.closest('[data-set-num-prop]');
  if (setNumPropBtn) {
    store.updateActivePage({ [setNumPropBtn.dataset.setNumProp]: Number(setNumPropBtn.dataset.val) });
    return;
  }
  if (e.target.closest('#btn-toggle-equal-shers')) {
    const page = store.getActivePage();
    const curr = !!page?.equalWidthShers;
    const patch = { equalWidthShers: !curr };
    if (!curr) patch.poemWidthPct = 'auto';
    store.updateActivePage(patch);
    return;
  }
  const vecFilterBtn = e.target.closest('[data-vec-filter]');
  if (vecFilterBtn) {
    vectorCategoryFilter = vecFilterBtn.dataset.vecFilter;
    renderInspector();
    return;
  }
  const vecPickBox = e.target.closest('[data-vec-pick]');
  if (vecPickBox) {
    const id = vecPickBox.dataset.vecPick;
    if (vecPickBox.checked) pickedVectorIds.add(id);
    else pickedVectorIds.delete(id);
    renderInspector();
    return;
  }
  if (e.target.id === 'btn-add-picked-vectors') {
    for (const vecId of pickedVectorIds) {
      addVectorLayerById(vecId);
    }
    pickedVectorIds.clear();
    return;
  }
  if (e.target.id === 'btn-clear-picked-vectors') {
    pickedVectorIds.clear();
    renderInspector();
    return;
  }
  const placeVecBtn = e.target.closest('[data-place-vector]');
  if (placeVecBtn) {
    addVectorLayerById(placeVecBtn.dataset.placeVector);
    return;
  }
  const layerMultiBox = e.target.closest('[data-layer-multi]');
  if (layerMultiBox) {
    const id = layerMultiBox.dataset.layerMulti;
    if (layerMultiBox.checked) multiSelectedLayerIds.add(id);
    else multiSelectedLayerIds.delete(id);
    renderInspector();
    return;
  }
  const toggleVisBtn = e.target.closest('[data-toggle-layer-vis]');
  if (toggleVisBtn) {
    const id = toggleVisBtn.dataset.toggleLayerVis;
    const layer = (store.getActivePage()?.layers || []).find(l => l.id === id);
    if (layer) store.updateLayer(id, { visible: layer.visible === false });
    return;
  }
  const dupLayerBtn = e.target.closest('[data-dup-layer]');
  if (dupLayerBtn) {
    duplicateLayerById(dupLayerBtn.dataset.dupLayer);
    return;
  }
  const delLayerBtn = e.target.closest('[data-del-layer]');
  if (delLayerBtn) {
    const id = delLayerBtn.dataset.delLayer;
    multiSelectedLayerIds.delete(id);
    store.deleteLayer(id);
    return;
  }
  const selectLayerRow = e.target.closest('[data-select-layer]');
  if (selectLayerRow) {
    store.selectLayer(selectLayerRow.dataset.selectLayer);
    return;
  }
  const titleDivBtn = e.target.closest('[data-set-title-divider]');
  if (titleDivBtn) {
    store.updateActivePage({ titleDivider: titleDivBtn.dataset.setTitleDivider });
    return;
  }
  const divBtn = e.target.closest('[data-set-divider]');
  if (divBtn) {
    store.updateActivePage({ divider: divBtn.dataset.setDivider });
    return;
  }
  const assetBtn = e.target.closest('[data-place-asset]');
  if (assetBtn) {
    const asset = store.state.assets.find(a => a.id === assetBtn.dataset.placeAsset);
    if (asset) {
      store.addLayerToActivePage({
        kind: 'png',
        src: asset.dataUrl,
        name: asset.name,
        x: 50,
        y: 50,
        widthPct: 28,
        opacity: 1,
        rotation: 0
      });
    }
    return;
  }
  if (e.target.id === 'btn-add-content-area') {
    const page = store.getActivePage();
    store.addLayerToActivePage({
      kind: 'content',
      text: 'New shayari or content block...\nSecond line here.',
      x: 50,
      y: 72,
      widthPct: 65,
      fontSizePt: page?.bodySizePt ?? store.state.book.typography.bodySizePt,
      textAlign: page?.textAlign || 'center',
      opacity: 1
    });
    activeTab = 'vectors';
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === 'vectors'));
    renderInspector();
    return;
  }
  if (e.target.id === 'btn-copy-content-area') {
    const page = store.getActivePage();
    if (!page) return;
    store.addLayerToActivePage({
      kind: 'content',
      text: page.body || 'Copied content...',
      x: 50,
      y: 75,
      widthPct: page.poemWidthPct ?? 72,
      fontSizePt: page.bodySizePt ?? store.state.book.typography.bodySizePt,
      fontId: page.bodyFont || '',
      lineHeight: page.lineHeight ?? store.state.book.typography.lineHeight,
      letterSpacing: page.letterSpacing ?? store.state.book.typography.letterSpacing,
      wordSpacing: page.wordSpacing ?? 0,
      stanzaGapPt: page.stanzaGapPt ?? 12,
      textAlign: page.textAlign || 'center',
      equalWidthShers: !!page.equalWidthShers,
      bodyIndentLeft: page.bodyIndentLeft || 0,
      bodyIndentRight: page.bodyIndentRight || 0,
      color: page.customText || '',
      dir: page.dir || 'ltr',
      opacity: 1
    });
    activeTab = 'vectors';
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === 'vectors'));
    renderInspector();
    return;
  }
  if (e.target.id === 'btn-add-text-layer') {
    store.addLayerToActivePage({
      kind: 'text',
      text: 'Custom Note / Date',
      x: 50,
      y: 82,
      fontSizePt: 10,
      italic: true,
      opacity: 0.85
    });
    activeTab = 'vectors';
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === 'vectors'));
    renderInspector();
    return;
  }
  if (e.target.id === 'btn-jump-vectors') {
    activeTab = 'vectors';
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === 'vectors'));
    renderInspector();
    return;
  }
  if (e.target.id === 'btn-add-floating-vec') {
    const sel = document.getElementById('select-floating-vec');
    const vecId = sel ? sel.value : 'mughal-flourish';
    store.addLayerToActivePage({
      kind: 'vector',
      vectorId: vecId,
      x: 50,
      y: 18,
      widthPct: 48,
      opacity: 0.9
    });
    return;
  }
  if (e.target.id === 'btn-reset-positions') {
    store.updateActivePage({ titleOffsetX: 0, titleOffsetY: 0, bodyOffsetX: 0, bodyOffsetY: 0 });
    return;
  }
  if (e.target.id === 'btn-reset-spacing') {
    store.updateActivePage({ letterSpacing: 0, wordSpacing: 0 });
    return;
  }
  if (e.target.id === 'btn-split-manual-toc') {
    const curr = store.getActivePage();
    if (!curr) return;
    const numPages = Math.max(1, Math.min(15, Number(document.getElementById('toc-manual-page-count')?.value) || 2));
    const lines = (curr.body || '').split('\n').filter(l => l.trim());
    if (lines.length === 0 || numPages <= 1) return;
    const perPage = Math.ceil(lines.length / numPages);
    store.updateActivePage({ body: lines.slice(0, perPage).join('\n') });
    for (let i = 1; i < numPages; i++) {
      const chunk = lines.slice(i * perPage, (i + 1) * perPage);
      if (chunk.length === 0) break;
      const copy = JSON.parse(JSON.stringify(curr));
      delete copy.id;
      copy.title = '';
      copy.subtitle = '';
      copy.topDivider = 'none';
      copy.titleDivider = 'none';
      copy.tocCustomMode = true;
      copy.body = chunk.join('\n');
      copy.layers = [];
      store.addPage(copy);
    }
    return;
  }
  if (e.target.id === 'btn-add-next-toc') {
    const curr = store.getActivePage();
    if (!curr) return;
    const start = Number(curr.tocStartEntry) || 1;
    let maxPer = Number(curr.tocMaxEntries) || 0;
    if (maxPer <= 0) {
      maxPer = 16;
      store.updateActivePage({ tocMaxEntries: maxPer });
    }
    const copy = JSON.parse(JSON.stringify(curr));
    delete copy.id;
    copy.title = '';
    copy.subtitle = '';
    copy.topDivider = 'none';
    copy.titleDivider = 'none';
    copy.tocStartEntry = start + maxPer;
    copy.tocMaxEntries = maxPer;
    copy.layers = [];
    store.addPage(copy);
    return;
  }
  if (e.target.id === 'btn-bulk-show' || e.target.id === 'btn-bulk-hide') {
    const visible = e.target.id === 'btn-bulk-show';
    for (const id of multiSelectedLayerIds) {
      store.updateLayer(id, { visible });
    }
    return;
  }
  if (e.target.id === 'btn-bulk-apply') {
    const widthPct = Math.max(5, Math.min(150, Number(document.getElementById('inp-bulk-size')?.value) || 35));
    const opacity = Math.max(0.05, Math.min(1, Number(document.getElementById('inp-bulk-opacity')?.value) || 0.9));
    for (const id of multiSelectedLayerIds) {
      store.updateLayer(id, { widthPct, opacity });
    }
    return;
  }
  if (e.target.id === 'btn-bulk-delete') {
    for (const id of [...multiSelectedLayerIds]) {
      store.deleteLayer(id);
    }
    multiSelectedLayerIds.clear();
    return;
  }
  const presetBtn = e.target.closest('[data-layer-preset]');
  if (presetBtn && store.state.selectedLayerId) {
    const mode = presetBtn.dataset.layerPreset;
    if (mode === 'top') store.updateLayer(store.state.selectedLayerId, { x: 50, y: 12 });
    else if (mode === 'below-title') store.updateLayer(store.state.selectedLayerId, { x: 50, y: 28 });
    else if (mode === 'center') store.updateLayer(store.state.selectedLayerId, { x: 50, y: 50 });
    else if (mode === 'bottom') store.updateLayer(store.state.selectedLayerId, { x: 50, y: 86 });
    else if (mode === 'watermark') store.updateLayer(store.state.selectedLayerId, { x: 50, y: 50, widthPct: 65, opacity: 0.12 });
    return;
  }
  if (e.target.id === 'btn-reset-layer-color' && store.state.selectedLayerId) {
    store.updateLayer(store.state.selectedLayerId, { color: '' });
    return;
  }
  if (e.target.id === 'btn-dup-selected-layer' && store.state.selectedLayerId) {
    duplicateLayerById(store.state.selectedLayerId);
    return;
  }
  if (e.target.id === 'btn-center-layer' && store.state.selectedLayerId) {
    store.updateLayer(store.state.selectedLayerId, { x: 50, y: 50 });
    return;
  }
  if (e.target.id === 'btn-delete-layer' && store.state.selectedLayerId) {
    multiSelectedLayerIds.delete(store.state.selectedLayerId);
    store.deleteLayer(store.state.selectedLayerId);
    return;
  }
  if (e.target.id === 'btn-apply-typo-all') {
    store.applyTypographyAndLayoutToAll();
    return;
  }
  if (e.target.id === 'btn-reset-page-colors') {
    store.updateActivePage({ customBg: '', customText: '', customAccent: '', paperTexture: '' });
  }
});

// =========================================================
// TOPBAR CONTROLS: VIEW MODE, ZOOM, SAVE/LOAD, QUICK ADD
// =========================================================
document.querySelectorAll('.seg-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    store.state.viewMode = btn.dataset.view;
    store.notify();
  });
});

document.getElementById('btn-zoom-in').addEventListener('click', () => {
  store.state.zoom = Math.min(1.5, +(store.state.zoom + 0.1).toFixed(2));
  store.notify();
});

document.getElementById('btn-zoom-out').addEventListener('click', () => {
  store.state.zoom = Math.max(0.4, +(store.state.zoom - 0.1).toFixed(2));
  store.notify();
});

// Save / Load Project JSON
document.getElementById('btn-save-json').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(store.state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(store.state.book.title || 'sukhan-book').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById('input-load-json').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      store.importJSON(reader.result);
    } catch (err) {
      alert(err.message);
    }
  };
  reader.readAsText(file);
});

// =========================================================
// QUICK ADD SHAYARI MODAL
// =========================================================
const quickAddModal = document.getElementById('modal-quick-add');
document.getElementById('btn-quick-add').addEventListener('click', () => {
  quickAddModal.classList.remove('hidden');
  document.getElementById('qa-body').focus();
});

document.getElementById('btn-qa-submit').addEventListener('click', () => {
  const type = document.getElementById('qa-type').value;
  const dir = document.getElementById('qa-dir').value;
  const title = document.getElementById('qa-title').value.trim();
  const body = document.getElementById('qa-body').value.trim();
  const poet = document.getElementById('qa-poet').value.trim();
  const subtitle = document.getElementById('qa-subtitle').value.trim();
  const translation = document.getElementById('qa-translation').value.trim();
  const numPages = Math.max(1, Math.min(20, Number(document.getElementById('qa-pages')?.value) || 1));

  if (!body) {
    alert('Please enter your shayari or nazm text.');
    return;
  }

  if (numPages === 1) {
    store.addPage({
      type,
      dir,
      title: title || 'Untitled',
      body,
      poet,
      subtitle,
      translation,
      bodyFont: dir === 'rtl' ? 'nastaliq' : ''
    });
  } else {
    const stanzas = body.replace(/\r\n/g, '\n').split(/\n\s*\n/);
    const chunks = stanzas.length >= numPages ? stanzas : body.replace(/\r\n/g, '\n').split('\n');
    const sep = stanzas.length >= numPages ? '\n\n' : '\n';
    const perPage = Math.ceil(chunks.length / numPages);
    for (let i = 0; i < numPages; i++) {
      const part = chunks.slice(i * perPage, (i + 1) * perPage).join(sep).trim();
      if (!part) continue;
      store.addPage({
        type,
        dir,
        title: i === 0 ? (title || 'Untitled') : '',
        body: part,
        poet: i === numPages - 1 ? poet : '',
        subtitle: i === 0 ? subtitle : '',
        translation: i === numPages - 1 ? translation : '',
        bodyFont: dir === 'rtl' ? 'nastaliq' : ''
      });
    }
  }

  document.getElementById('qa-title').value = '';
  document.getElementById('qa-body').value = '';
  document.getElementById('qa-poet').value = '';
  document.getElementById('qa-subtitle').value = '';
  document.getElementById('qa-translation').value = '';
  if (document.getElementById('qa-pages')) document.getElementById('qa-pages').value = '1';
  quickAddModal.classList.add('hidden');
});

// =========================================================
// SETUP WIZARD MODAL (THEME + TRIM SIZE + BOOK INFO)
// =========================================================
const setupModal = document.getElementById('modal-setup');
const setupBody = document.getElementById('setup-modal-body');

function openSetupModal() {
  const book = store.state.book;
  setupBody.innerHTML = `
    <div class="form-grid">
      <div class="form-group">
        <label>Book Title</label>
        <input id="setup-title" type="text" value="${escAttr(book.title)}" />
      </div>
      <div class="form-group">
        <label>Poet / Author Name</label>
        <input id="setup-author" type="text" value="${escAttr(book.author)}" />
      </div>
    </div>

    <div class="form-group">
      <label>1. Choose Book Language / Script</label>
      <div class="size-cards-grid">
        ${LANGUAGES.map(l => `
          <div class="size-card ${(book.language || 'roman') === l.id ? 'active' : ''}" data-pick-lang="${l.id}">
            <div style="font-weight:600;font-size:12.5px;">${l.name}</div>
            <div style="font-size:11px;color:var(--ui-muted);">${l.desc}</div>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="form-group">
      <label>2. Choose Book Theme</label>
      <div class="theme-cards-grid">
        ${THEMES.map(t => `
          <div class="theme-card ${book.themeId === t.id ? 'active' : ''}" data-pick-theme="${t.id}">
            <div class="theme-swatch-bar" style="background:${t.bg};color:${t.text};border:1px solid ${t.border};">
              <span>Aa</span>
              <span style="color:${t.accent};">✦</span>
            </div>
            <div style="font-weight:600;font-size:12.5px;">${t.name}</div>
            <div style="font-size:11px;color:var(--ui-muted);">${t.desc}</div>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="form-group">
      <label>3. Choose Print Trim Size</label>
      <div class="size-cards-grid">
        ${TRIM_SIZES.map(s => `
          <div class="size-card ${book.trimSizeId === s.id ? 'active' : ''}" data-pick-size="${s.id}">
            <div style="font-weight:600;font-size:12.5px;">${s.name}</div>
            <div style="font-size:11px;color:var(--ui-muted);">${s.desc}</div>
          </div>
        `).join('')}
      </div>
    </div>

    <div id="custom-size-inputs" class="form-grid ${book.trimSizeId === 'custom' ? '' : 'hidden'}">
      <div class="form-group">
        <label>Custom Width (mm)</label>
        <input id="setup-cw" type="number" min="60" max="350" value="${book.customWidthMm}" />
      </div>
      <div class="form-group">
        <label>Custom Height (mm)</label>
        <input id="setup-ch" type="number" min="80" max="450" value="${book.customHeightMm}" />
      </div>
    </div>
  `;
  setupModal.classList.remove('hidden');
}

setupBody.addEventListener('click', (e) => {
  const lCard = e.target.closest('[data-pick-lang]');
  if (lCard) {
    store.applyLanguage(lCard.dataset.pickLang);
    openSetupModal();
    return;
  }
  const tCard = e.target.closest('[data-pick-theme]');
  if (tCard) {
    store.applyTheme(tCard.dataset.pickTheme, true);
    openSetupModal();
    return;
  }
  const sCard = e.target.closest('[data-pick-size]');
  if (sCard) {
    store.updateBook({ trimSizeId: sCard.dataset.pickSize });
    openSetupModal();
  }
});

document.getElementById('btn-book-setup').addEventListener('click', openSetupModal);

document.getElementById('btn-finish-setup').addEventListener('click', () => {
  const title = document.getElementById('setup-title').value.trim();
  const author = document.getElementById('setup-author').value.trim();
  const cw = Number(document.getElementById('setup-cw')?.value) || 148;
  const ch = Number(document.getElementById('setup-ch')?.value) || 210;

  store.state.setupCompleted = true;
  store.updateBook({
    title: title || 'Rang-e-Sukhan',
    author: author || '',
    customWidthMm: cw,
    customHeightMm: ch
  });
  setupModal.classList.add('hidden');
});

// =========================================================
// PRINT-READY PDF EXPORT
// =========================================================
const printModal = document.getElementById('modal-print');
const printModalBody = document.getElementById('print-modal-body');

document.getElementById('btn-export-doc').addEventListener('click', () => {
  syncAllEditablesOnActivePage();
  downloadWordDoc(store.state, store.getTrimSize());
});

document.getElementById('btn-export-pdf').addEventListener('click', () => {
  const trim = store.getTrimSize();
  const state = store.state;
  printModalBody.innerHTML = `
    <p style="margin:0;line-height:1.6;">
      Your book <strong>${escAttr(state.book.title)}</strong> (${state.pages.length} pages) is formatted at exact physical trim size:
      <strong>${trim.widthMm} mm × ${trim.heightMm} mm</strong>.
    </p>
    <div class="section-card">
      <div class="section-title">Print Dialog Checklist</div>
      <ul style="margin:0;padding-left:18px;line-height:1.7;color:var(--ui-muted);">
        <li>Destination: <strong>Save as PDF</strong></li>
        <li>Margins: <strong>None</strong> (your book's inner/outer margins are already built in)</li>
        <li>Options: Enable <strong>Background graphics</strong> so paper colors &amp; textures print</li>
        <li>Scale: <strong>100% / Default</strong></li>
      </ul>
    </div>
  `;
  printModal.classList.remove('hidden');
});

document.getElementById('btn-confirm-print').addEventListener('click', () => {
  const trim = store.getTrimSize();
  const state = store.state;

  dynamicPrintStyleEl.textContent = `
    @page {
      size: ${trim.widthMm}mm ${trim.heightMm}mm;
      margin: 0;
    }
  `;

  printContainerEl.innerHTML = state.pages.map((p, i) => `
    <div class="print-page-slot" style="width:${trim.widthMm}mm;height:${trim.heightMm}mm;">
      ${renderPageHTML(p, i, state, { trimSize: trim, interactive: false, isPrint: true })}
    </div>
  `).join('');
  applyAutoPoemWidth(printContainerEl);

  printModal.classList.add('hidden');
  setTimeout(() => {
    window.print();
  }, 120);
});

// Close modal buttons
document.querySelectorAll('.modal-close').forEach(btn => {
  btn.addEventListener('click', () => {
    document.getElementById(btn.dataset.close)?.classList.add('hidden');
  });
});

window.addEventListener('beforeunload', () => {
  syncAllEditablesOnActivePage();
  store.save();
});

// Subscribe & Initial Render
store.subscribe(renderAll);
renderAll();

if (!store.state.setupCompleted) {
  openSetupModal();
}
