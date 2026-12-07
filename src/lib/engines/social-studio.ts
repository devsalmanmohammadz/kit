// Pure browser-local Social Graphic Presets, Caption Formatter, Line Break Preserver, and Hashtag Engine (Batch 7C).

export interface SocialCanvasPreset {
  slug: string;
  label: string;
  platform: string;
  width: number;
  height: number;
  safeGuideLabel: string;
  safeGuide?: { xPct: number; yPct: number; wPct: number; hPct: number; circle?: boolean };
  defaultTitle: string;
  defaultSubtitle: string;
  defaultBadge: string;
  bgFrom: string;
  bgTo: string;
}

export const SOCIAL_PRESETS: Record<string, SocialCanvasPreset> = {
  "social-image-maker": {
    slug: "social-image-maker",
    label: "Universal Social Graphic (1200×630)",
    platform: "Multi-Platform",
    width: 1200,
    height: 630,
    safeGuideLabel: "Center safe area",
    safeGuide: { xPct: 0.08, yPct: 0.1, wPct: 0.84, hPct: 0.8 },
    defaultTitle: "Launch faster with browser-local tools.",
    defaultSubtitle: "Design crisp social cards with zero uploads or accounts.",
    defaultBadge: "ANNOUNCEMENT",
    bgFrom: "#0f172a",
    bgTo: "#1d4ed8",
  },
  "instagram-post-image": {
    slug: "instagram-post-image",
    label: "Instagram Post (1080×1080)",
    platform: "Instagram",
    width: 1080,
    height: 1080,
    safeGuideLabel: "Grid crop margin",
    safeGuide: { xPct: 0.08, yPct: 0.08, wPct: 0.84, hPct: 0.84 },
    defaultTitle: "5 habits for cleaner design systems",
    defaultSubtitle: "Swipe to read the checklist →",
    defaultBadge: "DESIGN TIPS",
    bgFrom: "#7c3aed",
    bgTo: "#ec4899",
  },
  "instagram-story-image": {
    slug: "instagram-story-image",
    label: "Instagram Story / Reel (1080×1920)",
    platform: "Instagram",
    width: 1080,
    height: 1920,
    safeGuideLabel: "Top/Bottom UI safe zone (250px)",
    safeGuide: { xPct: 0.06, yPct: 0.13, wPct: 0.88, hPct: 0.72 },
    defaultTitle: "New release is live today",
    defaultSubtitle: "Tap the link below to try it in your browser.",
    defaultBadge: "LIVE NOW",
    bgFrom: "#0f172a",
    bgTo: "#6366f1",
  },
  "x-post-image": {
    slug: "x-post-image",
    label: "X / Twitter Post (1600×900)",
    platform: "X / Twitter",
    width: 1600,
    height: 900,
    safeGuideLabel: "Timeline 16:9 safe margin",
    safeGuide: { xPct: 0.06, yPct: 0.08, wPct: 0.88, hPct: 0.84 },
    defaultTitle: "We replaced 14 cloud tabs with one local toolkit.",
    defaultSubtitle: "Zero uploads. Instant execution. 100% private.",
    defaultBadge: "THREAD",
    bgFrom: "#09090b",
    bgTo: "#27272a",
  },
  "x-header-image": {
    slug: "x-header-image",
    label: "X / Twitter Header (1500×500)",
    platform: "X / Twitter",
    width: 1500,
    height: 500,
    safeGuideLabel: "Bottom-left avatar overlap zone",
    safeGuide: { xPct: 0.03, yPct: 0.56, wPct: 0.14, hPct: 0.42, circle: true },
    defaultTitle: "Building privacy-first tools for the open web",
    defaultSubtitle: "Engineering notes · Releases · Tutorials",
    defaultBadge: "@ALLKIT",
    bgFrom: "#111827",
    bgTo: "#0284c7",
  },
  "linkedin-post-image": {
    slug: "linkedin-post-image",
    label: "LinkedIn Post (1200×627)",
    platform: "LinkedIn",
    width: 1200,
    height: 627,
    safeGuideLabel: "Feed card margin",
    safeGuide: { xPct: 0.07, yPct: 0.1, wPct: 0.86, hPct: 0.8 },
    defaultTitle: "What we learned auditing 548 browser utilities",
    defaultSubtitle: "Architecture, Web Crypto, Canvas, and zero-cost performance.",
    defaultBadge: "ENGINEERING REPORT",
    bgFrom: "#0a66c2",
    bgTo: "#0f172a",
  },
  "linkedin-banner-image": {
    slug: "linkedin-banner-image",
    label: "LinkedIn Banner (1584×396)",
    platform: "LinkedIn",
    width: 1584,
    height: 396,
    safeGuideLabel: "Lower-left profile photo overlap",
    safeGuide: { xPct: 0.04, yPct: 0.42, wPct: 0.14, hPct: 0.55, circle: true },
    defaultTitle: "Product Engineering & Design Systems",
    defaultSubtitle: "Helping teams ship faster, accessible web apps",
    defaultBadge: "PORTFOLIO",
    bgFrom: "#0f172a",
    bgTo: "#0f766e",
  },
  "youtube-thumbnail-image": {
    slug: "youtube-thumbnail-image",
    label: "YouTube Thumbnail (1280×720)",
    platform: "YouTube",
    width: 1280,
    height: 720,
    safeGuideLabel: "Bottom-right duration timestamp zone",
    safeGuide: { xPct: 0.82, yPct: 0.84, wPct: 0.15, hPct: 0.11 },
    defaultTitle: "STOP UPLOADING YOUR FILES",
    defaultSubtitle: "Run everything locally in 60 seconds",
    defaultBadge: "FULL GUIDE",
    bgFrom: "#991b1b",
    bgTo: "#18181b",
  },
  "youtube-banner-image": {
    slug: "youtube-banner-image",
    label: "YouTube Channel Art (2560×1440)",
    platform: "YouTube",
    width: 2560,
    height: 1440,
    safeGuideLabel: "Mobile & Desktop safe band (1546×423)",
    safeGuide: { xPct: (2560 - 1546) / 2 / 2560, yPct: (1440 - 423) / 2 / 1440, wPct: 1546 / 2560, hPct: 423 / 1440 },
    defaultTitle: "ALLKIT STUDIO",
    defaultSubtitle: "Weekly tutorials on web engineering & creative workflows",
    defaultBadge: "NEW VIDEOS EVERY WEEK",
    bgFrom: "#18181b",
    bgTo: "#dc2626",
  },
  "profile-picture-maker": {
    slug: "profile-picture-maker",
    label: "Profile Picture Avatar (800×800)",
    platform: "All Platforms",
    width: 800,
    height: 800,
    safeGuideLabel: "Circular avatar crop ring",
    safeGuide: { xPct: 0.04, yPct: 0.04, wPct: 0.92, hPct: 0.92, circle: true },
    defaultTitle: "AK",
    defaultSubtitle: "",
    defaultBadge: "",
    bgFrom: "#2563eb",
    bgTo: "#7c3aed",
  },
};

// ============================================================================
// Social Text Engines: Caption Formatter, Line Break Preserver, Hashtag Formatter
// ============================================================================

export const PLATFORM_LIMITS: Record<string, { name: string; maxChars: number; foldChars: number; maxHashtags: number }> = {
  instagram: { name: "Instagram", maxChars: 2200, foldChars: 125, maxHashtags: 30 },
  linkedin: { name: "LinkedIn", maxChars: 3000, foldChars: 140, maxHashtags: 5 },
  x: { name: "X / Twitter", maxChars: 280, foldChars: 280, maxHashtags: 3 },
  tiktok: { name: "TikTok", maxChars: 2200, foldChars: 100, maxHashtags: 8 },
};

export function formatLineBreaks(
  text: string,
  strategy: "braille-blank" | "dot-spacer" | "clean-newlines" = "braille-blank",
): { output: string; preservedBreaks: number; lineCount: number } {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  let preservedBreaks = 0;

  const formattedLines = lines.map((line) => {
    const trimmedRight = line.replace(/[ \t]+$/, "");
    if (trimmedRight.trim() === "") {
      preservedBreaks++;
      if (strategy === "braille-blank") return "\u2800";
      if (strategy === "dot-spacer") return "·";
      return "";
    }
    return trimmedRight;
  });

  return {
    output: formattedLines.join("\n"),
    preservedBreaks,
    lineCount: formattedLines.length,
  };
}

export function formatHashtags(
  rawInput: string,
  options: { style?: "camel" | "lower" | "upper"; maxCount?: number; separator?: "space" | "newline" } = {},
): { output: string; tags: string[]; duplicatesRemoved: number } {
  const style = options.style ?? "camel";
  const sep = options.separator === "newline" ? "\n" : " ";

  const chunks = rawInput
    .replace(/\r\n/g, "\n")
    .split(/[\n,;]+/)
    .flatMap((part) => (part.includes("#") ? part.split(/\s+/) : [part]))
    .map((s) => s.replace(/^#+/, "").trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const tags: string[] = [];
  let duplicatesRemoved = 0;

  for (const chunk of chunks) {
    const words = chunk.match(/[A-Za-z0-9]+/g);
    if (!words || words.length === 0) continue;
    let body = "";
    if (style === "lower") {
      body = words.map((w) => w.toLowerCase()).join("");
    } else if (style === "upper") {
      body = words.map((w) => w.toUpperCase()).join("");
    } else {
      body = words.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join("");
    }
    const key = body.toLowerCase();
    if (seen.has(key)) {
      duplicatesRemoved++;
      continue;
    }
    seen.add(key);
    tags.push(`#${body}`);
  }

  const limited = options.maxCount && options.maxCount > 0 ? tags.slice(0, options.maxCount) : tags;
  return { output: limited.join(sep), tags: limited, duplicatesRemoved };
}

export function formatSocialCaption(opts: {
  hook: string;
  body: string;
  cta: string;
  hashtagsRaw: string;
  platform: keyof typeof PLATFORM_LIMITS;
  preserveBlankLines: boolean;
  hashtagStyle: "camel" | "lower" | "upper";
}) {
  const limit = PLATFORM_LIMITS[opts.platform] ?? PLATFORM_LIMITS.instagram;
  const spacer = opts.preserveBlankLines ? "\u2800" : "";
  const sections: string[] = [];
  if (opts.hook.trim()) sections.push(opts.hook.trim());
  if (opts.body.trim()) {
    const bodyFixed = opts.preserveBlankLines ? formatLineBreaks(opts.body.trim(), "braille-blank").output : opts.body.trim();
    sections.push(bodyFixed);
  }
  if (opts.cta.trim()) sections.push(opts.cta.trim());

  const tags = formatHashtags(opts.hashtagsRaw, { style: opts.hashtagStyle, maxCount: limit.maxHashtags });
  if (tags.output) sections.push(tags.output);

  const output = sections.join(spacer ? `\n${spacer}\n` : "\n\n");
  const chars = output.length;
  return {
    output,
    chars,
    maxChars: limit.maxChars,
    overLimit: chars > limit.maxChars,
    hookPreview: output.slice(0, limit.foldChars),
    isTruncatedAtFold: chars > limit.foldChars,
    hashtagCount: tags.tags.length,
  };
}
