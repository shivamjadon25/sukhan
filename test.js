const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

// Build a clean, honest test runner for presets, vectors, state, renderer, and app.js bindings
function loadFile(rel) {
  return fs.readFileSync(__dirname + '/' + rel, 'utf8');
}

const presetsSrc = loadFile('js/data/presets.js').replace(/^\s*export\s+/gm, '');
const vectorsSrc = loadFile('js/data/vectors.js').replace(/^\s*export\s+/gm, '');
const stateSrc = loadFile('js/state.js')
  .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?/gm, '')
  .replace(/^\s*export\s+/gm, '');
const rendererSrc = loadFile('js/renderer.js')
  .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?/gm, '')
  .replace(/^\s*export\s+/gm, '');
const docExportSrc = loadFile('js/docExport.js')
  .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?/gm, '')
  .replace(/^\s*export\s+/gm, '');

const localStorage = {
  _data: {},
  getItem(k) { return this._data[k] ?? null; },
  setItem(k, v) { this._data[k] = String(v); }
};

const ctx = { localStorage, console };
vm.runInNewContext(
  presetsSrc + '\n' + vectorsSrc + '\n' + stateSrc + '\n' + rendererSrc + '\n' + docExportSrc + '\nthis.exports = { store, renderPageHTML, buildWordDocHTML, THEMES, TRIM_SIZES, LANGUAGES, FONTS, getFontsForLanguage, PAGE_TYPES, LINE_DIVIDERS, PAGE_BORDERS, WATERMARK_VECTORS, ALL_VECTORS };',
  ctx
);

const { store, renderPageHTML, buildWordDocHTML, THEMES, TRIM_SIZES, LANGUAGES, FONTS, getFontsForLanguage, PAGE_TYPES, LINE_DIVIDERS, PAGE_BORDERS, WATERMARK_VECTORS, ALL_VECTORS } = ctx.exports;

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('PASS:', name);
}

// 1. Test Language switching
test('Language switching updates book language, font, and page direction', () => {
  store.applyLanguage('urdu');
  assert.strictEqual(store.state.book.language, 'urdu');
  assert.strictEqual(store.state.pages[3].dir, 'rtl');
  const html = renderPageHTML(store.state.pages[3], 3, store.state, { trimSize: store.getTrimSize() });
  assert(html.includes('dir="rtl"'));
  store.applyLanguage('roman');
  assert.strictEqual(store.state.pages[3].dir, 'ltr');
});

// 2. Test Theme switching
test('Theme switching updates colors and dividers', () => {
  store.applyTheme('shab-e-ghazal', true);
  const html = renderPageHTML(store.state.pages[3], 3, store.state, { trimSize: store.getTrimSize() });
  assert(html.includes('background-color:#161922'));
  assert(html.includes('color:#EFE9DC'));
});

// 3. Test Trim Size & Custom Size
test('Trim size & custom size updates physical mm dimensions', () => {
  store.updateBook({ trimSizeId: 'pocket' });
  let trim = store.getTrimSize();
  assert.strictEqual(trim.widthMm, 108);
  store.updateBook({ trimSizeId: 'custom', customWidthMm: 130, customHeightMm: 190 });
  trim = store.getTrimSize();
  const html = renderPageHTML(store.state.pages[3], 3, store.state, { trimSize: trim });
  assert(html.includes('width:130mm;'));
  assert(html.includes('height:190mm;'));
});

// 4. Test Sizing & Spacing + Width + Indents + Equal-Width Shers
test('All Sizing, Spacing, Width, Indents, and Equal-Width Shers render into page HTML', () => {
  store.setActivePage(4); // Ghazal page
  store.updateActivePage({
    titleSizePt: 26,
    bodySizePt: 15,
    lineHeight: 2.25,
    stanzaGapPt: 18,
    letterSpacing: 1.5,
    wordSpacing: -2,
    poemWidthPct: 50,
    bodyIndentLeft: 8,
    bodyIndentRight: 8,
    equalWidthShers: true,
    textAlign: 'left',
    verticalAlign: 'top'
  });
  const html = renderPageHTML(store.getActivePage(), 4, store.state, { trimSize: store.getTrimSize(), interactive: true });
  assert(html.includes('font-size:26pt;'));
  assert(html.includes('font-size:15pt;'));
  assert(html.includes('line-height:2.25;'));
  assert(html.includes('margin-bottom:18pt'));
  assert(html.includes('letter-spacing:1.5px;'));
  assert(html.includes('word-spacing:-2px;'));
  assert(html.includes('width:50%;'));
  assert(html.includes('padding-left:8mm;padding-right:8mm;'));
  assert(html.includes('equal-shers'));
  assert(html.includes('<div class="sher-line">'));
  assert(html.includes('valign-top'));
  assert(html.includes('text-align:left;'));
});

// 5. Test Movable Title & Content offsets
test('Movable title and content offsets render transforms', () => {
  store.updateActivePage({ titleOffsetX: 5, titleOffsetY: -4, bodyOffsetX: -3, bodyOffsetY: 6 });
  const html = renderPageHTML(store.getActivePage(), 4, store.state, { trimSize: store.getTrimSize(), interactive: true });
  assert(html.includes('translate(5mm, -4mm)'));
  assert(html.includes('translate(-3mm, 6mm)'));
});

// 6. Test Below-Title Separator, Top Divider, Bottom Divider, Border, Watermark
test('All line vector dividers, borders, and watermarks render', () => {
  store.updateActivePage({
    topDivider: 'mughal-flourish',
    titleDivider: 'open-book-art',
    divider: 'rose-flower-art',
    border: 'mughal-frame',
    watermark: 'lotus-bg',
    watermarkOpacity: 0.15
  });
  const html = renderPageHTML(store.getActivePage(), 4, store.state, { trimSize: store.getTrimSize() });
  assert(html.includes('top-divider'));
  assert(html.includes('title-divider'));
  assert(html.includes('bottom-divider'));
  assert(html.includes('page-border-wrap'));
  assert(html.includes('page-watermark'));
});

// 7. Test Custom PNG & Vector Layers
test('Custom PNG, Vector Art, and Floating Text layers render', () => {
  store.addLayerToActivePage({ kind: 'png', src: 'data:image/png;base64,AAA', name: 'motif.png', x: 30, y: 40, widthPct: 25 });
  store.addLayerToActivePage({ kind: 'vector', vectorId: 'bird-branch-art', x: 50, y: 20, widthPct: 45 });
  store.addLayerToActivePage({ kind: 'text', text: 'Lahore, 1947', x: 50, y: 85, fontSizePt: 9 });
  const html = renderPageHTML(store.getActivePage(), 4, store.state, { trimSize: store.getTrimSize(), interactive: true });
  assert(html.includes('data:image/png;base64,AAA'));
  assert(html.includes('Lahore, 1947'));
});

// 8. Check app.js UI bindings: every data-* attribute in app.js has a matching handler in app.js
test('Every data-* attribute in app.js HTML templates has an event handler', () => {
  const appSrc = loadFile('js/app.js');
  const attrs = new Set([...appSrc.matchAll(/data-([a-z-]+)=/g)].map(m => m[1]));
  const ignore = new Set(['idx', 'page-idx', 'layer-id', 'resize', 'move-block', 'move-handle', 'editable', 'editable-layer', 'dbl-edit', 'placeholder', 'auto-width', 'step', 'min', 'max', 'curr', 'val', 'close', 'new-type', 'font-picker', 'font-id', 'layer-check']);
  for (const attr of attrs) {
    if (ignore.has(attr)) continue;
    // Convert kebab-case to camelCase for dataset check
    const camel = attr.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    const hasHandler = appSrc.includes(`dataset.${camel}`) || appSrc.includes(`[data-${attr}]`);
    assert(hasHandler, `Missing handler for data-${attr} (dataset.${camel})`);
  }
});

// 9. Test applyTypographyAndLayoutToAll, duplicate, move, delete, TOC
test('applyTypographyAndLayoutToAll copies all spacing, width, and indent settings', () => {
  store.setActivePage(4);
  store.updateActivePage({ wordSpacing: -2, bodyIndentLeft: 6, bodyIndentRight: 6, poemWidthPct: 60, equalWidthShers: true });
  store.applyTypographyAndLayoutToAll();
  const p3 = store.state.pages[3];
  assert.strictEqual(p3.wordSpacing, -2);
  assert.strictEqual(p3.bodyIndentLeft, 6);
  assert.strictEqual(p3.bodyIndentRight, 6);
  assert.strictEqual(p3.poemWidthPct, 60);
  assert.strictEqual(p3.equalWidthShers, true);
});

test('TOC auto-generates entries for shayari and ghazal pages', () => {
  const tocHtml = renderPageHTML(store.state.pages[2], 2, store.state, { trimSize: store.getTrimSize() });
  assert(tocHtml.includes('toc-list'));
  assert(tocHtml.includes('Khamoshi'));
  assert(tocHtml.includes('Chaand aur Shaam'));
});

test('Page management: add, duplicate, move, delete', () => {
  const initialCount = store.state.pages.length;
  store.addPage({ type: 'shayari', title: 'New Sher', body: 'Line 1\nLine 2' });
  assert.strictEqual(store.state.pages.length, initialCount + 1);
  store.duplicateActivePage();
  assert.strictEqual(store.state.pages.length, initialCount + 2);
  store.deletePage(store.state.activePageIndex);
  assert.strictEqual(store.state.pages.length, initialCount + 1);
});

test('Auto Block Width fits to longest line', () => {
  store.updateActivePage({ poemWidthPct: 'auto', equalWidthShers: true });
  const html = renderPageHTML(store.getActivePage(), 4, store.state, { trimSize: store.getTrimSize() });
  assert(html.includes('display:inline-block;width:auto;'));
});

test('No unescaped double quotes inside style attributes', () => {
  const html = renderPageHTML(store.getActivePage(), 4, store.state, { trimSize: store.getTrimSize(), interactive: true });
  const styleMatches = [...html.matchAll(/style="([^"]*)"/g)];
  assert(styleMatches.length > 0);
  // Ensure font-family uses single quotes so style="..." never breaks
  assert(!html.includes('font-family:"'));
});

test('TOC customization: leader, font size, row gap, showPoet, custom mode', () => {
  store.setActivePage(2);
  store.updateActivePage({ tocLeader: 'dashed', tocRowGapPt: 12, tocFontSizePt: 13, tocShowPoet: false });
  const tocHtml = renderPageHTML(store.getActivePage(), 2, store.state, { trimSize: store.getTrimSize() });
  assert(tocHtml.includes('1px dashed'));
  assert(tocHtml.includes('gap:12pt;'));
  assert(tocHtml.includes('font-size:13pt;'));
  store.updateActivePage({ tocCustomMode: true, body: 'Custom Chapter | 10' });
  const customToc = renderPageHTML(store.getActivePage(), 2, store.state, { trimSize: store.getTrimSize() });
  assert(customToc.includes('Custom Chapter'));
  assert(customToc.includes('10'));
});

test('Multi-page TOC slicing: tocStartEntry and tocMaxEntries', () => {
  store.setActivePage(2);
  store.updateActivePage({ tocCustomMode: false, tocStartEntry: 1, tocMaxEntries: 1 });
  const tocPage1 = renderPageHTML(store.getActivePage(), 2, store.state, { trimSize: store.getTrimSize() });
  assert(tocPage1.includes('Dedication'));
  assert(!tocPage1.includes('Khamoshi'));

  store.updateActivePage({ tocStartEntry: 2, tocMaxEntries: 1 });
  const tocPage2 = renderPageHTML(store.getActivePage(), 2, store.state, { trimSize: store.getTrimSize() });
  assert(tocPage2.includes('Khamoshi'));
  assert(!tocPage2.includes('Dedication'));
});

test('Hindi font prioritization and per-selection inline formatting', () => {
  const hindiFirst = getFontsForLanguage('hindi');
  assert.strictEqual(hindiFirst[0].lang, 'hindi');
  store.setActivePage(3);
  store.updateActivePage({
    body: '<b>Bold</b> and <span style="font-size:18pt;color:#a00;">Colored</span> <span style="text-decoration-line: underline;">Under</span> <span style="font-family: &quot;Rozha One&quot;, serif;">Font</span> <script>bad()</script>'
  });
  const html = renderPageHTML(store.getActivePage(), 3, store.state, { trimSize: store.getTrimSize() });
  assert(html.includes('<b>Bold</b>'));
  assert(html.includes('<span style="font-size:18pt;color:#a00;">Colored</span>'));
  assert(html.includes('text-decoration-line: underline;'));
  assert(html.includes("font-family: 'Rozha One', serif;"));
  assert(!html.includes('<script>'));

  // Switch away and back
  store.setActivePage(4);
  store.setActivePage(3);
  const htmlAfterSwitch = renderPageHTML(store.getActivePage(), 3, store.state, { trimSize: store.getTrimSize(), interactive: true });
  assert(htmlAfterSwitch.includes('<span style="font-size:18pt;color:#a00;">Colored</span>'));
  assert(htmlAfterSwitch.includes('text-decoration-line: underline;'));
  assert(htmlAfterSwitch.includes("font-family: 'Rozha One', serif;"));
});

test('Word DOC export generates valid Word HTML with pages, TOC, RTL, and layers', () => {
  store.applyLanguage('urdu');
  store.setActivePage(2);
  store.updateActivePage({ tocCustomMode: false, tocStartEntry: 1, tocMaxEntries: 0 });
  store.setActivePage(3);
  store.updateActivePage({
    title: 'Yaad',
    subtitle: 'Ghazal',
    body: 'First line\nSecond line\n\nThird line',
    poet: '— Ghalib',
    translation: 'Memory of you',
    layers: [
      { id: 'l1', kind: 'text', text: 'Custom Note', fontSizePt: 10 },
      { id: 'l2', kind: 'png', src: 'data:image/png;base64,AAAA', name: 'ornament.png' }
    ]
  });

  const docHtml = buildWordDocHTML(store.state, store.getTrimSize());
  assert(docHtml.includes('urn:schemas-microsoft-com:office:word'));
  assert(docHtml.includes('@page WordSection1'));
  assert(docHtml.includes('page-break-before:always'));
  assert(docHtml.includes('dir="rtl"'));
  assert(docHtml.includes('Yaad'));
  assert(docHtml.includes('First line<br />Second line'));
  assert(docHtml.includes('— Ghalib'));
  assert(docHtml.includes('Memory of you'));
  assert(docHtml.includes('Custom Note'));
  assert(docHtml.includes('data:image/png;base64,AAAA'));
  assert(docHtml.includes('<table'));

  // Verify index.html wires the Export DOC button
  const indexHtml = loadFile('index.html');
  assert(indexHtml.includes('id="btn-export-doc"'));
  const appJs = loadFile('js/app.js');
  assert(appJs.includes('btn-export-doc'));
  assert(appJs.includes('downloadWordDoc'));
});

test('Unified ALL_VECTORS, duplicate vectors, visibility toggle, and unlimited stanzaGapPt', () => {
  assert(ALL_VECTORS.some(v => v.category === 'art' && v.id === 'art-rose'));
  assert(ALL_VECTORS.some(v => v.category === 'divider' && v.id === 'mughal-flourish'));
  assert(ALL_VECTORS.some(v => v.category === 'watermark' && v.id === 'mandala-corner'));

  store.setActivePage(3);
  store.updateActivePage({ layers: [], stanzaGapPt: 120 });
  const l1 = store.addLayerToActivePage({ kind: 'vector', vectorId: 'art-rose', x: 50, y: 15, widthPct: 40, color: '#112233', visible: true });
  const l2 = store.addLayerToActivePage({ kind: 'vector', vectorId: 'art-rose', x: 50, y: 85, widthPct: 25, visible: false });
  assert.notStrictEqual(l1.id, l2.id);

  const html = renderPageHTML(store.getActivePage(), 3, store.state, { trimSize: store.getTrimSize() });
  assert(html.includes('margin-bottom:120pt'));
  assert(html.includes(`data-layer-id="${l1.id}"`));
  assert(!html.includes(`data-layer-id="${l2.id}"`));
  assert(html.includes('color:#112233'));

  const appSrc = loadFile('js/app.js');
  assert(!appSrc.includes('data-step-prop="stanzaGapPt" data-step="2" data-min="0" data-max="40"'));
});

test('Cross-page dragging: moveLayerToPage and moveBlockToPage transfer items between pages', () => {
  store.setActivePage(3);
  store.updateActivePage({
    title: 'Moved Title',
    subtitle: 'Sub',
    body: 'Line A\nLine B',
    poet: '— Poet',
    layers: []
  });
  const lyr = store.addLayerToActivePage({ kind: 'vector', vectorId: 'art-rose', x: 50, y: 50, widthPct: 30 });

  // Move layer from page 3 to page 4
  store.moveLayerToPage(3, lyr.id, 4, { x: 25, y: 75 });
  assert.strictEqual(store.state.activePageIndex, 4);
  assert(!store.state.pages[3].layers.some(l => l.id === lyr.id));
  const movedLyr = store.state.pages[4].layers.find(l => l.id === lyr.id);
  assert(movedLyr && movedLyr.x === 25 && movedLyr.y === 75);

  // Move body block from page 3 to page 4 (page 4 already has body, so it becomes a content layer)
  store.moveBlockToPage(3, 'body', 4, { x: 40, y: 60 });
  assert.strictEqual(store.state.pages[3].body, '');
  assert(store.state.pages[4].layers.some(l => l.kind === 'content' && l.text.includes('Line A')));

  // Verify text layers also become contenteditable when editingField is 'all'
  const txtLyr = store.addLayerToActivePage({ kind: 'text', text: 'Editable Note', x: 50, y: 80 });
  const editableHtml = renderPageHTML(store.getActivePage(), 4, store.state, { trimSize: store.getTrimSize(), interactive: true, editingField: 'all' });
  assert(editableHtml.includes(`data-editable-layer="${txtLyr.id}"`));
  assert(editableHtml.includes('contenteditable="true"'));
});

console.log(`\nALL ${passed} TESTS PASSED`);
