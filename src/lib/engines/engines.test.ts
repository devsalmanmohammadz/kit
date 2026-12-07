import { describe, expect, it } from "vitest";
import {
  formatJson,
  minifyJson,
  validateJson,
  sortJsonKeys,
  flattenJson,
  unflattenJson,
  escapeJsonString,
  unescapeJsonString,
  jsonToTypeScript,
  encodeBase64,
  decodeBase64,
  encodeUrl,
  decodeUrl,
  parseUrl,
  cleanUrl,
  encodeHtmlEntities,
  decodeHtmlEntities,
  encodeHex,
  decodeHex,
  textToBinary,
  binaryToText,
  rot13,
  convertMorse,
  decodeJwt,
  testRegex,
  computeLineDiff,
  convertTimestamp,
  parseColor,
  contrastRatio,
  generatePasswords,
  generatePassphrase,
  generateNanoIds,
  digestText,
  convertIdentifierCase,
  calculateChmod,
  explainCron,
  formatSql,
  minifySql,
  formatXml,
  minifyCss,
  convertNumberBase,
  parseSemver,
} from "./developer";
import {
  parseDelimited,
  csvToJson,
  jsonToCsv,
  convertCsvDelimiter,
  analyzeCsv,
  cleanCsv,
  csvToSql,
  computeStatistics,
} from "./data";
import {
  analyzeText,
  removeDuplicateLines,
  sortLines,
  reverseLines,
  removeEmptyLines,
  stripHtmlTags,
  findAndReplace,
  extractPattern,
  markdownToSafeHtml,
  extractMarkdownToc,
  redactText,
  splitSocialThread,
} from "./text";
import {
  convertUnit,
  calculatePercentage,
  calculatePercentageChange,
  calculateBmi,
  calculateDiscount,
  calculateCompoundInterest,
  calculateLoanEmi,
  calculateProfitMargin,
  calculateAge,
  calculateDateDifference,
  checkPrime,
  computeGcdLcm,
  toRomanNumeral,
  fromRomanNumeral,
  calculateAspectRatio,
  formatWifiQrPayload,
} from "./utilities";
import { optimizeSvg, generatePalette, generateTypeScale } from "./design";

describe("Developer & Security engines", () => {
  it("formats, minifies, validates, sorts, flattens, and converts JSON", () => {
    expect(formatJson('{"b":1,"a":2}').output).toContain('"b": 1');
    expect(formatJson("{invalid}").error).toMatch(/Invalid JSON/);
    expect(minifyJson('{\n  "a": 1\n}').output).toBe('{"a":1}');
    expect(validateJson('{"ok":true}').meta?.Status).toBe("Valid");
    expect(sortJsonKeys('{"z":1,"a":2}').output).toBe('{\n  "a": 2,\n  "z": 1\n}');
    expect(JSON.parse(flattenJson('{"user":{"name":"Ada"}}').output)).toEqual({ "user.name": "Ada" });
    expect(JSON.parse(unflattenJson('{"user.name":"Ada"}').output)).toEqual({ user: { name: "Ada" } });
    expect(unescapeJsonString(escapeJsonString('hi "allkit"\nline2').output).output).toBe('hi "allkit"\nline2');
    expect(jsonToTypeScript('{"id":1,"active":true}').output).toContain("id: number;");
  });

  it("handles UTF-8 Base64, URL, HTML, Hex, Binary, ROT13, and Morse", () => {
    const b64 = encodeBase64("Hello 🌍 ALLKIT");
    expect(decodeBase64(b64.output).output).toBe("Hello 🌍 ALLKIT");
    expect(decodeBase64("%%%invalid%%%").error).toBeTruthy();

    expect(decodeUrl(encodeUrl("a b&c=1").output).output).toBe("a b&c=1");
    expect(parseUrl("https://allkit.dev/tools?cat=dev#top").meta?.Host).toBe("allkit.dev");
    expect(cleanUrl("https://example.com/?id=42&utm_source=x&fbclid=abc").output).toBe("https://example.com/?id=42");

    expect(decodeHtmlEntities(encodeHtmlEntities('<div class="a">&</div>').output).output).toBe('<div class="a">&</div>');
    expect(decodeHex(encodeHex("ALLKIT").output).output).toBe("ALLKIT");
    expect(binaryToText(textToBinary("Hi").output).output).toBe("Hi");
    expect(rot13(rot13("Secret123").output).output).toBe("Secret123");
    expect(convertMorse(convertMorse("SOS", "encode").output, "decode").output).toBe("SOS");
  });

  it("decodes JWTs, runs regex with error handling, and computes LCS diffs", () => {
    // Standard unsigned sample JWT: {"alg":"HS256","typ":"JWT"}.{"sub":"123","name":"Ada","exp":4102444800}.sig
    const token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMiLCJuYW1lIjoiQWRhIiwiZXhwIjo0MTAyNDQ0ODAwfQ.sig";
    const decoded = decodeJwt(token);
    expect(decoded.error).toBeUndefined();
    expect(decoded.data?.payload.name).toBe("Ada");
    expect(decoded.data?.isExpired).toBe(false);
    expect(decodeJwt("not-a-jwt").error).toBeTruthy();

    const regexOk = testRegex("(\\w+)@(\\w+\\.\\w+)", "g", "Contact a@b.com and c@d.org");
    expect(regexOk.matches).toHaveLength(2);
    expect(regexOk.matches[0].groups).toEqual(["a", "b.com"]);
    expect(testRegex("[unclosed", "g", "abc").error).toBeTruthy();

    const diff = computeLineDiff("a\nb\nc", "a\nx\nc\nd");
    expect(diff.unchanged).toBe(2);
    expect(diff.removed).toBe(1);
    expect(diff.added).toBe(2);
  });

  it("handles timestamps, colors, WCAG contrast, passwords, hashes, chmod, cron, SQL, XML, CSS, and SemVer", async () => {
    expect(convertTimestamp("1700000000").output).toContain("2023-11-14T22:13:20.000Z");
    expect(convertTimestamp("not-a-date").error).toBeTruthy();

    const col = parseColor("#2563EB");
    expect(col.color?.cssRgb).toBe("rgb(37, 99, 235)");
    const contrast = contrastRatio("#000000", "#FFFFFF");
    expect(contrast.ratio).toBe(21);
    expect(contrast.aaaNormal).toBe(true);

    const pw = generatePasswords({ length: 24, upper: true, lower: true, numbers: true, symbols: true, count: 3 });
    expect(pw.passwords).toHaveLength(3);
    expect(pw.passwords[0]).toHaveLength(24);
    expect(pw.strength).toBe("Very strong");
    expect(generatePassphrase(4, "-").split("-")).toHaveLength(4);
    expect(generateNanoIds(2, 16)[0]).toHaveLength(16);

    const sha256 = await digestText("hello", "SHA-256");
    expect(sha256).toBe("2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824");

    expect(convertIdentifierCase("hello world_example", "camel-case").output).toBe("helloWorldExample");
    expect(convertIdentifierCase("helloWorld", "snake-case").output).toBe("hello_world");
    expect(calculateChmod({
      owner: { r: true, w: true, x: true },
      group: { r: true, w: false, x: true },
      public: { r: true, w: false, x: true },
    }).octal).toBe("755");
    expect(explainCron("*/15 * * * *").output).toContain("every 15 minutes");
    expect(formatSql("select id, name from users where active = 1").output).toContain("SELECT");
    expect(minifySql("SELECT * -- comment\nFROM t").output).toBe("SELECT * FROM t");
    expect(formatXml("<a><b>1</b></a>").output).toContain("  <b>1</b>");
    expect(minifyCss("body { color: red; /* c */ }").output).toBe("body{color:red}");
    expect(convertNumberBase("255", 10).output).toContain("Hexadecimal (16): FF");
    expect(parseSemver("1.2.3-rc.1").output).toContain('"nextMinor": "1.3.0"');
  });
});

describe("Data & CSV engines", () => {
  it("parses RFC-4180 CSV with quoted commas and converts CSV <-> JSON <-> SQL", () => {
    const csv = 'name,city,score\n"Doe, Jane","Austin, TX",98\nBob,Denver,84';
    const parsed = parseDelimited(csv);
    expect(parsed[1][0]).toBe("Doe, Jane");

    const jsonRes = csvToJson(csv);
    const items = JSON.parse(jsonRes.output);
    expect(items[0]).toEqual({ name: "Doe, Jane", city: "Austin, TX", score: 98 });

    const backToCsv = jsonToCsv(jsonRes.output);
    expect(backToCsv.output).toContain('"Doe, Jane"');

    expect(convertCsvDelimiter("a,b\n1,2", ",", "\t").output).toBe("a\tb\n1\t2");
    expect(analyzeCsv("a,b\n1,2\n3,4").meta?.Rows).toBe(2);
    expect(cleanCsv("a,b\n1,2\n1,2\n,").meta?.OutputRows).toBe(1);
    expect(csvToSql("name,age\nAda,30", "users").output).toBe("INSERT INTO users (name, age) VALUES ('Ada', 30);");
  });

  it("computes descriptive statistics accurately", () => {
    const res = computeStatistics("10, 20, 30, 40, 50");
    expect(res.meta?.Mean).toBe("30.00");
    expect(res.meta?.Median).toBe("30.00");
    expect(computeStatistics("abc").error).toBeTruthy();
  });
});

describe("Text & Markdown engines", () => {
  it("analyzes, cleans, sorts, deduplicates, extracts, redacts, and safely renders Markdown", () => {
    const metrics = analyzeText("Hello world. Second sentence!\n\nNew paragraph.");
    expect(metrics.words).toBe(6);
    expect(metrics.sentences).toBe(3);
    expect(metrics.paragraphs).toBe(2);

    expect(removeDuplicateLines("a\nb\na").output).toBe("a\nb");
    expect(sortLines("c\na\nb", "asc").output).toBe("a\nb\nc");
    expect(reverseLines("1\n2\n3", "lines").output).toBe("3\n2\n1");
    expect(removeEmptyLines("a\n\n  \nb").output).toBe("a\nb");
    expect(stripHtmlTags("<p>Hello <b>World</b></p><script>alert(1)</script>").output).toBe("Hello World");
    expect(findAndReplace("foo bar foo", "foo", "baz").output).toBe("baz bar baz");
    expect(extractPattern("Reach test@example.com or https://allkit.dev", "emails").output).toBe("test@example.com");

    const html = markdownToSafeHtml("# Title\n\n<script>alert(1)</script>\n\n**Bold**");
    expect(html).toContain("<h1>Title</h1>");
    expect(html).toContain("<strong>Bold</strong>");
    expect(html).not.toContain("<script>");

    expect(extractMarkdownToc("# Intro\n## Setup").output).toContain("- [Intro](#intro)");
    expect(redactText("Email me at jane@acme.com").output).toBe("Email me at [REDACTED EMAIL]");
    expect(splitSocialThread("word ".repeat(80), 120).meta?.Posts).toBeGreaterThan(2);
  });
});

describe("Utilities & Design engines", () => {
  it("converts units and runs math, finance, date, and WiFi QR calculations", () => {
    expect(convertUnit("temperature", 100, "c", "f").value).toBeCloseTo(212, 4);
    expect(convertUnit("length", 1, "km", "m").value).toBe(1000);
    expect(convertUnit("bytes", 1, "gb", "mb").value).toBe(1024);

    expect(calculatePercentage(25, 200).summary).toBe("12.50%");
    expect(calculatePercentageChange(100, 125).summary).toBe("+25.00%");
    expect(calculateBmi(180, 72).summary).toContain("22.2");
    expect(calculateDiscount(200, 15).summary).toBe("170.00");
    expect(calculateCompoundInterest(1000, 10, 2, 1).summary).toBe("1210.00");
    expect(Number(calculateLoanEmi(100000, 0, 10).details[0].value)).toBeCloseTo(833.33, 1);
    expect(calculateProfitMargin(60, 100).summary).toBe("40.00% margin");
    expect(calculateAge("2000-01-01", new Date("2026-01-01T00:00:00")).summary).toContain("26 years");
    expect(calculateDateDifference("2026-01-01", "2026-01-11").summary).toBe("10 days");
    expect(checkPrime(97).summary).toBe("97 is prime");
    expect(computeGcdLcm(12, 18).summary).toBe("GCD: 6 · LCM: 36");
    expect(toRomanNumeral(2026).output).toBe("MMXXVI");
    expect(fromRomanNumeral("MMXXVI").output).toBe("2026");
    expect(calculateAspectRatio(1920, 1080).summary).toBe("16:9");
    expect(formatWifiQrPayload("HomeNet", "secret", "WPA")).toBe("WIFI:T:WPA;S:HomeNet;P:secret;H:false;;");
  });

  it("optimizes SVG, generates color palettes, and builds type scales", () => {
    const svg = '<?xml version="1.0"?><!-- comment --><svg viewBox="0 0 24 24">   <circle cx="12" cy="12" r="10" /> </svg>';
    const opt = optimizeSvg(svg);
    expect(opt.error).toBeUndefined();
    expect(opt.optimizedBytes).toBeLessThan(opt.originalBytes);
    expect(generatePalette("#2563EB", "triadic").colors).toHaveLength(5);
    expect(generateTypeScale(16, 1.25).find((s) => s.step === "base")?.px).toBe(16);
  });
});
