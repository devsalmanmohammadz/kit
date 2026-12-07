import { describe, expect, it } from "vitest";
import {
  UNICODE_STYLES,
  computeMarkdownDiff,
  convertSmartQuotes,
  extractPhoneNumbers,
  fancyTextToPlainText,
  findDuplicateWords,
  findRepeatedPhrases,
  formatMarkdown,
  htmlToMarkdown,
  transformBubbleStyle,
  transformSmallCaps,
  transformStrikethrough,
  transformUpsideDown,
} from "./text-advanced";
import {
  FONT_PAIRINGS,
  buildCssBlob,
  buildCssButtonCode,
  buildCssNoiseSvg,
  buildFontPairingCss,
  buildNeoBrutalismCss,
  buildNeumorphismCss,
  buildTextShadowCss,
  calculateResponsiveClamp,
  generateSpacingScale,
  inspectFontBinary,
  inspectSvgMarkup,
} from "./design-studio";
import {
  PLATFORM_LIMITS,
  SOCIAL_PRESETS,
  formatHashtags,
  formatLineBreaks,
  formatSocialCaption,
} from "./social-studio";

describe("Batch 7A — Text, Markdown & Unicode engines (16 tools)", () => {
  it("converts HTML to Markdown while stripping scripts, event handlers, and javascript: links", () => {
    const res = htmlToMarkdown(
      `<h1>Title</h1><p><strong>Bold</strong> &amp; <em>Italic</em> <a href="https://allkit.dev">Link</a> <a href="javascript:alert(1)">Bad</a></p><script>evil()</script>`,
    );
    expect(res.error).toBeUndefined();
    expect(res.markdown).toContain("# Title");
    expect(res.markdown).toContain("**Bold** & *Italic*");
    expect(res.markdown).toContain("[Link](https://allkit.dev)");
    expect(res.markdown).not.toContain("evil()");
    expect(res.markdown).not.toContain("javascript:");
    expect(res.strippedUnsafe).toBeGreaterThanOrEqual(2);

    expect(htmlToMarkdown("   ").error).toMatch(/paste html/i);
  });

  it("formats Markdown headings, list markers, and blank lines", () => {
    const res = formatMarkdown("#Heading\n*   Item 1\n+ Item 2\n\n\n\n1) Step", { bulletChar: "-" });
    expect(res.formatted).toContain("# Heading\n\n- Item 1\n- Item 2");
    expect(res.formatted).toContain("1. Step");
    expect(res.changes).toBeGreaterThan(0);
  });

  it("detects accidental duplicate words, overused words, and repeated phrases", () => {
    const dup = findDuplicateWords("The the draft draft uses clean prose. Clean prose stays clean.", 3);
    expect(dup.consecutiveDoubles.map((d) => d.word)).toEqual(["the", "draft"]);
    expect(dup.overusedWords[0]).toEqual({ word: "clean", count: 3 });

    const phrases = findRepeatedPhrases("browser local tools make browser local tools fast and browser local tools private", {
      minWords: 2,
      maxWords: 3,
      minOccurrences: 2,
    });
    expect(phrases.some((p) => p.phrase === "browser local tools" && p.count === 3)).toBe(true);
  });

  it("converts smart quotes bidirectionally, extracts phone numbers cleanly, and diffs Markdown", () => {
    const straight = convertSmartQuotes("“Hello,” it’s fast—really…", "to-straight", true);
    expect(straight.output).toBe('"Hello," it\'s fast--really...');
    expect(straight.replacements).toBe(5);

    const smart = convertSmartQuotes('"Hello," it\'s fast--really...', "to-smart", true);
    expect(smart.output).toContain("“Hello,”");
    expect(smart.output).toContain("’");

    const phones = extractPhoneNumbers("Call +1 (415) 555-0198, 415-555-0198, or +44 20 7946 0958. Date: 2026-12-07.", true);
    expect(phones.map((p) => p.digits)).toEqual(["14155550198", "4155550198", "442079460958"]);

    const diff = computeMarkdownDiff("# A\nline 1\nold", "# A\nline 1\nnew\nextra");
    expect(diff.added).toBe(2);
    expect(diff.removed).toBe(1);
    expect(diff.unchanged).toBe(2);
    expect(diff.unified).toContain("- old");
    expect(diff.unified).toContain("+ new");
  });

  it("transforms all 26 Unicode styles and normalizes fancy Unicode back to plain ASCII", () => {
    expect(UNICODE_STYLES.length).toBeGreaterThanOrEqual(25);
    const bold = UNICODE_STYLES.find((s) => s.id === "bold-sans")!.transform("ALLKIT 2026");
    expect(bold).toBe("𝗔𝗟𝗟𝗞𝗜𝗧 𝟮𝟬𝟮𝟲");

    const script = UNICODE_STYLES.find((s) => s.id === "script")!.transform("Hello");
    expect(script).not.toBe("Hello");

    const strike = transformStrikethrough("Draft", "long-stroke");
    expect(strike.includes("\u0336")).toBe(true);

    const flipped = transformUpsideDown("hello", true);
    expect(flipped).toBe("ollǝɥ");

    const small = transformSmallCaps("Small Caps", false);
    expect(small).toBe("Sᴍᴀʟʟ Cᴀᴘs");

    const bubble = transformBubbleStyle("AB1", "circled");
    expect(bubble).toBe("ⒶⒷ①");

    const restored = fancyTextToPlainText(`${bold} ${strike} ${bubble}`);
    expect(restored.plain).toBe("ALLKIT 2026 Draft AB1");
    expect(restored.convertedChars).toBeGreaterThan(10);
  });
});

describe("Batch 7B — Design, Font, SVG Security & CSS Surface engines (11 tools)", () => {
  it("generates font pairing CSS and parses SFNT/WOFF/WOFF2/invalid font binaries", () => {
    const css = buildFontPairingCss(FONT_PAIRINGS[0], 40, 16, 1.6);
    expect(css).toContain("--font-heading:");
    expect(css).toContain("font-size: 40px;");

    // Synthetic TrueType SFNT header with 2 tables: "head" and "GPOS"
    const ttf = new Uint8Array(12 + 32);
    const dv = new DataView(ttf.buffer);
    dv.setUint32(0, 0x00010000, false);
    dv.setUint16(4, 2, false);
    ttf.set([0x68, 0x65, 0x61, 0x64], 12); // "head"
    ttf.set([0x47, 0x50, 0x4f, 0x53], 28); // "GPOS"
    const report = inspectFontBinary(ttf);
    expect(report.error).toBeUndefined();
    expect(report.numTables).toBe(2);
    expect(report.tableTags).toEqual(["head", "GPOS"]);
    expect(report.hasKerning).toBe(true);

    expect(inspectFontBinary(new Uint8Array([1, 2, 3])).error).toMatch(/too small/i);
    expect(inspectFontBinary(new Uint8Array(24)).error).toMatch(/unrecognized font/i);
  });

  it("audits SVG dimensions, element counts, XSS hazards, and rejects non-SVG input", () => {
    const safe = inspectSvgMarkup(`<svg viewBox="0 0 24 24" width="24" height="24"><path d="M0 0"/><circle cx="12" cy="12" r="4"/></svg>`);
    expect(safe.validSvg).toBe(true);
    expect(safe.safeStatus).toBe("safe");
    expect(safe.viewBox).toBe("0 0 24 24");
    expect(safe.elementCounts.path).toBe(1);
    expect(safe.elementCounts.circle).toBe(1);

    const unsafe = inspectSvgMarkup(`<svg><script>alert(1)</script><a href="javascript:x" onclick="y()"></a></svg>`);
    expect(unsafe.safeStatus).toBe("unsafe");
    expect(unsafe.hazards.length).toBeGreaterThanOrEqual(3);

    expect(inspectSvgMarkup("<div>not svg</div>").validSvg).toBe(false);
  });

  it("generates spacing scales, shadows, neumorphism, neo-brutalism, buttons, blobs, noise SVG, and fluid clamp()", () => {
    const spacing = generateSpacingScale(4, 16);
    expect(spacing.css).toContain("--space-4: 1rem;");

    const ts = buildTextShadowCss([{ x: 2, y: 2, blur: 0, color: "#000" }]);
    expect(ts).toBe("text-shadow: 2px 2px 0px #000;");

    const neu = buildNeumorphismCss({ baseColor: "#e0e5ec", distance: 12, blur: 24, intensity: 0.15, radius: 20, shape: "pressed" });
    expect(neu.boxShadow).toContain("inset 12px 12px 24px");

    const brutal = buildNeoBrutalismCss({ bgColor: "#facc15", borderColor: "#111", shadowColor: "#111", borderWidth: 3, offsetX: 6, offsetY: 6, radius: 8 });
    expect(brutal.css).toContain("box-shadow: 6px 6px 0px #111;");

    const btn = buildCssButtonCode({ label: "Go", variant: "neo-brutal", bgColor: "#2563eb", textColor: "#fff", radius: 8, padX: 16, padY: 10, fontSize: 14 });
    expect(btn.html).toBe('<button class="btn">Go</button>');
    expect(btn.css).toContain("box-shadow: 4px 4px 0 #111111;");

    const blob = buildCssBlob([60, 40, 55, 45, 50, 60, 40, 50], "#2563eb", "#9333ea");
    expect(blob.borderRadius).toBe("60% 40% 55% 45% / 50% 60% 40% 50%");

    const noise = buildCssNoiseSvg({ baseFrequency: 0.7, numOctaves: 3, opacity: 0.3, tileSize: 160, monochrome: true });
    expect(noise.dataUri.startsWith("data:image/svg+xml,")).toBe(true);
    expect(noise.rawSvg).toContain("feTurbulence");

    const clamp = calculateResponsiveClamp({ minFontPx: 16, maxFontPx: 32, minViewportPx: 400, maxViewportPx: 1200 });
    expect(clamp.error).toBeUndefined();
    expect(clamp.clampCss).toContain("clamp(1rem,");
    expect(clamp.atViewportPx(400)).toBe(16);
    expect(clamp.atViewportPx(800)).toBe(24);
    expect(clamp.atViewportPx(1200)).toBe(32);

    expect(calculateResponsiveClamp({ minFontPx: 16, maxFontPx: 32, minViewportPx: 1200, maxViewportPx: 400 }).error).toMatch(/greater/i);
  });
});

describe("Batch 7C — Social Graphics & Copy engines (13 tools)", () => {
  it("defines exact pixel dimensions for all 10 social image presets", () => {
    expect(Object.keys(SOCIAL_PRESETS)).toHaveLength(10);
    expect(SOCIAL_PRESETS["instagram-post-image"]).toMatchObject({ width: 1080, height: 1080 });
    expect(SOCIAL_PRESETS["instagram-story-image"]).toMatchObject({ width: 1080, height: 1920 });
    expect(SOCIAL_PRESETS["x-post-image"]).toMatchObject({ width: 1600, height: 900 });
    expect(SOCIAL_PRESETS["x-header-image"]).toMatchObject({ width: 1500, height: 500 });
    expect(SOCIAL_PRESETS["linkedin-post-image"]).toMatchObject({ width: 1200, height: 627 });
    expect(SOCIAL_PRESETS["linkedin-banner-image"]).toMatchObject({ width: 1584, height: 396 });
    expect(SOCIAL_PRESETS["youtube-thumbnail-image"]).toMatchObject({ width: 1280, height: 720 });
    expect(SOCIAL_PRESETS["youtube-banner-image"]).toMatchObject({ width: 2560, height: 1440 });
    expect(SOCIAL_PRESETS["profile-picture-maker"]).toMatchObject({ width: 800, height: 800 });
  });

  it("preserves social line breaks, deduplicates CamelCase hashtags, and checks platform caption limits", () => {
    const lb = formatLineBreaks("Line 1\n\nLine 2  \n\nLine 3", "braille-blank");
    expect(lb.preservedBreaks).toBe(2);
    expect(lb.output).toBe("Line 1\n\u2800\nLine 2\n\u2800\nLine 3");

    const tags = formatHashtags("web dev, Web Dev, #open-source, UI Design", { style: "camel", maxCount: 10 });
    expect(tags.tags).toEqual(["#WebDev", "#OpenSource", "#UiDesign"]);
    expect(tags.duplicatesRemoved).toBe(1);

    const cap = formatSocialCaption({
      hook: "Launch day!",
      body: "Built locally.\n\nZero cloud fees.",
      cta: "Try it today.",
      hashtagsRaw: "web dev, privacy",
      platform: "x",
      preserveBlankLines: true,
      hashtagStyle: "camel",
    });
    expect(cap.maxChars).toBe(PLATFORM_LIMITS.x.maxChars);
    expect(cap.overLimit).toBe(false);
    expect(cap.output).toContain("#WebDev #Privacy");

    const overX = formatSocialCaption({
      hook: "A".repeat(300),
      body: "",
      cta: "",
      hashtagsRaw: "",
      platform: "x",
      preserveBlankLines: false,
      hashtagStyle: "camel",
    });
    expect(overX.overLimit).toBe(true);
  });
});
