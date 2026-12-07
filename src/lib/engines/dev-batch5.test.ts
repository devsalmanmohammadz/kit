import { describe, expect, it } from "vitest";
import {
  buildSqlInClause,
  diffJsonStrings,
  evaluateJsonPath,
  formatYaml,
  generateMockRecords,
  inferJsonSchema,
  jsonToSqlInserts,
  jsonToYaml,
  mockRecordsToCsv,
  parseYaml,
  validateXml,
  yamlToJson,
} from "./dev-data";
import {
  asciiCodesToText,
  buildConventionalCommit,
  buildQueryString,
  bumpSemver,
  codePointsToText,
  compareSemver,
  decodeBase32,
  encodeBase32,
  extractRegexMatches,
  formatCss,
  formatHtml,
  generateGitBranchName,
  generateHttpSnippet,
  inspectUnicodeCharacters,
  minifyHtml,
  octalToText,
  parseCurlCommand,
  parseGitHubUrl,
  parseQueryString,
  parseUserAgent,
  satisfiesSemverRange,
  splitByRegex,
  textToAsciiCodes,
  textToCodePoints,
  textToOctal,
  textToUnicodeEscapes,
  unicodeEscapesToText,
  visualizeWhitespace,
} from "./dev-code";
import {
  analyzeIpv6,
  buildHexDump,
  calculateClamp,
  calculateGoldenRatio,
  calculateIpv4Subnet,
  calculateViewportUnits,
  convertIpv4Representations,
  convertPxRemEm,
  inspectBytesAtOffset,
  ipRangeToCidrs,
  snapToGrid,
  splitIpv4Cidr,
} from "./dev-network";
import {
  buildOtpAuthUri,
  generateAsymmetricKeys,
  generateRandomTotpSecret,
  generateTotp,
  parseOtpAuthUri,
  signJwt,
  verifyJwtHmac,
} from "./dev-crypto";

describe("Batch 5 — dev-data engine", () => {
  it("parses, formats, and round-trips YAML ⇄ JSON accurately", () => {
    const yaml = `service: allkit\nport: 3000\nenabled: true\ntags:\n  - dev\n  - local\nmeta:\n  note: "hello: world"`;
    const parsed = parseYaml(yaml);
    expect(parsed.error).toBeUndefined();
    expect(parsed.value).toEqual({
      service: "allkit",
      port: 3000,
      enabled: true,
      tags: ["dev", "local"],
      meta: { note: "hello: world" },
    });

    const toJson = yamlToJson(yaml);
    expect(toJson.error).toBeUndefined();
    const backToYaml = jsonToYaml(toJson.output);
    expect(backToYaml.error).toBeUndefined();
    expect(parseYaml(backToYaml.output).value).toEqual(parsed.value);

    // Malformed YAML with tabs or bad indent
    expect(parseYaml("\tfoo: bar").error).toMatch(/Tabs/);
    expect(formatYaml("").error).toBeDefined();
  });

  it("validates well-formed XML and rejects malformed XML with line/col", () => {
    const ok = validateXml(`<?xml version="1.0"?><root id="1"><!-- comment --><item>A &amp; B</item><empty/></root>`);
    expect(ok.valid).toBe(true);
    expect(ok.rootTag).toBe("root");
    expect(ok.elementCount).toBe(3);
    expect(ok.attributeCount).toBe(1);

    expect(validateXml(`<root><item>x</wrong></root>`).valid).toBe(false);
    expect(validateXml(`<root><unclosed></root>`).valid).toBe(false);
    expect(validateXml(`<root a="1" a="2"/>`).error).toMatch(/Duplicate attribute/);
    expect(validateXml(`<a/><b/>`).error).toMatch(/Multiple root/);
    expect(validateXml(`<root>AT&T</root>`).error).toMatch(/Unescaped '&'/);
  });

  it("evaluates JSONPath expressions including wildcards, slices, recursive descent, and filters", () => {
    const doc = JSON.stringify({
      store: {
        books: [
          { title: "A", price: 10 },
          { title: "B", price: 30 },
          { title: "C", price: 50 },
        ],
      },
    });
    expect(evaluateJsonPath(doc, "$.store.books[*].title").matches.map((m) => m.value)).toEqual(["A", "B", "C"]);
    expect(evaluateJsonPath(doc, "$.store.books[?(@.price > 20)].title").matches.map((m) => m.value)).toEqual(["B", "C"]);
    expect(evaluateJsonPath(doc, "$..price").matches.map((m) => m.value)).toEqual([10, 30, 50]);
    expect(evaluateJsonPath(doc, "$.store.books[0:2]").matches).toHaveLength(2);
    expect(evaluateJsonPath("{bad", "$").error).toMatch(/Invalid JSON/);
    expect(evaluateJsonPath(doc, "store.books").error).toMatch(/start with '\$'/);
  });

  it("computes order-independent semantic JSON diffs and Draft-07 schemas", () => {
    expect(diffJsonStrings('{"b":2,"a":1}', '{"a":1,"b":2}').equal).toBe(true);
    const diff = diffJsonStrings('{"a":1,"b":2}', '{"a":1,"b":3,"c":4}');
    expect(diff.equal).toBe(false);
    expect(diff.diffs.map((d) => `${d.kind}:${d.path}`)).toEqual(["changed:$.b", "added:$.c"]);

    const sch = inferJsonSchema('{"email":"ada@allkit.dev","id":"550e8400-e29b-41d4-a716-446655440000","count":5}', "Test");
    expect(sch.error).toBeUndefined();
    const parsed = JSON.parse(sch.output);
    expect(parsed.properties.email.format).toBe("email");
    expect(parsed.properties.id.format).toBe("uuid");
    expect(parsed.properties.count.type).toBe("integer");
  });

  it("generates SQL INSERTs, SQL IN clauses, and deterministic seeded mock datasets", () => {
    const ins = jsonToSqlInserts('[{"id":1,"name":"O\'Reilly","ok":true}]', { tableName: "books", dialect: "mysql" });
    expect(ins.rowCount).toBe(1);
    expect(ins.output).toContain("INSERT INTO `books`");
    expect(ins.output).toContain("'O''Reilly'");

    const inc = buildSqlInClause("10, 20, 10, 30", { columnName: "id", dedupe: true });
    expect(inc.count).toBe(3);
    expect(inc.output).toBe("id IN (10, 20, 30)");

    const rowsA = generateMockRecords([{ name: "id", type: "id" }, { name: "email", type: "email" }], 50, 123);
    const rowsB = generateMockRecords([{ name: "id", type: "id" }, { name: "email", type: "email" }], 50, 123);
    expect(rowsA).toEqual(rowsB);
    expect(mockRecordsToCsv(rowsA).split("\n")).toHaveLength(51);
  });
});

describe("Batch 5 — dev-code engine", () => {
  it("formats and minifies HTML while preserving <pre> and formats CSS", () => {
    const html = `<div><!-- c --><p>Hi</p><pre>  a   b</pre></div>`;
    expect(formatHtml(html, 2)).toContain("\n  <p>");
    const min = minifyHtml(html);
    expect(min).not.toContain("<!-- c -->");
    expect(min).toContain("<pre>  a   b</pre>");

    const css = formatCss(`.btn{color:#fff;padding:8px 12px;}`, 2);
    expect(css).toContain(".btn {\n  color:#fff;\n  padding:8px 12px;\n}");
  });

  it("matches official RFC 4648 Base32 test vectors and round-trips ASCII, Octal, Unicode & Code Points", () => {
    expect(encodeBase32("")).toBe("");
    expect(encodeBase32("f")).toBe("MY======");
    expect(encodeBase32("fo")).toBe("MZXQ====");
    expect(encodeBase32("foo")).toBe("MZXW6===");
    expect(encodeBase32("foob")).toBe("MZXW6YQ=");
    expect(encodeBase32("fooba")).toBe("MZXW6YTB");
    expect(encodeBase32("foobar")).toBe("MZXW6YTBOI======");
    expect(decodeBase32("MZXW6YTBOI======").output).toBe("foobar");
    expect(decodeBase32("INVALID!189").error).toBeDefined();

    expect(asciiCodesToText(textToAsciiCodes("ALLKIT!")).output).toBe("ALLKIT!");
    expect(octalToText(textToOctal("Hi 2026")).output).toBe("Hi 2026");
    expect(unicodeEscapesToText(textToUnicodeEscapes("café 🚀", "js")).output).toBe("café 🚀");
    expect(unicodeEscapesToText(textToUnicodeEscapes("café 🚀", "es6")).output).toBe("café 🚀");
    expect(codePointsToText(textToCodePoints("A🚀")).output).toBe("A🚀");

    const inspected = inspectUnicodeCharacters("A🚀");
    expect(inspected[1].codePoint).toBe("U+1F680");
    const ws = visualizeWhitespace("a b\tc\u00A0\u200B\n");
    expect(ws.counts).toMatchObject({ spaces: 1, tabs: 1, nbsp: 1, zeroWidth: 1, lf: 1 });
  });

  it("handles regex splitting/extraction, query strings, cURL parsing, Git helpers, SemVer, and GitHub URLs", () => {
    expect(splitByRegex("a, b; c", "[,;]\\s*").parts).toEqual(["a", "b", "c"]);
    expect(extractRegexMatches("id=12 id=34", "id=(\\d+)", "g", 1).matches).toEqual(["12", "34"]);
    expect(splitByRegex("abc", "[invalid").error).toBeDefined();

    const qs = buildQueryString("https://allkit.dev/s", [{ key: "q", value: "a b" }, { key: "p", value: "2" }]);
    expect(qs).toBe("https://allkit.dev/s?q=a+b&p=2");
    expect(parseQueryString(qs).params).toEqual([{ key: "q", value: "a b" }, { key: "p", value: "2" }]);

    const curl = parseCurlCommand(`curl -X POST 'https://api.test/v1' -H 'X-Key: 123' -d '{"ok":true}'`);
    expect(curl.request?.method).toBe("POST");
    expect(generateHttpSnippet(curl.request!, "fetch")).toContain('method: "POST"');
    expect(generateHttpSnippet(curl.request!, "python")).toContain("import requests");

    expect(buildConventionalCommit({ type: "feat", scope: "cli", breaking: true, subject: "drop legacy flag" })).toContain("feat(cli)!: drop legacy flag");
    expect(generateGitBranchName({ prefix: "feat", ticket: "DEV-12", description: "Fix Café Auth!" })).toBe("feat/DEV-12-fix-cafe-auth");

    expect(compareSemver("1.10.0", "1.2.0")).toBe(1);
    expect(bumpSemver("1.2.3", "minor")).toBe("1.3.0");
    expect(satisfiesSemverRange("1.4.2", "^1.2.0").matches).toBe(true);
    expect(satisfiesSemverRange("2.0.0", "^1.2.0").matches).toBe(false);

    const gh = parseGitHubUrl("https://github.com/vercel/next.js/blob/canary/package.json");
    expect(gh.owner).toBe("vercel");
    expect(gh.rawUrl).toBe("https://raw.githubusercontent.com/vercel/next.js/canary/package.json");

    expect(parseUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/135.0 Safari/537.36").browser).toBe("Chrome");
  });
});

describe("Batch 5 — dev-network engine", () => {
  it("computes bit-exact IPv4 subnets, CIDR splits, IP range aggregation, IPv6 128-bit math, and hex dumps", () => {
    const sub = calculateIpv4Subnet("192.168.10.42/24");
    expect(sub.info?.network).toBe("192.168.10.0");
    expect(sub.info?.broadcast).toBe("192.168.10.255");
    expect(sub.info?.usableHosts).toBe(254);
    expect(calculateIpv4Subnet("999.1.1.1/24").error).toBeDefined();

    const split = splitIpv4Cidr("10.0.0.0/22", 24);
    expect(split.totalCount).toBe(4);
    expect(split.subnets.map((s) => s.cidr)).toEqual(["10.0.0.0/24", "10.0.1.0/24", "10.0.2.0/24", "10.0.3.0/24"]);

    expect(ipRangeToCidrs("192.168.0.0", "192.168.1.255").cidrs).toEqual(["192.168.0.0/23"]);
    expect(convertIpv4Representations("192.168.1.1").hex).toBe("0xC0A80101");
    expect(convertIpv4Representations("0xC0A80101").dotted).toBe("192.168.1.1");

    const v6 = analyzeIpv6("2001:0db8:0000:0000:0000:0000:0000:0001/64");
    expect(v6.compressed).toBe("2001:db8::1");
    expect(v6.network).toBe("2001:db8::");
    expect(analyzeIpv6("2001::1::2").error).toBeDefined();

    expect(calculateClamp({ minPx: 16, maxPx: 32, minVw: 400, maxVw: 1200 }).css).toContain("clamp(1rem,");
    expect(convertPxRemEm(24, "px", 16, 16).rem).toBe(1.5);
    expect(calculateViewportUnits(1000, 500, 100).vw).toBe(10);
    expect(snapToGrid(29, 8).nearest).toBe(32);
    expect(calculateGoldenRatio(1000, 16).major).toBeCloseTo(618.03, 1);

    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    expect(buildHexDump(bytes)[0].ascii).toContain("PNG");
    expect(inspectBytesAtOffset(bytes, 0)?.uint8).toBe(0x89);
  });
});

describe("Batch 5 — dev-crypto engine (Web Crypto RFC vectors)", () => {
  it("matches official RFC 6238 SHA-1 TOTP test vector at t=59s", async () => {
    // RFC 6238 Appendix B: ASCII secret "12345678901234567890" -> Base32 "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"
    const res = await generateTotp({
      secret: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
      digits: 8,
      period: 30,
      algorithm: "SHA-1",
      timestampMs: 59 * 1000,
    });
    expect(res.error).toBeUndefined();
    expect(res.code).toBe("94287082");

    const randSecret = generateRandomTotpSecret(20);
    expect(randSecret).toMatch(/^[A-Z2-7]{32}$/);
    const uri = buildOtpAuthUri({ secret: randSecret, issuer: "ALLKIT", account: "dev@test", digits: 6, period: 30, algorithm: "SHA-1" });
    expect(parseOtpAuthUri(uri).secret).toBe(randSecret);
  });

  it("signs real HMAC & asymmetric JWTs and detects tampered tokens", async () => {
    const signed = await signJwt({ alg: "HS256", payloadJson: '{"sub":"42"}', secret: "super-secret" });
    expect(signed.error).toBeUndefined();
    expect(signed.token.split(".")).toHaveLength(3);

    const ok = await verifyJwtHmac(signed.token, "super-secret");
    expect(ok.valid).toBe(true);

    const wrongKey = await verifyJwtHmac(signed.token, "wrong-secret");
    expect(wrongKey.valid).toBe(false);

    const tampered = signed.token.slice(0, -2) + (signed.token.endsWith("AA") ? "BB" : "AA");
    expect((await verifyJwtHmac(tampered, "super-secret")).valid).toBe(false);

    const es256 = await signJwt({ alg: "ES256", payloadJson: '{"sub":"ec"}' });
    expect(es256.error).toBeUndefined();
    expect(es256.publicKeyPem).toContain("-----BEGIN PUBLIC KEY-----");
  });

  it("generates real RSA-2048, ECDSA-P256, and Ed25519 key pairs with OpenSSH wire keys", async () => {
    const ec = await generateAsymmetricKeys({ algorithm: "ECDSA-P256", comment: "test@allkit" });
    expect(ec.openSshPublic).toMatch(/^ecdsa-sha2-nistp256 .+ test@allkit$/);
    expect(ec.publicPem).toContain("-----BEGIN PUBLIC KEY-----");
    expect(ec.privatePem).toContain("-----BEGIN PRIVATE KEY-----");
    expect(ec.fingerprintSha256).toMatch(/^SHA256:/);

    const rsa = await generateAsymmetricKeys({ algorithm: "RSA-2048", comment: "rsa@allkit" });
    expect(rsa.openSshPublic).toMatch(/^ssh-rsa .+ rsa@allkit$/);
  });
});
