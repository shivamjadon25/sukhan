export const LANGUAGES = [
  { id: 'roman', name: 'Hinglish / Roman Shayari', dir: 'ltr', fontId: 'georgia', desc: 'Latin script (LTR) • e.g. Dil-e-nadaan' },
  { id: 'hindi', name: 'Hindi (हिन्दी / देवनागरी)', dir: 'ltr', fontId: 'devanagari', desc: 'Devanagari script (LTR)' },
  { id: 'urdu', name: 'Urdu (اردو / نستعلیق)', dir: 'rtl', fontId: 'nastaliq', desc: 'Right-to-Left (RTL) Nastaliq' },
  { id: 'english', name: 'English Poetry', dir: 'ltr', fontId: 'palatino', desc: 'Classic English literary serif' },
  { id: 'bilingual', name: 'Bilingual / Mixed', dir: 'ltr', fontId: 'georgia', desc: 'Hindi/Urdu + English translations' }
];

export const TRIM_SIZES = [
  { id: 'a5', name: 'A5 (Standard Poetry)', widthMm: 148, heightMm: 210, desc: '148 × 210 mm • Classic literary size' },
  { id: 'digest', name: 'Digest (5.5 × 8.5 in)', widthMm: 139.7, heightMm: 215.9, desc: '140 × 216 mm • Popular KDP poetry' },
  { id: 'pocket', name: 'Pocket (4.25 × 6.87 in)', widthMm: 108, heightMm: 174.5, desc: '108 × 175 mm • Compact pocket book' },
  { id: 'trade', name: 'Trade (6 × 9 in)', widthMm: 152.4, heightMm: 228.6, desc: '152 × 229 mm • Standard paperback' },
  { id: 'square', name: 'Square (6 × 6 in)', widthMm: 152.4, heightMm: 152.4, desc: '152 × 152 mm • Art & couplets' },
  { id: 'a4', name: 'A4 (Large Format)', widthMm: 210, heightMm: 297, desc: '210 × 297 mm • Coffee-table edition' },
  { id: 'custom', name: 'Custom Size', widthMm: 140, heightMm: 210, desc: 'Set exact width & height in mm' }
];

export const THEMES = [
  {
    id: 'diwan-classic',
    name: 'Diwan-e-Classic',
    desc: 'Warm ivory paper, deep charcoal ink, antique sepia accents',
    bg: '#FAF6EE',
    text: '#231F20',
    accent: '#8C6239',
    muted: '#6E6259',
    border: '#C9B79C',
    paperTexture: 'grain',
    titleFont: 'georgia',
    bodyFont: 'georgia',
    defaultDivider: 'mughal-flourish',
    defaultBorder: 'double-classic'
  },
  {
    id: 'shab-e-ghazal',
    name: 'Shab-e-Ghazal',
    desc: 'Midnight ink pages, moonlit cream text, antique brass',
    bg: '#161922',
    text: '#EFE9DC',
    accent: '#C9A25E',
    muted: '#9CA3AF',
    border: '#483F30',
    paperTexture: 'none',
    titleFont: 'palatino',
    bodyFont: 'georgia',
    defaultDivider: 'crescent-stars',
    defaultBorder: 'corner-flourish'
  },
  {
    id: 'gulzar-pastel',
    name: 'Gulzar Pastel',
    desc: 'Soft blush paper, plum ink, rose-gold botanical lines',
    bg: '#FDF6F5',
    text: '#3A2332',
    accent: '#B56576',
    muted: '#7E6472',
    border: '#E4C6CC',
    paperTexture: 'grain',
    titleFont: 'palatino',
    bodyFont: 'serif',
    defaultDivider: 'rose-vine',
    defaultBorder: 'thin-hairline'
  },
  {
    id: 'sufi-parchment',
    name: 'Sufi Parchment',
    desc: 'Aged parchment tone, umber ink, terracotta ornaments',
    bg: '#F2E7D0',
    text: '#3B251E',
    accent: '#A44A3F',
    muted: '#735B51',
    border: '#C5AC87',
    paperTexture: 'vignette',
    titleFont: 'georgia',
    bodyFont: 'georgia',
    defaultDivider: 'lotus-arch',
    defaultBorder: 'mughal-frame'
  },
  {
    id: 'minimal-modern',
    name: 'Minimalist Modern',
    desc: 'Crisp gallery white, carbon black, clean geometric lines',
    bg: '#FFFFFF',
    text: '#111827',
    accent: '#4B5563',
    muted: '#6B7280',
    border: '#D1D5DB',
    paperTexture: 'none',
    titleFont: 'sans',
    bodyFont: 'serif',
    defaultDivider: 'minimal-diamond',
    defaultBorder: 'none'
  },
  {
    id: 'monsoon-teal',
    name: 'Monsoon Mist',
    desc: 'Cool mist paper, deep pine ink, sage-teal flourishes',
    bg: '#F2F7F6',
    text: '#142B2D',
    accent: '#3E7B7D',
    muted: '#5D7A7B',
    border: '#BDD3D2',
    paperTexture: 'grain',
    titleFont: 'palatino',
    bodyFont: 'georgia',
    defaultDivider: 'feather-quill',
    defaultBorder: 'dotted-minimal'
  }
];

export const FONTS = [
  { id: 'georgia', name: 'Classic Book Serif', css: "'Georgia', 'Noto Serif', 'Times New Roman', serif" },
  { id: 'palatino', name: 'Literary Palatino', css: "'Palatino Linotype', 'Book Antiqua', Palatino, serif" },
  { id: 'serif', name: 'Editorial Serif', css: "'Times New Roman', 'Liberation Serif', serif" },
  { id: 'sans', name: 'Modern Clean Sans', css: "'Inter', 'Segoe UI', 'Helvetica Neue', Arial, sans-serif" },
  { id: 'mono', name: 'Typewriter Mono', css: "'Courier New', 'Liberation Mono', monospace" },
  { id: 'cursive', name: 'Calligraphic Script', css: "'Brush Script MT', 'Apple Chancery', 'URW Chancery L', cursive" },
  { id: 'devanagari', name: 'Hindi / Devanagari', css: "'Noto Serif Devanagari', 'Kohinoor Devanagari', 'Mangal', 'Georgia', serif" },
  { id: 'nastaliq', name: 'Urdu / Arabic Script', css: "'Noto Nastaliq Urdu', 'Jameel Noori Nastaleeq', 'Amiri', 'Traditional Arabic', serif" }
];

export const PAGE_TYPES = [
  { id: 'cover', name: 'Book Cover', icon: '📖' },
  { id: 'title', name: 'Title Page', icon: '🏷️' },
  { id: 'dedication', name: 'Dedication / Preface', icon: '🕯️' },
  { id: 'toc', name: 'Table of Contents', icon: '📑' },
  { id: 'shayari', name: 'Shayari / Sher', icon: '✒️' },
  { id: 'nazm', name: 'Nazm / Poem', icon: '📜' },
  { id: 'ghazal', name: 'Ghazal', icon: '🌙' },
  { id: 'quote', name: 'Quote / Blank / Art', icon: '✨' }
];

export const SAMPLE_PAGES = [
  {
    type: 'cover',
    title: 'Rang-e-Sukhan',
    subtitle: 'A Collection of Shayari & Nazms',
    poet: 'Mirza & Contemporaries',
    body: 'First Print Edition',
    translation: '',
    divider: 'mughal-flourish',
    border: 'mughal-frame',
    verticalAlign: 'center',
    textAlign: 'center',
    showPageNumber: false,
    showHeader: false
  },
  {
    type: 'dedication',
    title: 'Dedication',
    subtitle: '',
    poet: '',
    body: 'For every quiet evening,\nwhen a single couplet said\nwhat a thousand conversations could not.',
    translation: '',
    divider: 'minimal-diamond',
    border: 'thin-hairline',
    verticalAlign: 'center',
    textAlign: 'center',
    showPageNumber: false,
    showHeader: false
  },
  {
    type: 'toc',
    title: 'Fehrist • Contents',
    subtitle: '',
    poet: '',
    body: '',
    translation: '',
    divider: 'double-filigree',
    border: 'thin-hairline',
    verticalAlign: 'top',
    textAlign: 'left',
    showPageNumber: true,
    showHeader: false
  },
  {
    type: 'shayari',
    title: 'Khamoshi',
    subtitle: 'Sher • I',
    poet: '— Unknown',
    body: 'हमने भी देख ली हैं मोहब्बत की वादियाँ,\nख़ामोशियाँ ही अब मेरा बेहतरीन कलाम हैं।\n\nHumne bhi dekh li hain mohabbat ki vaadiyaan,\nKhamoshiyaan hi ab mera behtareen kalaam hain.',
    translation: 'I too have wandered through the valleys of love;\nNow silence itself has become my finest verse.',
    divider: 'none',
    border: 'double-classic',
    verticalAlign: 'center',
    textAlign: 'center',
    showPageNumber: true,
    showHeader: true
  },
  {
    type: 'ghazal',
    title: 'Chaand aur Shaam',
    subtitle: 'Ghazal',
    poet: '— Sukhan Studio',
    body: 'Shaam dhalte hi teri yaad ka chaand nikla,\nHar sitare mein tera aks-e-jamaal nikla.\n\nHumne samjha tha ke bhool jaayenge tujhko,\nHar safar mein magar tera hi khayaal nikla.\n\nWaqt ki rait pe likhe the jo naam humne,\nUn hawaon mein bhi tera hi sawaal nikla.',
    translation: '',
    divider: 'none',
    border: 'corner-flourish',
    verticalAlign: 'center',
    textAlign: 'center',
    showPageNumber: true,
    showHeader: true
  }
];
