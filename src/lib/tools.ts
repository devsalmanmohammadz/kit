import inventory from "@/data/tool-inventory.json";

export type ToolCategory =
  | "Images"
  | "PDF"
  | "Data"
  | "Developer"
  | "Text"
  | "Design"
  | "Files"
  | "Utilities"
  | "Business"
  | "Social"
  | "Security"
  | "Media";

export type ImplementationStatus =
  | "not-started"
  | "researched"
  | "in-progress"
  | "implemented"
  | "tested"
  | "verified"
  | "blocked";

export type WorkbenchKind =
  | "image"
  | "pdf"
  | "file"
  | "design"
  | "utility"
  | "dev-text"
  | "media"
  | "business"
  | "text-advanced"
  | "design-studio"
  | "social-studio"
  | "none";

export type Tool = {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: ToolCategory;
  categories?: ToolCategory[];
  icon: string;
  keywords: string[];
  popularity: number;
  featured?: boolean;
  implementationStatus: ImplementationStatus;
  workbench: WorkbenchKind;
  blockedReason?: string;
  processingMode: "client" | "server" | "hybrid";
  supportedFormats: string[];
  inputTypes: string[];
  outputTypes: string[];
};

export type ToolCategoryInfo = {
  name: ToolCategory;
  slug: string;
  description: string;
  icon: string;
  count: number;
};

export const IMAGE_WORKBENCH_SLUGS = new Set([
  // Existing core image tools (33)
  "photo-editor", "screenshot-studio", "image-compress", "image-convert",
  "image-resize", "remove-metadata", "images-to-pdf", "image-crop",
  "image-rotate", "image-metadata", "image-optimizer", "batch-resize",
  "batch-convert", "batch-compress", "batch-images",
  "image-dimensions", "image-watermark", "image-filters", "image-effects",
  "grayscale-image", "sepia-filter", "invert-image", "color-extractor", "image-palette",
  "exif-viewer", "exif-remover", "social-image-resizer",
  "jpg-to-png", "png-to-jpg", "jpg-to-webp", "png-to-webp", "webp-to-jpg", "webp-to-png",
  // Batch 4 — DSP filters, convolutions & CVD simulation (18)
  "duotone-generator", "posterize-image", "threshold-image", "emboss-image",
  "edge-detection", "photo-to-sketch", "halftone-generator", "pixel-art-maker",
  "colorize-image", "vignette-effect", "film-grain", "blur-image",
  "sharpen-image", "gamma-correction", "hue-shift", "solarize-image",
  "image-color-blindness", "color-blindness-simulator",
  // Batch 4 — Viewer, transforms, batch rotate/crop, borders & device mockups (13)
  "image-viewer", "image-transform", "image-flip", "batch-rotate", "batch-crop",
  "image-border", "rounded-corners", "circle-crop",
  "browser-mockup", "macos-window-frame", "windows-window-frame", "phone-mockup", "laptop-mockup",
  // Batch 4 — Redaction, pixelation, splitting, stitching, contact sheet & compare (8)
  "image-redact", "image-pixelate", "image-split", "image-combine",
  "contact-sheet", "image-compare", "screenshot-stitch-vertical", "screenshot-stitch-horizontal",
  // Batch 4 — Format conversion, multi-size ICO/favicons/app-icons & Base64 (10)
  "avif-to-jpg", "avif-to-png", "bmp-to-png", "gif-to-png", "svg-to-png",
  "favicon-generator", "text-favicon", "image-to-ico", "app-icon-generator", "image-to-base64",
  // Batch 4 — Local color/chroma-key matting, memes/text, ASCII, sprites & placeholders (9)
  "remove-background", "remove-white-background", "green-screen-remover",
  "meme-generator", "add-caption", "add-text-to-image",
  "image-to-ascii", "sprite-sheet-generator", "placeholder-image",
  // Batch 4 — Procedural backgrounds, mesh gradients, patterns, noise & CSS patterns (5)
  "background-generator", "mesh-gradient-generator", "pattern-generator",
  "noise-texture-generator", "css-pattern-generator",
]);

export const PDF_WORKBENCH_SLUGS = new Set([
  // Existing core PDF tools (17)
  "pdf-merge", "pdf-split", "pdf-extract", "pdf-delete-pages", "pdf-reorder",
  "pdf-rotate", "pdf-duplicate", "pdf-reverse", "pdf-organizer", "pdf-watermark",
  "pdf-page-numbers", "pdf-inspector", "pdf-page-counter", "pdf-page-dimensions",
  "pdf-size-analyzer", "pdf-remove-metadata", "pdf-header-footer",
  // Batch 3 — Inspection & extraction (6)
  "pdf-structure", "pdf-version", "pdf-fonts", "pdf-attachments", "pdf-color-space", "pdf-images",
  // Batch 3 — Viewer, rendering, image/text/HTML export & visual compare (11)
  "pdf-viewer", "pdf-presentation", "pdf-to-png", "pdf-to-jpg", "pdf-to-webp",
  "pdf-to-images", "pdf-screenshot", "pdf-to-text", "pdf-to-html", "pdf-word-counter", "pdf-compare",
  // Batch 3 — Transforms, imposition, forms & compression (12)
  "pdf-delete-blank", "pdf-extract-odd-even", "pdf-add-date", "pdf-bates", "pdf-flatten",
  "pdf-n-up", "pdf-booklet", "pdf-crop", "pdf-resize", "pdf-margins", "pdf-interleave", "pdf-compress",
  // Batch 3 — Interactive canvas editing & destructive redaction (5)
  "pdf-redact", "pdf-annotate", "pdf-sign", "pdf-editor", "pdf-studio",
  // Batch 3 — Local document & Office Open XML / LaTeX to PDF creators (6)
  "text-to-pdf", "markdown-to-pdf", "html-to-pdf", "docx-to-pdf", "pptx-to-pdf", "latex-editor",
  // Batch 3 — Unblocked ISO 32000-2 AES-256 security via local QPDF-WASM (4)
  "pdf-protect", "pdf-unlock", "pdf-change-password", "pdf-restrict",
]);

export const FILE_WORKBENCH_SLUGS = new Set([
  "zip-tool", "zip-browser", "zip-create", "file-inspector",
  "file-type-detector", "file-size-analyzer", "file-hash",
]);

export const DESIGN_WORKBENCH_SLUGS = new Set([
  "gradient-generator", "css-shadow", "border-radius", "glassmorphism-generator",
  "palette-generator", "type-scale", "svg-optimizer", "svg-tools",
]);

export const UTILITY_WORKBENCH_SLUGS = new Set([
  "qr-generator", "wifi-qr",
  "pomodoro-timer", "stopwatch", "countdown-timer", "timer",
  "percentage-calculator", "percentage-change", "discount-calculator", "bmi-calculator",
  "age-calculator", "date-difference", "compound-interest", "loan-calculator", "emi-calculator",
  "mortgage-calculator", "profit-margin", "markup-calculator", "prime-checker", "gcd-lcm",
  "roman-numerals", "aspect-ratio", "random-number", "dice-roller", "random-picker",
  "unit-converter", "length-converter", "weight-converter", "temperature-converter",
  "speed-converter", "area-converter", "volume-converter", "bytes-converter",
]);

export const DEV_TEXT_WORKBENCH_SLUGS = new Set([
  // JSON & Data
  "json-formatter", "json-minifier", "json-validator", "json-sort-keys", "json-flatten",
  "json-unflatten", "json-escape", "json-unescape", "json-to-typescript", "json-studio", "json-viewer",
  "csv-to-json", "json-to-csv", "tsv-to-csv", "csv-to-tsv", "csv-delimiter-converter",
  "csv-validator", "csv-cleaner", "csv-duplicates", "csv-analyzer", "csv-studio", "csv-to-sql",
  "statistics-calculator", "standard-deviation", "percentile-calculator", "average-calculator",
  // Developer & Encoding
  "base64", "base64-decode", "url-encoder", "url-decoder", "url-parser", "url-cleaner", "utm-cleaner",
  "html-entities", "html-decode", "hex-encoder", "hex-decoder", "binary-converter", "rot13", "morse-code",
  "number-base-converter", "uuid-generator", "nanoid-generator", "hash-generator",
  "password-generator", "passphrase-generator", "random-hex", "random-base64", "pin-generator",
  "random-string", "secret-generator",
  "jwt-decoder", "jwt-inspect", "regex-tester", "regex-escape", "diff-checker", "text-diff",
  "timestamp-converter", "unix-timestamp", "iso-8601-formatter",
  "color-tools", "contrast-checker", "chmod-calculator", "cron-helper", "http-status",
  "semver-parser", "sql-formatter", "sql-minifier", "xml-formatter", "css-minifier",
  "slug-generator", "camel-case", "pascal-case", "snake-case", "kebab-case",
  "constant-case", "dot-case", "path-case", "lowercase", "uppercase", "title-case", "sentence-case",
  // Text & Social
  "word-counter", "character-counter", "sentence-counter", "paragraph-counter", "line-counter",
  "reading-time", "text-analyzer", "case-converter", "text-cleaner", "remove-duplicate-lines",
  "sort-lines", "reverse-lines", "remove-empty-lines", "shuffle-lines", "trim-whitespace",
  "remove-extra-spaces", "strip-html-tags", "line-numbers", "find-replace",
  "extract-urls", "extract-emails", "extract-hashtags", "extract-mentions", "extract-numbers",
  "markdown-editor", "markdown-preview", "markdown-to-html", "markdown-toc", "markdown-link-extractor",
  "lorem-ipsum", "text-redactor", "social-character-counter", "thread-splitter",
  // Batch 5 — Remaining Developer tools (66)
  "yaml-formatter", "yaml-json", "xml-validator", "json-path", "json-schema", "json-diff",
  "json-to-sql", "sql-insert-generator", "sql-in-clause", "mock-data-generator", "mock-json", "mock-csv",
  "html-formatter", "html-minifier", "css-formatter", "html-playground", "css-playground", "javascript-playground",
  "regex-library", "regex-splitter", "regex-match-extractor", "whitespace-visualizer",
  "ascii-converter", "octal-converter", "unicode-converter", "code-point-converter", "base32-encoder",
  "unicode-inspector", "ascii-table", "hex-viewer", "browser-info", "keyboard-tester",
  "query-string-builder", "query-string-parser", "http-client", "curl-converter", "curl-generator",
  "fetch-generator", "axios-generator", "httpie-generator", "http-headers-reference", "mime-lookup",
  "user-agent", "git-commands", "gitignore-generator", "conventional-commit", "git-branch-name",
  "semver-calculator", "github-url-parser",
  "subnet-calculator", "cidr-splitter", "ip-range-to-cidr", "ipv6-calculator", "ip-converter",
  "clamp-generator", "px-to-rem", "viewport-calculator", "grid-calculator", "golden-ratio",
  "jwt-generator", "totp-generator", "key-pair-generator", "ssh-key-generator", "rsa-key-generator",
  "code-to-image", "og-image-maker",
  // Batch 6 — Remaining Data (6), Files & Security (8), and Utilities (36) = 50 tools
  "csv-chart", "csv-missing", "csv-split-column", "csv-merge-columns", "csv-sort-filter", "csv-formatter",
  "batch-rename", "duplicate-files", "file-compare", "folder-inspector",
  "encrypt-file", "decrypt-file", "encrypt-text", "decrypt-text",
  "scientific-calculator-pro", "scientific-calculator", "ratio-calculator", "proportion-calculator",
  "weighted-average", "factorial-calculator", "exponent-calculator", "logarithm-calculator",
  "modulo-calculator", "quadratic-solver", "fraction-calculator",
  "cagr-calculator", "sip-calculator", "inflation-calculator", "savings-goal", "rule-of-72",
  "unit-price", "tip-calculator", "split-bill", "calorie-calculator",
  "fuel-cost-calculator", "electricity-cost-calculator", "pace-calculator",
  "dpi-calculator", "resolution-calculator",
  "time-calculator", "timezone-converter", "world-clock", "week-number", "relative-time",
  "duration-calculator", "working-days", "add-days", "random-color", "random-name", "qr-scanner",
]);

export const MEDIA_WORKBENCH_SLUGS = new Set([
  // Audio synthesis & generators (6)
  "tone-generator", "noise-generator", "frequency-sweep", "binaural-beats", "dtmf-generator", "metronome",
  // Audio inspection, visualization & DSP (16)
  "audio-inspector", "audio-waveform", "audio-spectrogram", "audio-trimmer", "audio-volume",
  "audio-fade", "audio-speed", "audio-tempo", "audio-pitch", "reverse-audio", "normalize-audio",
  "remove-silence", "stereo-to-mono", "audio-converter", "audio-joiner", "extract-audio",
  // Live browser recorders & webcam photo (4)
  "voice-recorder", "webcam-recorder", "screen-recorder", "webcam-photo",
  // GIF tools (4)
  "gif-maker", "gif-maker-media", "gif-frames", "video-to-gif",
  // Video inspection, frames & Canvas/MediaRecorder processing (11)
  "video-inspector", "video-frames", "video-thumbnails", "video-trim", "video-crop",
  "video-resize", "video-compress", "mute-video", "video-rotate", "video-speed", "video-converter",
]);

export const BUSINESS_WORKBENCH_SLUGS = new Set([
  // Business PDF Document Builders (10)
  "invoice-generator", "receipt-generator", "quote-generator", "bill-generator",
  "expense-report", "packing-slip", "invoice-hours", "purchase-order",
  "proforma-invoice", "credit-note",
  // Business, Finance & Marketing Calculators (13)
  "break-even-calculator", "revenue-calculator", "commission-calculator", "salary-calculator",
  "roi-calculator", "roas-calculator", "conversion-rate", "ctr-calculator",
  "cpm-calculator", "cpc-calculator", "freelance-rate-calculator", "simple-interest",
  "vat-calculator",
  // Business Utilities & Closely Linked Siblings (8)
  "amount-in-words", "number-to-words", "utm-builder", "vcard-qr",
  "barcode-generator", "ean-barcode", "upc-barcode", "signature-extractor",
]);

export const TEXT_ADVANCED_WORKBENCH_SLUGS = new Set([
  "html-to-markdown", "markdown-formatter", "duplicate-word-finder", "repeated-phrase-finder",
  "smart-quotes", "extract-phone-numbers", "markdown-diff",
  "fancy-text-generator", "bold-text-generator", "italic-text-generator", "cursive-text-generator",
  "strikethrough-text", "upside-down-text", "small-caps-text", "bubble-text", "fancy-to-plain-text",
]);

export const DESIGN_STUDIO_WORKBENCH_SLUGS = new Set([
  "font-pairing", "font-inspector", "svg-inspector", "spacing-calculator",
  "text-shadow-generator", "neumorphism-generator", "neo-brutalism-generator",
  "css-button-generator", "css-blob-generator", "css-noise-generator", "responsive-font-calculator",
]);

export const SOCIAL_STUDIO_WORKBENCH_SLUGS = new Set([
  "social-image-maker", "caption-formatter", "instagram-post-image", "instagram-story-image",
  "x-post-image", "x-header-image", "linkedin-post-image", "linkedin-banner-image",
  "youtube-thumbnail-image", "youtube-banner-image", "profile-picture-maker",
  "line-break-formatter", "hashtag-formatter",
]);

export const TESTED_SLUGS = new Set<string>([
  // Batch 7 binary font parser covered by Vitest unit tests + live specimen preview (binary file upload not driven in browser)
  "font-inspector",
]);

export const BLOCKED_TOOLS: Record<string, string> = {};

export const FEATURED_SLUGS = new Set([
  "json-formatter",
  "password-generator",
  "image-compress",
  "pdf-merge",
  "qr-generator",
  "regex-tester",
  "diff-checker",
  "jwt-decoder",
  "color-tools",
  "csv-to-json",
  "screenshot-studio",
  "zip-tool",
]);

export const VERIFIED_SLUGS = new Set([
  // Batch 1 Media tools verified via unit tests + browser verification (41)
  "audio-inspector", "audio-trimmer", "audio-waveform", "audio-spectrogram",
  "audio-volume", "audio-fade", "audio-speed", "audio-tempo", "audio-pitch",
  "reverse-audio", "normalize-audio", "remove-silence", "stereo-to-mono",
  "audio-converter", "audio-joiner", "extract-audio",
  "tone-generator", "noise-generator", "frequency-sweep", "binaural-beats", "dtmf-generator", "metronome",
  "gif-maker", "gif-maker-media", "gif-frames", "video-to-gif",
  "video-inspector", "video-frames", "video-thumbnails", "video-trim", "video-crop",
  "video-resize", "video-compress", "mute-video", "video-rotate", "video-speed", "video-converter",
  "voice-recorder", "webcam-recorder", "screen-recorder", "webcam-photo",
  // Batch 2 Business tools verified via unit tests + browser verification (31)
  "invoice-generator", "receipt-generator", "quote-generator", "bill-generator",
  "expense-report", "packing-slip", "invoice-hours", "purchase-order",
  "proforma-invoice", "credit-note",
  "break-even-calculator", "revenue-calculator", "commission-calculator", "salary-calculator",
  "roi-calculator", "roas-calculator", "conversion-rate", "ctr-calculator",
  "cpm-calculator", "cpc-calculator", "freelance-rate-calculator", "simple-interest",
  "vat-calculator",
  "amount-in-words", "number-to-words", "utm-builder", "vcard-qr",
  "barcode-generator", "ean-barcode", "upc-barcode", "signature-extractor",
  // Batch 3 PDF tools verified via unit tests + headless Chromium browser verification (44)
  "pdf-structure", "pdf-version", "pdf-fonts", "pdf-attachments", "pdf-color-space", "pdf-images",
  "pdf-viewer", "pdf-presentation", "pdf-to-png", "pdf-to-jpg", "pdf-to-webp",
  "pdf-to-images", "pdf-screenshot", "pdf-to-text", "pdf-to-html", "pdf-word-counter", "pdf-compare",
  "pdf-delete-blank", "pdf-extract-odd-even", "pdf-add-date", "pdf-bates", "pdf-flatten",
  "pdf-n-up", "pdf-booklet", "pdf-crop", "pdf-resize", "pdf-margins", "pdf-interleave", "pdf-compress",
  "pdf-redact", "pdf-annotate", "pdf-sign", "pdf-editor", "pdf-studio",
  "text-to-pdf", "markdown-to-pdf", "html-to-pdf", "docx-to-pdf", "pptx-to-pdf", "latex-editor",
  "pdf-protect", "pdf-unlock", "pdf-change-password", "pdf-restrict",
  // Batch 4 Image tools verified via unit tests + headless Chromium browser verification (63)
  "duotone-generator", "posterize-image", "threshold-image", "emboss-image",
  "edge-detection", "photo-to-sketch", "halftone-generator", "pixel-art-maker",
  "colorize-image", "vignette-effect", "film-grain", "blur-image",
  "sharpen-image", "gamma-correction", "hue-shift", "solarize-image",
  "image-color-blindness", "color-blindness-simulator",
  "image-viewer", "image-transform", "image-flip", "batch-rotate", "batch-crop",
  "image-border", "rounded-corners", "circle-crop",
  "browser-mockup", "macos-window-frame", "windows-window-frame", "phone-mockup", "laptop-mockup",
  "image-redact", "image-pixelate", "image-split", "image-combine",
  "contact-sheet", "image-compare", "screenshot-stitch-vertical", "screenshot-stitch-horizontal",
  "avif-to-jpg", "avif-to-png", "bmp-to-png", "gif-to-png", "svg-to-png",
  "favicon-generator", "text-favicon", "image-to-ico", "app-icon-generator", "image-to-base64",
  "remove-background", "remove-white-background", "green-screen-remover",
  "meme-generator", "add-caption", "add-text-to-image",
  "image-to-ascii", "sprite-sheet-generator", "placeholder-image",
  "background-generator", "mesh-gradient-generator", "pattern-generator",
  "noise-texture-generator", "css-pattern-generator",
  // Batch 5 Developer tools verified via Vitest + headless Chromium browser verification (66)
  "yaml-formatter", "yaml-json", "xml-validator", "json-path", "json-schema", "json-diff",
  "json-to-sql", "sql-insert-generator", "sql-in-clause", "mock-data-generator", "mock-json", "mock-csv",
  "html-formatter", "html-minifier", "css-formatter", "html-playground", "css-playground", "javascript-playground",
  "regex-library", "regex-splitter", "regex-match-extractor", "whitespace-visualizer",
  "ascii-converter", "octal-converter", "unicode-converter", "code-point-converter", "base32-encoder",
  "unicode-inspector", "ascii-table", "hex-viewer", "browser-info", "keyboard-tester",
  "query-string-builder", "query-string-parser", "http-client", "curl-converter", "curl-generator",
  "fetch-generator", "axios-generator", "httpie-generator", "http-headers-reference", "mime-lookup",
  "user-agent", "git-commands", "gitignore-generator", "conventional-commit", "git-branch-name",
  "semver-calculator", "github-url-parser",
  "subnet-calculator", "cidr-splitter", "ip-range-to-cidr", "ipv6-calculator", "ip-converter",
  "clamp-generator", "px-to-rem", "viewport-calculator", "grid-calculator", "golden-ratio",
  "jwt-generator", "totp-generator", "key-pair-generator", "ssh-key-generator", "rsa-key-generator",
  "code-to-image", "og-image-maker",
  // Batch 6 Data, Files, Security & Utilities tools verified via Vitest + headless Chromium (50)
  "csv-chart", "csv-missing", "csv-split-column", "csv-merge-columns", "csv-sort-filter", "csv-formatter",
  "batch-rename", "duplicate-files", "file-compare", "folder-inspector",
  "encrypt-file", "decrypt-file", "encrypt-text", "decrypt-text",
  "scientific-calculator-pro", "scientific-calculator", "ratio-calculator", "proportion-calculator",
  "weighted-average", "factorial-calculator", "exponent-calculator", "logarithm-calculator",
  "modulo-calculator", "quadratic-solver", "fraction-calculator",
  "cagr-calculator", "sip-calculator", "inflation-calculator", "savings-goal", "rule-of-72",
  "unit-price", "tip-calculator", "split-bill", "calorie-calculator",
  "fuel-cost-calculator", "electricity-cost-calculator", "pace-calculator",
  "dpi-calculator", "resolution-calculator",
  "time-calculator", "timezone-converter", "world-clock", "week-number", "relative-time",
  "duration-calculator", "working-days", "add-days", "random-color", "random-name", "qr-scanner",
  // Batch 7 Text, Design & Social tools interactively verified in headless Chromium (39)
  "html-to-markdown", "markdown-formatter", "duplicate-word-finder", "repeated-phrase-finder",
  "smart-quotes", "extract-phone-numbers", "markdown-diff",
  "fancy-text-generator", "bold-text-generator", "italic-text-generator", "cursive-text-generator",
  "strikethrough-text", "upside-down-text", "small-caps-text", "bubble-text", "fancy-to-plain-text",
  "font-pairing", "svg-inspector", "spacing-calculator", "text-shadow-generator",
  "neumorphism-generator", "neo-brutalism-generator", "css-button-generator",
  "css-blob-generator", "css-noise-generator", "responsive-font-calculator",
  "social-image-maker", "caption-formatter", "instagram-post-image", "instagram-story-image",
  "x-post-image", "x-header-image", "linkedin-post-image", "linkedin-banner-image",
  "youtube-thumbnail-image", "youtube-banner-image", "profile-picture-maker",
  "line-break-formatter", "hashtag-formatter",
]);

function resolveWorkbench(slug: string): WorkbenchKind {
  if (IMAGE_WORKBENCH_SLUGS.has(slug)) return "image";
  if (PDF_WORKBENCH_SLUGS.has(slug)) return "pdf";
  if (FILE_WORKBENCH_SLUGS.has(slug)) return "file";
  if (DESIGN_WORKBENCH_SLUGS.has(slug)) return "design";
  if (UTILITY_WORKBENCH_SLUGS.has(slug)) return "utility";
  if (DEV_TEXT_WORKBENCH_SLUGS.has(slug)) return "dev-text";
  if (MEDIA_WORKBENCH_SLUGS.has(slug)) return "media";
  if (BUSINESS_WORKBENCH_SLUGS.has(slug)) return "business";
  if (TEXT_ADVANCED_WORKBENCH_SLUGS.has(slug)) return "text-advanced";
  if (DESIGN_STUDIO_WORKBENCH_SLUGS.has(slug)) return "design-studio";
  if (SOCIAL_STUDIO_WORKBENCH_SLUGS.has(slug)) return "social-studio";
  return "none";
}

function resolveStatus(slug: string): ImplementationStatus {
  if (slug in BLOCKED_TOOLS) return "blocked";
  if (VERIFIED_SLUGS.has(slug)) return "verified";
  if (TESTED_SLUGS.has(slug)) return "tested";
  if (resolveWorkbench(slug) !== "none") return "implemented";
  return "not-started";
}

export function isToolReady(tool: Pick<Tool, "implementationStatus">): boolean {
  return (
    tool.implementationStatus === "implemented" ||
    tool.implementationStatus === "tested" ||
    tool.implementationStatus === "verified"
  );
}

const CLEAN_DESCRIPTIONS: Record<string, string> = {
  "screenshot-studio": "Frame screenshots with gradient backgrounds, rounded corners, and window chrome.",
  "image-compress": "Compress PNG, JPEG, and WebP images locally with adjustable quality.",
  "pdf-merge": "Combine multiple PDF files into a single document directly in your browser.",
  "json-formatter": "Format, validate, minify, and sort JSON payloads with instant syntax feedback.",
  "csv-to-json": "Convert RFC-4180 CSV rows into clean, typed JSON arrays.",
  "regex-tester": "Test JavaScript regular expressions live with flags, match indices, and capture groups.",
  "diff-checker": "Compare two text blocks side by side with line-by-line added and removed highlights.",
  "jwt-decoder": "Decode JWT headers, payloads, and expiration timestamps locally without sending tokens.",
  "color-tools": "Convert HEX, RGB, HSL, and CMYK values with live WCAG contrast ratio checks.",
  "zip-tool": "Inspect ZIP archive contents, check sizes, and extract individual files locally.",
  "qr-generator": "Generate high-resolution scannable PNG and SVG QR codes in your browser.",
  "password-generator": "Generate cryptographically strong passwords with entropy scoring and length controls.",
  "markdown-to-pdf": "Convert Markdown with headings, lists, quotes, and code blocks into a styled multi-page PDF locally.",
  "html-to-pdf": "Sanitize and render HTML markup into clean, paginated multi-page PDFs locally in your browser.",
  "latex-editor": "Write LaTeX manuscripts with live preview and compile serif academic PDFs locally in your browser.",
  "macos-window-frame": "Frame screenshots inside a crisp macOS window chrome with traffic lights and customizable gradient backdrops.",
  "favicon-generator": "Generate real multi-size favicon.ico files, PNG icons, Apple touch icons, and PWA manifests locally.",
  "image-to-ico": "Convert PNG, JPG, WebP, or SVG logos into a standards-compliant multi-size Windows .ico binary.",
  "app-icon-generator": "Export every iOS, Android mipmap, and Web launcher icon size from one logo in a single ZIP.",
  "svg-to-png": "Rasterize SVG artwork locally to crisp high-DPI PNG images at any scale or custom width.",
  "remove-background": "Remove solid image backgrounds locally using deterministic color-distance and edge-seeded flood-fill matting.",
  "remove-white-background": "Turn white and near-white backdrops transparent locally, including enclosed counters inside logos and text.",
  "green-screen-remover": "Key out green, blue, or custom chroma-key screens locally with edge feathering and color-spill suppression.",
  "yaml-formatter": "Validate, format, and inspect YAML documents locally with instant JSON conversion.",
  "yaml-json": "Convert bidirectionally between YAML and JSON directly in your browser.",
  "xml-validator": "Verify XML well-formedness locally with exact line/column error reporting and structure stats.",
  "html-formatter": "Beautify HTML documents with clean indentation while preserving preformatted, script, and style blocks.",
  "html-minifier": "Minify HTML markup locally by stripping comments and redundant whitespace while keeping code blocks intact.",
  "csv-chart": "Create bar, line, histogram, scatter, and pie SVG charts directly from CSV data with one-click SVG export.",
  "csv-missing": "Audit CSV datasets locally to count missing cells, blank rows, and per-column completeness percentages.",
  "csv-split-column": "Split any CSV column into multiple columns by delimiter with custom column names.",
  "csv-merge-columns": "Merge multiple CSV columns into a single column with a custom separator.",
  "csv-sort-filter": "Sort CSV tables numerically or alphabetically and filter rows locally by comparison rules.",
  "csv-formatter": "Normalize CSV quoting, trim cell whitespace, and convert delimiters or line endings locally.",
  "encrypt-text": "Encrypt text messages locally using Web Crypto AES-256-GCM and PBKDF2-SHA256 into portable Base64.",
  "decrypt-text": "Decrypt password-protected ALLKIT1 AES-256-GCM Base64 messages entirely in your browser.",
  "encrypt-file": "Encrypt any file locally with authenticated AES-256-GCM and download a portable .enc archive.",
  "decrypt-file": "Decrypt password-protected .enc archives locally and restore the original filename and binary content.",
  "qr-scanner": "Decode QR codes locally from uploaded images, screenshots, or your webcam using pure in-browser jsQR.",
  "scientific-calculator-pro": "Evaluate complex scientific expressions safely with trigonometry, logarithms, powers, factorials, and DEG/RAD modes.",
  "html-to-markdown": "Sanitize HTML markup and convert headings, lists, tables, links, and code blocks into clean Markdown locally.",
  "markdown-formatter": "Normalize Markdown headings, list markers, blockquotes, and blank lines locally with one-click export.",
  "markdown-diff": "Compare two Markdown documents line by line with added/removed highlights and unified diff export.",
  "font-inspector": "Inspect local TTF, OTF, WOFF, and WOFF2 binary font headers, SFNT tables, and live type specimens.",
  "svg-inspector": "Audit SVG viewBox, dimensions, element breakdown, and XSS security hazards locally in your browser.",
  "social-image-maker": "Create pixel-accurate social graphics for Instagram, X, LinkedIn, and YouTube with safe-area guides and PNG/JPG/WebP export.",
  "caption-formatter": "Compose Instagram, LinkedIn, X, and TikTok captions with feed-fold preview, preserved line breaks, and clean hashtags.",
  "instagram-post-image": "Design crisp 1080×1080 square Instagram posts locally with custom backgrounds, typography, and PNG/JPG/WebP export.",
  "instagram-story-image": "Create 1080×1920 Instagram Story and Reels covers with top/bottom UI safe-area guides.",
  "x-post-image": "Create 1600×900 16:9 X / Twitter in-feed images that display cleanly without awkward cropping.",
  "x-header-image": "Design 1500×500 X / Twitter profile headers with a live bottom-left avatar overlap guide.",
  "linkedin-post-image": "Create 1200×627 LinkedIn feed images and article covers directly in your browser.",
  "linkedin-banner-image": "Design 1584×396 LinkedIn profile background banners with a lower-left profile photo overlap guide.",
  "youtube-thumbnail-image": "Build bold 1280×720 YouTube thumbnails with readable typography and a duration badge safe guide.",
  "youtube-banner-image": "Create 2560×1440 YouTube channel art with TV, desktop, and mobile safe-area guides.",
  "profile-picture-maker": "Generate crisp 800×800 square or transparent circular profile avatars from any photo or monogram.",
};

function cleanDisplayName(name: string): string {
  return name
    .replace(/\bJson\b/g, "JSON")
    .replace(/\bPdf\b/g, "PDF")
    .replace(/\bQr\b/g, "QR")
    .replace(/\bJwt\b/g, "JWT")
    .replace(/\bZip\b/g, "ZIP")
    .replace(/\bUrl\b/g, "URL")
    .replace(/\bSql\b/g, "SQL")
    .replace(/\bXml\b/g, "XML")
    .replace(/\bCss\b/g, "CSS")
    .replace(/\bHtml\b/g, "HTML")
    .replace(/\bUuid\b/g, "UUID")
    .replace(/\bCsv\b/g, "CSV")
    .replace(/\bTsv\b/g, "TSV")
    .replace(/\bSvg\b/g, "SVG")
    .replace(/\bBmi\b/g, "BMI")
    .replace(/\bEmi\b/g, "EMI")
    .replace(/\bWav\b/g, "WAV")
    .replace(/\bGif\b/g, "GIF")
    .replace(/\bDtmf\b/g, "DTMF")
    .replace(/\bDocx\b/g, "DOCX")
    .replace(/\bPptx\b/g, "PPTX")
    .replace(/\bPng\b/g, "PNG")
    .replace(/\bJpg\b/g, "JPG")
    .replace(/\bWebp\b/g, "WebP")
    .replace(/\bAvif\b/g, "AVIF")
    .replace(/\bBmp\b/g, "BMP")
    .replace(/\bIco\b/g, "ICO")
    .replace(/\bAscii\b/g, "ASCII")
    .replace(/\bYaml\b/g, "YAML")
    .replace(/\bCidr\b/g, "CIDR")
    .replace(/\bIpv6\b/g, "IPv6")
    .replace(/\bTotp\b/g, "TOTP")
    .replace(/\bSsh\b/g, "SSH")
    .replace(/\bRsa\b/g, "RSA")
    .replace(/\bMime\b/g, "MIME")
    .replace(/\bHttp\b/g, "HTTP")
    .replace(/\bOg\b/g, "OG")
    .replace(/\bCagr\b/g, "CAGR")
    .replace(/\bSip\b/g, "SIP")
    .replace(/\bDpi\b/g, "DPI")
    .replace(/\bTdee\b/g, "TDEE");
}

const RAW_BADGE_PREFIXES = [
  "Audio · Video",
  "Image · Video",
  "Image · SVG",
  "YAML · JSON",
  "YAML",
  "XML",
  "HTML",
  "SVG",
  "Audio",
  "Video",
  "Image",
  "Images",
  "PDF",
  "CSV",
  "JSON",
  "Data",
  "Developer",
  "Text",
  "Design",
  "Files",
  "Utilities",
  "Business",
  "Social",
  "Security",
  "Media",
];

function cleanDescription(slug: string, name: string, rawDesc: string, category: string): string {
  if (CLEAN_DESCRIPTIONS[slug]) return CLEAN_DESCRIPTIONS[slug];
  let cleaned = (rawDesc || "").trim();
  const display = cleanDisplayName(name);

  // Strip scraped badge prefixes like "Audio · Video" or "Video" concatenated before the title
  for (const prefix of RAW_BADGE_PREFIXES) {
    if (cleaned.startsWith(prefix) && cleaned.length > prefix.length) {
      const rest = cleaned.slice(prefix.length);
      if (/^[A-Z]/.test(rest)) {
        cleaned = rest.trim();
        break;
      }
    }
  }

  // Strip duplicated tool title prepended with no separator (e.g. "Audio SpectrogramSee frequencies...")
  if (cleaned.toLowerCase().startsWith(display.toLowerCase())) {
    cleaned = cleaned.slice(display.length).trim();
  } else if (cleaned.toLowerCase().startsWith(name.toLowerCase())) {
    cleaned = cleaned.slice(name.length).trim();
  }

  if (!cleaned || cleaned.toLowerCase() === display.toLowerCase() || /^[A-Z]{2,}[A-Z][a-z]/.test(cleaned)) {
    return `Browser-local ${display.toLowerCase()} utility in ${category}.`;
  }
  return cleaned.endsWith(".") ? cleaned : `${cleaned}.`;
}

type RawTool = Omit<Tool, "workbench" | "blockedReason">;

export const tools: Tool[] = (inventory.uniqueTools as unknown as RawTool[]).map((tool, index) => {
  const workbench = resolveWorkbench(tool.slug);
  const implementationStatus = resolveStatus(tool.slug);
  const name = cleanDisplayName(tool.name);
  return {
    ...tool,
    name,
    description: cleanDescription(tool.slug, name, tool.description, tool.category),
    popularity: 548 - index,
    featured: FEATURED_SLUGS.has(tool.slug),
    workbench,
    implementationStatus,
    blockedReason: BLOCKED_TOOLS[tool.slug],
  };
});

export const categoryEntries: Tool[] = (inventory.categoryEntries as unknown as RawTool[]).map((tool) => {
  const workbench = resolveWorkbench(tool.slug);
  const implementationStatus = resolveStatus(tool.slug);
  const name = cleanDisplayName(tool.name);
  return {
    ...tool,
    name,
    description: cleanDescription(tool.slug, name, tool.description, tool.category),
    featured: FEATURED_SLUGS.has(tool.slug),
    workbench,
    implementationStatus,
    blockedReason: BLOCKED_TOOLS[tool.slug],
  };
});

export const categories: ToolCategoryInfo[] = inventory.categories as ToolCategoryInfo[];

export const getTool = (id: string) => tools.find((tool) => tool.slug === id);

export const readyTools = tools.filter(
  (tool) =>
    tool.implementationStatus === "implemented" ||
    tool.implementationStatus === "tested" ||
    tool.implementationStatus === "verified",
);
