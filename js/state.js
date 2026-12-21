import { THEMES, TRIM_SIZES, LANGUAGES, SAMPLE_PAGES } from './data/presets.js?v=58';

const STORAGE_KEY = 'sukhan_bookmaker_v1';

function uid(prefix = 'id') {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createPage(overrides = {}, bookDefaults = {}) {
  const theme = THEMES.find(t => t.id === (bookDefaults.themeId || 'diwan-classic')) || THEMES[0];
  return {
    id: uid('pg'),
    type: 'shayari',
    title: 'Untitled Shayari',
    subtitle: '',
    poet: '',
    body: '',
    translation: '',
    dir: 'ltr',
    titleAlign: 'center',
    textAlign: 'center',
    verticalAlign: 'center',
    topDivider: 'none',
    titleDivider: 'none',
    divider: 'none',
    border: theme.defaultBorder || 'none',
    watermark: 'none',
    watermarkOpacity: 0.08,
    equalWidthShers: false,
    poemWidthPct: 72,
    poemAlign: 'center',
    bodyIndentLeft: 0,
    bodyIndentRight: 0,
    titleOffsetX: 0,
    titleOffsetY: 0,
    bodyOffsetX: 0,
    bodyOffsetY: 0,
    titleFont: '',
    bodyFont: '',
    titleSizePt: null,
    bodySizePt: null,
    lineHeight: null,
    letterSpacing: null,
    wordSpacing: 0,
    stanzaGapPt: 12,
    customBg: '',
    customText: '',
    customAccent: '',
    paperTexture: '',
    showPageNumber: true,
    showHeader: true,
    headerText: '',
    marginTop: null,
    marginBottom: null,
    marginInner: null,
    marginOuter: null,
    tocLeader: 'dotted', // dotted | dashed | solid | none
    tocRowGapPt: 7,
    tocFontSizePt: 10.5,
    tocShowPoet: true,
    tocShowNumbers: true,
    tocIncludeTypes: ['shayari', 'nazm', 'ghazal', 'dedication', 'quote'],
    tocCustomMode: false,
    tocStartEntry: 1,
    tocMaxEntries: 0,
    layers: [],
    ...overrides
  };
}

export function createInitialState() {
  const defaultTheme = THEMES[0];
  return {
    setupCompleted: false,
    book: {
      title: 'Rang-e-Sukhan',
      subtitle: 'A Collection of Shayari & Nazms',
      author: 'Sukhan Studio',
      language: 'roman',
      themeId: defaultTheme.id,
      trimSizeId: 'a5',
      customWidthMm: 148,
      customHeightMm: 210,
      margins: {
        top: 18,
        bottom: 20,
        inner: 20,
        outer: 15,
        mirror: true
      },
      typography: {
        titleFont: defaultTheme.titleFont,
        bodyFont: defaultTheme.bodyFont,
        titleSizePt: 20,
        bodySizePt: 12,
        lineHeight: 1.75,
        letterSpacing: 0
      },
      pageNumbering: {
        enabled: true,
        format: 'numeric', // numeric | padded | roman | dashed
        position: 'bottom-center' // bottom-center | bottom-outer | top-outer
      },
      printOptions: {
        cropMarks: false,
        showMarginGuides: true,
        showCenterGuides: true
      }
    },
    assets: [], // { id, name, dataUrl }
    pages: SAMPLE_PAGES.map(p => createPage(p, { themeId: defaultTheme.id })),
    activePageIndex: 0,
    selectedLayerId: null,
    viewMode: 'single', // single | spread | grid
    zoom: 0.85
  };
}

class Store {
  constructor() {
    this.state = this.load();
    this.listeners = new Set();
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createInitialState();
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.book || !Array.isArray(parsed.pages)) {
        return createInitialState();
      }
      return parsed;
    } catch {
      return createInitialState();
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch (e) {
      console.warn('Could not persist to localStorage:', e);
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify() {
    this.save();
    for (const fn of this.listeners) fn(this.state);
  }

  getActivePage() {
    return this.state.pages[this.state.activePageIndex] || this.state.pages[0];
  }

  getTheme() {
    return THEMES.find(t => t.id === this.state.book.themeId) || THEMES[0];
  }

  getTrimSize() {
    const id = this.state.book.trimSizeId;
    if (id === 'custom') {
      return {
        id: 'custom',
        name: 'Custom',
        widthMm: Math.max(60, Number(this.state.book.customWidthMm) || 148),
        heightMm: Math.max(80, Number(this.state.book.customHeightMm) || 210)
      };
    }
    return TRIM_SIZES.find(s => s.id === id) || TRIM_SIZES[0];
  }

  applyLanguage(langId) {
    const lang = LANGUAGES.find(l => l.id === langId);
    if (!lang) return;
    this.state.book.language = lang.id;
    this.state.book.typography.bodyFont = lang.fontId;
    this.state.pages.forEach(p => {
      if (['shayari', 'nazm', 'ghazal', 'quote', 'dedication'].includes(p.type)) {
        p.dir = lang.dir;
        p.bodyFont = '';
      }
    });
    this.notify();
  }

  applyTheme(themeId, applyToExistingPages = true) {
    const theme = THEMES.find(t => t.id === themeId);
    if (!theme) return;
    this.state.book.themeId = theme.id;
    this.state.book.typography.titleFont = theme.titleFont;
    this.state.book.typography.bodyFont = theme.bodyFont;
    if (applyToExistingPages) {
      this.state.pages.forEach(p => {
        p.customBg = '';
        p.customText = '';
        p.customAccent = '';
        p.paperTexture = '';
        p.titleFont = '';
        p.bodyFont = '';
        if (p.border !== 'none') p.border = theme.defaultBorder;
      });
    }
    this.notify();
  }

  updateBook(patch) {
    Object.assign(this.state.book, patch);
    this.notify();
  }

  updateActivePage(patch) {
    const page = this.getActivePage();
    if (!page) return;
    Object.assign(page, patch);
    this.notify();
  }

  addPage(pageData = {}, insertAfterActive = true) {
    const page = createPage(pageData, this.state.book);
    if (insertAfterActive && this.state.pages.length > 0) {
      const idx = this.state.activePageIndex + 1;
      this.state.pages.splice(idx, 0, page);
      this.state.activePageIndex = idx;
    } else {
      this.state.pages.push(page);
      this.state.activePageIndex = this.state.pages.length - 1;
    }
    this.state.selectedLayerId = null;
    this.notify();
    return page;
  }

  duplicateActivePage() {
    const curr = this.getActivePage();
    if (!curr) return;
    const copy = JSON.parse(JSON.stringify(curr));
    copy.id = uid('pg');
    copy.title = curr.title ? `${curr.title} (Copy)` : 'Copy';
    copy.layers = (copy.layers || []).map(l => ({ ...l, id: uid('lyr') }));
    const idx = this.state.activePageIndex + 1;
    this.state.pages.splice(idx, 0, copy);
    this.state.activePageIndex = idx;
    this.state.selectedLayerId = null;
    this.notify();
  }

  deletePage(index) {
    if (this.state.pages.length <= 1) return;
    this.state.pages.splice(index, 1);
    if (this.state.activePageIndex >= this.state.pages.length) {
      this.state.activePageIndex = this.state.pages.length - 1;
    }
    this.state.selectedLayerId = null;
    this.notify();
  }

  movePage(fromIndex, toIndex) {
    if (toIndex < 0 || toIndex >= this.state.pages.length) return;
    const [moved] = this.state.pages.splice(fromIndex, 1);
    this.state.pages.splice(toIndex, 0, moved);
    this.state.activePageIndex = toIndex;
    this.notify();
  }

  setActivePage(index) {
    if (index >= 0 && index < this.state.pages.length) {
      this.state.activePageIndex = index;
      this.state.selectedLayerId = null;
      this.notify();
    }
  }

  addAsset(name, dataUrl) {
    const asset = { id: uid('ast'), name, dataUrl };
    this.state.assets.unshift(asset);
    this.notify();
    return asset;
  }

  addLayerToActivePage(layerData) {
    const page = this.getActivePage();
    if (!page) return;
    if (!page.layers) page.layers = [];
    const layer = {
      id: uid('lyr'),
      x: 50,
      y: 50,
      widthPct: 30,
      opacity: 1,
      rotation: 0,
      ...layerData
    };
    page.layers.push(layer);
    this.state.selectedLayerId = layer.id;
    this.notify();
    return layer;
  }

  updateLayer(layerId, patch) {
    const page = this.getActivePage();
    if (!page || !page.layers) return;
    const layer = page.layers.find(l => l.id === layerId);
    if (!layer) return;
    Object.assign(layer, patch);
    this.notify();
  }

  deleteLayer(layerId) {
    const page = this.getActivePage();
    if (!page || !page.layers) return;
    page.layers = page.layers.filter(l => l.id !== layerId);
    if (this.state.selectedLayerId === layerId) {
      this.state.selectedLayerId = null;
    }
    this.notify();
  }

  moveLayerToPage(fromPageIdx, layerId, toPageIdx, coords = {}) {
    const fromPage = this.state.pages[fromPageIdx];
    const toPage = this.state.pages[toPageIdx];
    if (!fromPage || !toPage || fromPageIdx === toPageIdx || !fromPage.layers) return null;
    const idx = fromPage.layers.findIndex(l => l.id === layerId);
    if (idx === -1) return null;
    const [layer] = fromPage.layers.splice(idx, 1);
    layer.x = Math.max(0, Math.min(100, Number(coords.x ?? 50)));
    layer.y = Math.max(0, Math.min(100, Number(coords.y ?? 50)));
    if (!toPage.layers) toPage.layers = [];
    toPage.layers.push(layer);
    this.state.activePageIndex = toPageIdx;
    this.state.selectedLayerId = layer.id;
    this.notify();
    return layer;
  }

  moveBlockToPage(fromPageIdx, blockType, toPageIdx, coords = {}) {
    const fromPage = this.state.pages[fromPageIdx];
    const toPage = this.state.pages[toPageIdx];
    if (!fromPage || !toPage || fromPageIdx === toPageIdx) return false;
    const x = Math.max(0, Math.min(100, Number(coords.x ?? 50)));
    const y = Math.max(0, Math.min(100, Number(coords.y ?? 50)));

    if (blockType === 'title') {
      if (!fromPage.title && !fromPage.subtitle) return false;
      if (!toPage.title && !toPage.subtitle) {
        toPage.title = fromPage.title;
        toPage.subtitle = fromPage.subtitle;
        toPage.titleOffsetX = 0;
        toPage.titleOffsetY = 0;
      } else {
        if (!toPage.layers) toPage.layers = [];
        const combined = [fromPage.subtitle, fromPage.title].filter(Boolean).join('\n');
        const layer = {
          id: uid('lyr'),
          kind: 'text',
          text: combined,
          x,
          y,
          fontSizePt: fromPage.titleSizePt ?? this.state.book.typography.titleSizePt,
          opacity: 1,
          rotation: 0,
          visible: true
        };
        toPage.layers.push(layer);
        this.state.selectedLayerId = layer.id;
      }
      fromPage.title = '';
      fromPage.subtitle = '';
      fromPage.titleOffsetX = 0;
      fromPage.titleOffsetY = 0;
    } else if (blockType === 'body') {
      if (!fromPage.body && !fromPage.poet && !fromPage.translation) return false;
      if (!toPage.body && !toPage.poet && !toPage.translation) {
        toPage.body = fromPage.body;
        toPage.poet = fromPage.poet;
        toPage.translation = fromPage.translation;
        toPage.bodyOffsetX = 0;
        toPage.bodyOffsetY = 0;
      } else {
        if (!toPage.layers) toPage.layers = [];
        const combined = [fromPage.body, fromPage.poet].filter(Boolean).join('\n\n');
        const layer = {
          id: uid('lyr'),
          kind: 'content',
          text: combined,
          x,
          y,
          widthPct: fromPage.poemWidthPct || 65,
          fontSizePt: fromPage.bodySizePt ?? this.state.book.typography.bodySizePt,
          lineHeight: fromPage.lineHeight ?? this.state.book.typography.lineHeight,
          textAlign: fromPage.textAlign || 'center',
          equalWidthShers: !!fromPage.equalWidthShers,
          opacity: 1,
          rotation: 0,
          visible: true
        };
        toPage.layers.push(layer);
        this.state.selectedLayerId = layer.id;
      }
      fromPage.body = '';
      fromPage.poet = '';
      fromPage.translation = '';
      fromPage.bodyOffsetX = 0;
      fromPage.bodyOffsetY = 0;
    } else {
      return false;
    }

    this.state.activePageIndex = toPageIdx;
    this.notify();
    return true;
  }

  applyTypographyAndLayoutToAll() {
    const curr = this.getActivePage();
    if (!curr) return;
    this.state.pages.forEach(p => {
      p.titleAlign = curr.titleAlign;
      p.textAlign = curr.textAlign;
      p.verticalAlign = curr.verticalAlign;
      p.titleFont = curr.titleFont;
      p.bodyFont = curr.bodyFont;
      p.titleSizePt = curr.titleSizePt;
      p.bodySizePt = curr.bodySizePt;
      p.lineHeight = curr.lineHeight;
      p.letterSpacing = curr.letterSpacing;
      p.wordSpacing = curr.wordSpacing;
      p.stanzaGapPt = curr.stanzaGapPt;
      p.divider = curr.divider;
      p.titleDivider = curr.titleDivider;
      p.topDivider = curr.topDivider;
      p.border = curr.border;
      p.equalWidthShers = curr.equalWidthShers;
      p.poemWidthPct = curr.poemWidthPct;
      p.poemAlign = curr.poemAlign;
      p.bodyIndentLeft = curr.bodyIndentLeft;
      p.bodyIndentRight = curr.bodyIndentRight;
    });
    this.notify();
  }

  resetBook() {
    this.state = createInitialState();
    this.notify();
  }

  importJSON(jsonStr) {
    const parsed = JSON.parse(jsonStr);
    if (!parsed || !parsed.book || !Array.isArray(parsed.pages)) {
      throw new Error('Invalid Sukhan book project file.');
    }
    this.state = parsed;
    this.state.activePageIndex = Math.min(this.state.activePageIndex || 0, this.state.pages.length - 1);
    this.notify();
  }
}

export const store = new Store();
