import { THEMES } from './data/presets.js?v=58';
import { esc, sanitizeInlineHTML, getFontCss, formatPageNumber } from './renderer.js?v=58';

/**
 * Render body stanzas as Word-compatible paragraphs with explicit stanza gaps.
 */
function renderDocStanzas(bodyText, stanzaGapPt, bodyFont, bodySize, lineHeight, textAlign, textColor) {
  if (!bodyText || !bodyText.trim()) return '';
  const stanzas = bodyText.replace(/\r\n/g, '\n').split(/\n\s*\n/);
  return stanzas
    .map(stanza => {
      const lines = stanza.split('\n').map(l => sanitizeInlineHTML(l)).join('<br />');
      return `<p style="margin:0 0 ${stanzaGapPt}pt 0;font-family:${bodyFont};font-size:${bodySize}pt;line-height:${lineHeight};text-align:${textAlign};color:${textColor};">${lines}</p>`;
    })
    .join('\n');
}

/**
 * Render a Table of Contents page as a two-column Word table for reliable alignment.
 */
function renderDocTOC(page, pages, book, bodyFont, textColor, accentColor) {
  const fSize = page.tocFontSizePt ?? 10.5;
  const gap = page.tocRowGapPt ?? 7;
  const isRtl = page.dir === 'rtl';

  const renderRow = (titleHTML, numText) => {
    const titleCell = `<td style="padding:2pt 0 ${gap}pt 0;font-family:${bodyFont};font-size:${fSize}pt;color:${textColor};text-align:${isRtl ? 'right' : 'left'};border-bottom:1pt dotted ${accentColor};">${titleHTML}</td>`;
    const numCell = numText
      ? `<td style="padding:2pt 0 ${gap}pt 8pt;font-family:${bodyFont};font-size:${fSize}pt;color:${accentColor};text-align:${isRtl ? 'left' : 'right'};white-space:nowrap;border-bottom:1pt dotted ${accentColor};">${esc(numText)}</td>`
      : `<td style="padding:2pt 0 ${gap}pt 0;border-bottom:1pt dotted ${accentColor};"></td>`;
    return `<tr>${isRtl ? numCell + titleCell : titleCell + numCell}</tr>`;
  };

  if (page.tocCustomMode && page.body && page.body.trim()) {
    const rows = page.body
      .split('\n')
      .filter(l => l.trim())
      .map(line => {
        const parts = line.split('|');
        const title = esc((parts[0] || '').trim());
        const num = parts[1] ? parts[1].trim() : '';
        return renderRow(title, num);
      })
      .join('\n');
    return `<table style="width:100%;border-collapse:collapse;margin:8pt 0;">${rows}</table>`;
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
    return `<p style="font-style:italic;color:${accentColor};font-family:${bodyFont};font-size:${fSize}pt;">No entries in this Fehrist page range.</p>`;
  }

  const showPoet = page.tocShowPoet !== false;
  const showNums = page.tocShowNumbers !== false;
  const rows = pagedEntries
    .map(({ page: entry, num }) => {
      const poetPart = showPoet && entry.poet ? ` <span style="color:${accentColor};font-style:italic;">${esc(entry.poet)}</span>` : '';
      const numText = showNums ? formatPageNumber(num, book.pageNumbering.format) : '';
      return renderRow(`${esc(entry.title || 'Untitled')}${poetPart}`, numText);
    })
    .join('\n');

  return `<table style="width:100%;border-collapse:collapse;margin:8pt 0;">${rows}</table>`;
}

/**
 * Render freeform layers (PNG images and text/content blocks) in a Word-compatible way.
 */
function renderDocLayers(page, bodyFont, bodySize, lineHeight, textColor, accentColor) {
  const layers = page.layers || [];
  if (layers.length === 0) return '';

  return layers
    .map(layer => {
      if (layer.visible === false) return '';
      if (layer.kind === 'png' && layer.src) {
        return `<p style="text-align:center;margin:8pt 0;"><img src="${layer.src}" alt="${esc(layer.name || 'Image')}" style="max-width:80%;height:auto;" /></p>`;
      }
      if (layer.kind === 'text' && layer.text) {
        const size = layer.fontSizePt || 11;
        const style = layer.italic ? 'italic' : 'normal';
        return `<p style="text-align:center;margin:6pt 0;font-family:${bodyFont};font-size:${size}pt;font-style:${style};color:${layer.color || textColor};">${esc(layer.text).replace(/\n/g, '<br />')}</p>`;
      }
      if (layer.kind === 'content' && layer.text) {
        const lFont = layer.fontId ? getFontCss(layer.fontId) : bodyFont;
        const lSize = layer.fontSizePt ?? bodySize;
        const lLineH = layer.lineHeight ?? lineHeight;
        const lStanzaGap = layer.stanzaGapPt ?? 12;
        const lAlign = layer.textAlign || 'center';
        return renderDocStanzas(layer.text, lStanzaGap, lFont, lSize, lLineH, lAlign, layer.color || textColor);
      }
      return '';
    })
    .filter(Boolean)
    .join('\n');
}

/**
 * Build a complete Word-compatible HTML (.doc) document string for the book.
 */
export function buildWordDocHTML(state, trimSize) {
  const book = state.book;
  const theme = THEMES.find(t => t.id === book.themeId) || THEMES[0];
  const trim = book.trimSizeId === 'custom'
    ? { widthMm: Number(book.customWidthMm) || 148, heightMm: Number(book.customHeightMm) || 210 }
    : (trimSize || { widthMm: 148, heightMm: 210 });

  const mTop = book.margins?.top ?? 18;
  const mBottom = book.margins?.bottom ?? 20;
  const mInner = book.margins?.inner ?? 20;
  const mOuter = book.margins?.outer ?? 15;

  const pagesHTML = state.pages.map((page, idx) => {
    const pageNum = idx + 1;
    const textColor = page.customText || theme.text;
    const accentColor = page.customAccent || theme.accent;
    const titleFont = getFontCss(page.titleFont || book.typography.titleFont || theme.titleFont);
    const bodyFont = getFontCss(page.bodyFont || book.typography.bodyFont || theme.bodyFont);
    const titleSize = page.titleSizePt ?? (page.type === 'cover' ? 28 : book.typography.titleSizePt);
    const bodySize = page.bodySizePt ?? book.typography.bodySizePt;
    const lineHeight = page.lineHeight ?? book.typography.lineHeight;
    const stanzaGap = page.stanzaGapPt ?? 12;
    const titleAlign = page.titleAlign || 'center';
    const textAlign = page.textAlign || 'center';
    const dir = page.dir || 'ltr';

    let headerHTML = '';
    if (page.showHeader && page.type !== 'cover' && page.type !== 'title') {
      const hText = page.headerText || book.title || '';
      if (hText) {
        headerHTML = `<p style="margin:0 0 12pt 0;text-align:center;font-family:${bodyFont};font-size:8.5pt;color:${accentColor};letter-spacing:1pt;">${esc(hText)}</p>`;
      }
    }

    const subtitleHTML = page.subtitle
      ? `<p style="margin:0 0 6pt 0;text-align:${titleAlign};font-family:${bodyFont};font-size:10pt;color:${accentColor};letter-spacing:1pt;">${sanitizeInlineHTML(page.subtitle)}</p>`
      : '';

    const titleHTML = page.title
      ? `<h1 style="margin:0 0 14pt 0;text-align:${titleAlign};font-family:${titleFont};font-size:${titleSize}pt;color:${textColor};font-weight:600;">${sanitizeInlineHTML(page.title)}</h1>`
      : '';

    const bodyHTML = page.type === 'toc'
      ? renderDocTOC(page, state.pages, book, bodyFont, textColor, accentColor)
      : renderDocStanzas(page.body, stanzaGap, bodyFont, bodySize, lineHeight, textAlign, textColor);

    const poetHTML = page.poet
      ? `<p style="margin:12pt 0 0 0;text-align:${textAlign};font-family:${titleFont};font-size:11pt;color:${accentColor};font-style:italic;">${sanitizeInlineHTML(page.poet)}</p>`
      : '';

    const translationHTML = page.translation
      ? `<p style="margin:14pt 0 0 0;padding-top:8pt;border-top:1pt solid ${accentColor};text-align:${textAlign};font-family:${bodyFont};font-size:9.5pt;color:${textColor};font-style:italic;">${esc(page.translation).replace(/\n/g, '<br />')}</p>`
      : '';

    const layersHTML = renderDocLayers(page, bodyFont, bodySize, lineHeight, textColor, accentColor);

    let pageNumHTML = '';
    if (book.pageNumbering.enabled && page.showPageNumber !== false) {
      const formatted = formatPageNumber(pageNum, book.pageNumbering.format);
      pageNumHTML = `<p style="margin:18pt 0 0 0;text-align:center;font-family:${bodyFont};font-size:9pt;color:${accentColor};">${esc(formatted)}</p>`;
    }

    const pageBreak = idx > 0
      ? '<br clear="all" style="page-break-before:always;mso-special-character:line-break;" />'
      : '';

    return `${pageBreak}
<div class="doc-page" dir="${dir}" style="color:${textColor};">
  ${headerHTML}
  ${subtitleHTML}
  ${titleHTML}
  ${bodyHTML}
  ${poetHTML}
  ${translationHTML}
  ${layersHTML}
  ${pageNumHTML}
</div>`;
  }).join('\n');

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>${esc(book.title || 'Sukhan Book')}</title>
  <!--[if gte mso 9]>
  <xml>
    <w:WordDocument>
      <w:View>Print</w:View>
      <w:Zoom>100</w:Zoom>
      <w:DoNotOptimizeForBrowser/>
    </w:WordDocument>
  </xml>
  <![endif]-->
  <style>
    @page WordSection1 {
      size: ${trim.widthMm}mm ${trim.heightMm}mm;
      margin: ${mTop}mm ${mOuter}mm ${mBottom}mm ${mInner}mm;
      mso-page-orientation: portrait;
    }
    div.WordSection1 {
      page: WordSection1;
    }
    body {
      margin: 0;
      padding: 0;
      background-color: ${theme.bg};
      color: ${theme.text};
    }
  </style>
</head>
<body>
  <div class="WordSection1">
    ${pagesHTML}
  </div>
</body>
</html>`;
}

/**
 * Trigger browser download of the book as a Word-compatible .doc file.
 */
export function downloadWordDoc(state, trimSize) {
  const html = buildWordDocHTML(state, trimSize);
  const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(state.book.title || 'sukhan-book').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.doc`;
  a.click();
  URL.revokeObjectURL(url);
}
