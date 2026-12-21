import { FONTS, THEMES } from './data/presets.js?v=58';
import { LINE_DIVIDERS, VECTOR_ARTS, WATERMARK_VECTORS, renderBorderSVG } from './data/vectors.js?v=58';

export function esc(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Allow safe inline formatting spans/tags (<span style="...">, <font>, <b>, <i>, <u>) while escaping everything else
export function sanitizeInlineHTML(str = '') {
  const tokens = [];
  let idx = 0;
  const safeReplaced = String(str).replace(/<(\/?)(span|font|b|i|u|strong|em)([^>]*)>/gi, (full, slash, tag, attrs) => {
    const cleanTag = tag.toLowerCase();
    if (slash) {
      const token = `__TOK_${idx++}__`;
      tokens.push({ token, html: `</${cleanTag}>` });
      return token;
    }
    let safeAttrs = '';
    if (cleanTag === 'span' && attrs) {
      const m = attrs.match(/style="([^"]*)"/i);
      if (m) {
        const allowed = m[1]
          .replace(/&quot;/g, "'")
          .split(';')
          .map(s => s.trim())
          .filter(s => /^(font-weight|font-style|text-decoration|text-decoration-line|font-family|font-size|color)\s*:/i.test(s))
          .map(s => s.replace(/"/g, "'"))
          .join(';');
        if (allowed) safeAttrs = ` style="${allowed};"`;
      }
    } else if (cleanTag === 'font' && attrs) {
      const face = attrs.match(/face="([^"]*)"/i);
      const col = attrs.match(/color="([^"]*)"/i);
      if (face) safeAttrs += ` face="${face[1].replace(/"/g, "'")}"`;
      if (col) safeAttrs += ` color="${col[1].replace(/"/g, "'")}"`;
    }
    const token = `__TOK_${idx++}__`;
    tokens.push({ token, html: `<${cleanTag}${safeAttrs}>` });
    return token;
  });

  let escaped = esc(safeReplaced);
  for (const t of tokens) {
    escaped = escaped.replace(t.token, t.html);
  }
  return escaped;
}

export function getFontCss(fontId) {
  const f = FONTS.find(item => item.id === fontId);
  return (f ? f.css : FONTS[0].css).replace(/"/g, "'");
}

export function formatPageNumber(num, format) {
  if (format === 'padded') return String(num).padStart(2, '0');
  if (format === 'dashed') return `— ${num} —`;
  if (format === 'roman') {
    const romans = [
      [1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'],
      [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'],
      [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']
    ];
    let n = num;
    let out = '';
    for (const [val, sym] of romans) {
      while (n >= val) { out += sym; n -= val; }
    }
    return out || String(num);
  }
  return String(num);
}

function formatStanzas(bodyText, stanzaGapPt, equalWidthShers = false) {
  if (!bodyText || !bodyText.trim()) return '';
  const stanzas = bodyText.replace(/\r\n/g, '\n').split(/\n\s*\n/);
  return stanzas
    .map(stanza => {
      if (equalWidthShers) {
        const lines = stanza
          .split('\n')
          .map(line => `<div class="sher-line">${line.trim() ? sanitizeInlineHTML(line.trim()) : '&nbsp;'}</div>`)
          .join('');
        return `<div class="stanza" style="margin-bottom:${stanzaGapPt}pt">${lines}</div>`;
      }
      const lines = stanza.split('\n').map(l => sanitizeInlineHTML(l)).join('<br>');
      return `<div class="stanza" style="margin-bottom:${stanzaGapPt}pt">${lines}</div>`;
    })
    .join('');
}

function renderTOC(page, pages, book, accentColor) {
  if (page.tocCustomMode && page.body && page.body.trim()) {
    const gap = page.tocRowGapPt ?? 7;
    const fSize = page.tocFontSizePt ?? 10.5;
    return `<div class="toc-list" style="gap:${gap}pt;font-size:${fSize}pt;">
      ${page.body.split('\n').filter(l => l.trim()).map(line => {
        const parts = line.split('|');
        const title = esc((parts[0] || '').trim());
        const num = parts[1] ? esc(parts[1].trim()) : '';
        const leaderStyle = page.tocLeader || 'dotted';
        const borderCss = leaderStyle === 'none'
          ? 'border-bottom:none;'
          : `border-bottom:1px ${leaderStyle} ${accentColor}55;`;
        return `<div class="toc-row" style="font-size:${fSize}pt;">
          <span class="toc-title">${title}</span>
          ${num ? `<span class="toc-dots" style="${borderCss}"></span><span class="toc-num">${num}</span>` : ''}
        </div>`;
      }).join('')}
    </div>`;
  }

  const allowedTypes = Array.isArray(page.tocIncludeTypes)
    ? page.tocIncludeTypes
    : ['shayari', 'nazm', 'ghazal', 'dedication', 'quote'];

  const entries = pages
    .map((p, idx) => ({ page: p, num: idx + 1 }))
    .filter(item => allowedTypes.includes(item.page.type));

  const startIdx = Math.max(0, (Number(page.tocStartEntry) || 1) - 1);
  const maxEntries = Number(page.tocMaxEntries) || 0;
  const pagedEntries = maxEntries > 0
    ? entries.slice(startIdx, startIdx + maxEntries)
    : entries.slice(startIdx);

  if (pagedEntries.length === 0) {
    return `<p style="opacity:0.6;font-style:italic;">No entries in this Fehrist page range (adjust Start Entry # or add more Shayari/Ghazal pages).</p>`;
  }

  const gap = page.tocRowGapPt ?? 7;
  const fSize = page.tocFontSizePt ?? 10.5;
  const leaderStyle = page.tocLeader || 'dotted';
  const borderCss = leaderStyle === 'none'
    ? 'border-bottom:none;'
    : `border-bottom:1px ${leaderStyle} ${accentColor}55;`;
  const showPoet = page.tocShowPoet !== false;
  const showNums = page.tocShowNumbers !== false;

  return `<div class="toc-list" style="gap:${gap}pt;">
    ${pagedEntries.map(({ page: entry, num }) => `
      <div class="toc-row" style="font-size:${fSize}pt;">
        <span class="toc-title">${esc(entry.title || 'Untitled')}${showPoet && entry.poet ? ` <span class="toc-poet">${esc(entry.poet)}</span>` : ''}</span>
        ${showNums ? `<span class="toc-dots" style="${borderCss}"></span><span class="toc-num">${formatPageNumber(num, book.pageNumbering.format)}</span>` : ''}
      </div>
    `).join('')}
  </div>`;
}

export function renderPageHTML(page, pageIndex, state, options = {}) {
  const { interactive = false, selectedLayerId = null, isPrint = false, editingField = null } = options;
  const book = state.book;
  const theme = THEMES.find(t => t.id === book.themeId) || THEMES[0];

  // Physical size in mm (1mm ≈ 3.7795px at 96dpi, we use CSS mm directly for exact print fidelity!)
  const trim = book.trimSizeId === 'custom'
    ? { widthMm: Number(book.customWidthMm) || 148, heightMm: Number(book.customHeightMm) || 210 }
    : (options.trimSize || { widthMm: 148, heightMm: 210 });

  const pageNum = pageIndex + 1;
  const isOddPage = pageNum % 2 === 1; // Odd = right-hand (recto), Even = left-hand (verso)

  const mTop = page.marginTop ?? book.margins.top;
  const mBottom = page.marginBottom ?? book.margins.bottom;
  const mInner = page.marginInner ?? book.margins.inner;
  const mOuter = page.marginOuter ?? book.margins.outer;

  let mLeft = mInner;
  let mRight = mOuter;
  if (book.margins.mirror && !isOddPage) {
    mLeft = mOuter;
    mRight = mInner;
  }

  const bg = page.customBg || theme.bg;
  const textColor = page.customText || theme.text;
  const accentColor = page.customAccent || theme.accent;
  const texture = page.paperTexture || theme.paperTexture;

  const titleFont = getFontCss(page.titleFont || book.typography.titleFont || theme.titleFont);
  const bodyFont = getFontCss(page.bodyFont || book.typography.bodyFont || theme.bodyFont);
  const titleSize = page.titleSizePt ?? (page.type === 'cover' ? 28 : book.typography.titleSizePt);
  const bodySize = page.bodySizePt ?? book.typography.bodySizePt;
  const lineHeight = page.lineHeight ?? book.typography.lineHeight;
  const letterSpacing = page.letterSpacing ?? book.typography.letterSpacing;
  const wordSpacing = page.wordSpacing ?? 0;
  const stanzaGap = page.stanzaGapPt ?? 12;

  const topDividerObj = LINE_DIVIDERS.find(d => d.id === page.topDivider);
  const titleDividerObj = LINE_DIVIDERS.find(d => d.id === page.titleDivider);
  const bottomDividerObj = LINE_DIVIDERS.find(d => d.id === page.divider);
  const watermarkObj = WATERMARK_VECTORS.find(w => w.id === page.watermark);

  const titleX = page.titleOffsetX || 0;
  const titleY = page.titleOffsetY || 0;
  const bodyX = page.bodyOffsetX || 0;
  const bodyY = page.bodyOffsetY || 0;
  const poemWidth = page.poemWidthPct ?? 72;
  const widthCss = poemWidth === 'auto' ? 'display:inline-block;width:auto;' : `width:${poemWidth}%;`;
  const indentL = page.bodyIndentLeft || 0;
  const indentR = page.bodyIndentRight || 0;
  const blockAlign = page.poemAlign || (page.textAlign === 'left' ? 'left' : page.textAlign === 'right' ? 'right' : 'center');
  const bodyBlockMargins = blockAlign === 'left'
    ? 'margin-left:0;margin-right:auto;'
    : blockAlign === 'right'
      ? 'margin-left:auto;margin-right:0;'
      : 'margin-left:auto;margin-right:auto;';

  const showGuides = !isPrint && book.printOptions.showMarginGuides;
  const showCenterGuides = !isPrint && book.printOptions.showCenterGuides !== false;
  const showCrop = book.printOptions.cropMarks;

  // Page number rendering
  let pageNumHTML = '';
  if (book.pageNumbering.enabled && page.showPageNumber !== false) {
    const formatted = formatPageNumber(pageNum, book.pageNumbering.format);
    const pos = book.pageNumbering.position;
    let posClass = 'pn-bottom-center';
    if (pos === 'bottom-outer') posClass = isOddPage ? 'pn-bottom-right' : 'pn-bottom-left';
    if (pos === 'top-outer') posClass = isOddPage ? 'pn-top-right' : 'pn-top-left';
    pageNumHTML = `<div class="page-number ${posClass}" style="color:${accentColor};font-family:${bodyFont};">${formatted}</div>`;
  }

  // Running header
  let headerHTML = '';
  if (page.showHeader && page.type !== 'cover' && page.type !== 'title') {
    const hText = page.headerText || book.title || '';
    if (hText) {
      headerHTML = `<div class="running-header" style="color:${accentColor};font-family:${bodyFont};">${esc(hText)}</div>`;
    }
  }

  // Main body content
  let bodyContentHTML = '';
  if (page.type === 'toc') {
    bodyContentHTML = renderTOC(page, state.pages, book, accentColor);
  } else {
    bodyContentHTML = formatStanzas(page.body, stanzaGap, !!page.equalWidthShers);
  }

  // Freeform layers (PNGs, extra vectors, custom text blocks)
  const layersHTML = (page.layers || []).map(layer => {
    if (layer.visible === false) return '';
    const isSelected = interactive && layer.id === selectedLayerId;
    const style = `left:${layer.x}%;top:${layer.y}%;opacity:${layer.opacity ?? 1};transform:translate(-50%,-50%) rotate(${layer.rotation || 0}deg);`;
    const cls = `page-layer ${isSelected ? 'selected' : ''} ${interactive ? 'interactive-layer' : ''}`;

    if (layer.kind === 'png') {
      return `<div class="${cls}" data-layer-id="${layer.id}" style="${style}width:${layer.widthPct || 30}%;">
        <img src="${layer.src}" alt="${esc(layer.name || 'Image')}" draggable="false" />
        ${isSelected ? '<div class="layer-resize-handle" data-resize="true"></div>' : ''}
      </div>`;
    }
    if (layer.kind === 'vector') {
      const vec = VECTOR_ARTS.find(v => v.id === layer.vectorId) || LINE_DIVIDERS.find(v => v.id === layer.vectorId) || WATERMARK_VECTORS.find(v => v.id === layer.vectorId);
      return `<div class="${cls}" data-layer-id="${layer.id}" style="${style}width:${layer.widthPct || 45}%;color:${layer.color || accentColor};">
        ${vec ? vec.svg : ''}
        ${isSelected ? '<div class="layer-resize-handle" data-resize="true"></div>' : ''}
      </div>`;
    }
    if (layer.kind === 'text') {
      return `<div class="${cls} layer-text" data-layer-id="${layer.id}" ${interactive && editingField === 'all' ? `contenteditable="true" data-editable-layer="${layer.id}"` : ''} style="${style}font-size:${layer.fontSizePt || 11}pt;font-family:${bodyFont};color:${layer.color || textColor};font-style:${layer.italic ? 'italic' : 'normal'};white-space:pre-wrap;text-align:center;min-width:60px;">
        ${esc(layer.text || '')}
      </div>`;
    }
    if (layer.kind === 'content') {
      const lFont = layer.fontId ? getFontCss(layer.fontId) : bodyFont;
      const lSize = layer.fontSizePt ?? bodySize;
      const lLineH = layer.lineHeight ?? lineHeight;
      const lLetter = layer.letterSpacing ?? letterSpacing;
      const lWord = layer.wordSpacing ?? wordSpacing;
      const lStanzaGap = layer.stanzaGapPt ?? stanzaGap;
      const lAlign = layer.textAlign || 'center';
      const lEqual = !!layer.equalWidthShers;
      const lIsAuto = layer.widthPct === 'auto';
      const lWidthCss = lIsAuto ? 'width:auto;' : `width:${layer.widthPct || 60}%;`;
      const lIndentL = layer.bodyIndentLeft || 0;
      const lIndentR = layer.bodyIndentRight || 0;
      const lHtml = formatStanzas(layer.text || '', lStanzaGap, lEqual);
      return `<div class="${cls} layer-content-block" data-layer-id="${layer.id}" dir="${layer.dir || page.dir || 'ltr'}" style="${style}${lWidthCss}max-width:100%;font-family:${lFont};font-size:${lSize}pt;line-height:${lLineH};letter-spacing:${lLetter}px;word-spacing:${lWord}px;color:${layer.color || textColor};text-align:${lAlign};padding-left:${lIndentL}mm;padding-right:${lIndentR}mm;box-sizing:border-box;">
        <div class="layer-content-inner piece-body ${lEqual ? 'equal-shers' : ''}" data-auto-width="${lIsAuto ? 'true' : 'false'}" style="width:100%;text-align:${lAlign};" ${interactive && editingField === 'all' ? `contenteditable="true" data-editable-layer="${layer.id}"` : ''}>${lHtml || 'New Content Area'}</div>
        ${isSelected ? '<div class="layer-resize-handle" data-resize="true"></div>' : ''}
      </div>`;
    }
    return '';
  }).join('');

  const cropMarksHTML = showCrop ? `
    <div class="crop-mark cm-tl"></div>
    <div class="crop-mark cm-tr"></div>
    <div class="crop-mark cm-bl"></div>
    <div class="crop-mark cm-br"></div>
  ` : '';

  return `
    <div class="book-page texture-${texture} type-${page.type}"
         dir="${page.dir || 'ltr'}"
         style="
           width:${trim.widthMm}mm;
           height:${trim.heightMm}mm;
           background-color:${bg};
           color:${textColor};
           --accent:${accentColor};
           --m-top:${mTop}mm;
           --m-bottom:${mBottom}mm;
           --m-left:${mLeft}mm;
           --m-right:${mRight}mm;
         ">
      ${cropMarksHTML}
      ${page.border && page.border !== 'none' ? `<div class="page-border-wrap" style="color:${accentColor};">${renderBorderSVG(page.border)}</div>` : ''}
      ${watermarkObj && watermarkObj.svg ? `<div class="page-watermark" style="color:${accentColor};opacity:${page.watermarkOpacity ?? 0.08};">${watermarkObj.svg}</div>` : ''}
      ${showGuides ? `<div class="margin-guide" style="top:${mTop}mm;bottom:${mBottom}mm;left:${mLeft}mm;right:${mRight}mm;"></div>` : ''}
      ${showCenterGuides ? `<div class="center-guide center-guide-v"></div><div class="center-guide center-guide-h"></div>` : ''}
      ${headerHTML}
      ${pageNumHTML}

      <div class="page-content-area valign-${page.verticalAlign || 'center'}"
           style="
             padding:${mTop}mm ${mRight}mm ${mBottom}mm ${mLeft}mm;
           ">
        <div class="page-inner-stack">
          <div class="movable-block ${interactive ? 'interactive-block' : ''}"
               data-move-block="title"
               style="transform:translate(${titleX}mm, ${titleY}mm);text-align:${page.titleAlign || 'center'};">
            ${interactive ? '<div class="block-move-pill" data-move-handle="title" title="Drag to move Title">⋮⋮ Move Title</div>' : ''}
            ${topDividerObj && topDividerObj.svg ? `<div class="ornament-divider top-divider" style="color:${accentColor};">${topDividerObj.svg}</div>` : ''}
            ${page.subtitle ? `<div class="piece-subtitle" ${interactive && (editingField === 'all' || editingField === 'subtitle') ? 'contenteditable="true" data-editable="subtitle"' : ''} data-dbl-edit="subtitle" style="color:${accentColor};font-family:${bodyFont};">${sanitizeInlineHTML(page.subtitle)}</div>` : ''}
            ${page.title ? `<h1 class="piece-title" ${interactive && (editingField === 'all' || editingField === 'title') ? 'contenteditable="true" data-editable="title"' : ''} data-dbl-edit="title" style="font-family:${titleFont};font-size:${titleSize}pt;color:${textColor};">${sanitizeInlineHTML(page.title)}</h1>` : ''}
            ${titleDividerObj && titleDividerObj.svg ? `<div class="ornament-divider title-divider" style="color:${accentColor};">${titleDividerObj.svg}</div>` : ''}
          </div>

          <div class="movable-block ${interactive ? 'interactive-block' : ''}"
               data-move-block="body"
               style="transform:translate(${bodyX}mm, ${bodyY}mm);text-align:${blockAlign};">
            ${interactive ? '<div class="block-move-pill" data-move-handle="body" title="Drag to move Content">⋮⋮ Move Content</div>' : ''}
            ${page.type === 'cover' && bottomDividerObj && bottomDividerObj.svg ? `<div class="ornament-divider" style="color:${accentColor};margin:10pt auto;">${bottomDividerObj.svg}</div>` : ''}

            ${bodyContentHTML ? `<div class="piece-body ${page.equalWidthShers ? 'equal-shers' : ''}" ${interactive && (editingField === 'all' || editingField === 'body') && page.type !== 'toc' ? 'contenteditable="true" data-editable="body"' : ''} data-dbl-edit="body" data-auto-width="${poemWidth === 'auto' ? 'true' : 'false'}" style="font-family:${bodyFont};font-size:${bodySize}pt;line-height:${lineHeight};letter-spacing:${letterSpacing}px;word-spacing:${wordSpacing}px;text-align:${page.textAlign || 'center'};${widthCss}max-width:100%;padding-left:${indentL}mm;padding-right:${indentR}mm;box-sizing:border-box;${bodyBlockMargins}">${bodyContentHTML}${interactive ? '<div class="poem-width-handle poem-width-handle-r" contenteditable="false" data-poem-resize="right" title="Drag to change poem width"></div><div class="poem-width-handle poem-width-handle-l" contenteditable="false" data-poem-resize="left" title="Drag to change poem width"></div>' : ''}</div>` : ''}

            ${page.poet ? `<div class="piece-poet" ${interactive && (editingField === 'all' || editingField === 'poet') ? 'contenteditable="true" data-editable="poet"' : ''} data-dbl-edit="poet" style="color:${accentColor};font-family:${titleFont};">${sanitizeInlineHTML(page.poet)}</div>` : ''}

            ${page.type !== 'cover' && bottomDividerObj && bottomDividerObj.svg ? `<div class="ornament-divider bottom-divider" style="color:${accentColor};">${bottomDividerObj.svg}</div>` : ''}

            ${page.translation ? `<div class="piece-translation" style="font-family:${bodyFont};border-top-color:${accentColor}33;">${esc(page.translation).replace(/\n/g, '<br>')}</div>` : ''}
          </div>
        </div>
      </div>

      <div class="page-layers-container">
        ${layersHTML}
      </div>
    </div>
  `;
}
