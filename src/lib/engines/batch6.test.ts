import { describe, expect, it } from "vitest";
import {
  analyzeCsvMissing,
  buildHistogramBins,
  detectCsvDelimiter,
  mergeCsvColumns,
  parseCsvTable,
  serializeCsvTable,
  sortAndFilterCsv,
  splitCsvColumn,
} from "./data-csv";
import {
  applyBatchRenameRules,
  compareByteArrays,
  decryptFileAesGcm,
  decryptTextAesGcm,
  encryptFileAesGcm,
  encryptTextAesGcm,
  groupDuplicateEntries,
  sha256Hex,
  summarizeFolderEntries,
} from "./security-files";
import {
  calculateCagr,
  calculateDpiPrintSize,
  calculateElectricityCost,
  calculateFuelCost,
  calculateInflation,
  calculateResolutionMetrics,
  calculateRuleOf72,
  calculateRunningPace,
  calculateSavingsGoal,
  calculateSip,
  calculateTdeeCalories,
  calculateTipAndSplit,
  computeFractions,
  computeModuloVsRemainder,
  computeWeightedAverage,
  evaluateScientificExpression,
  exactFactorialBigInt,
  simplifyRatioAndProportion,
  solveQuadratic,
} from "./math-finance";
import {
  addSubtractDays,
  countWorkingDays,
  evaluateDurationSum,
  formatRelativeTime,
  formatSecondsToHms,
  generateRandomNames,
  getIsoWeekInfo,
  hslToHexAndRgb,
  parseDurationToSeconds,
  secondsToIso8601Duration,
} from "./time-generators";

describe("Batch 6 — Data & CSV engine", () => {
  it("parses RFC-4180 CSV with quotes, detects delimiters, and serializes cleanly", () => {
    expect(detectCsvDelimiter("a;b;c\n1;2;3")).toBe(";");
    const tbl = parseCsvTable('name,note\n"Ada, L.","Line ""1"""\nBob,Simple');
    expect(tbl.headers).toEqual(["name", "note"]);
    expect(tbl.rows[0]).toEqual(["Ada, L.", 'Line "1"']);
    const out = serializeCsvTable(tbl, { quoteAll: true });
    expect(out).toContain('"Ada, L."');
    expect(out).toContain('"Line ""1"""');
  });

  it("analyzes missing cells, splits/merges columns, sorts/filters, and bins histograms", () => {
    const csv = "name,score,city\nAda,95,Austin\nBob,NA,\nCara,82,Denver";
    const missing = analyzeCsvMissing(csv, true);
    expect(missing.totalMissing).toBe(2);
    expect(missing.completeRows).toBe(2);

    const split = splitCsvColumn("full_name,role\nAda Lovelace,Eng\nGrace Hopper,Adm", {
      columnIndex: 0,
      delimiter: " ",
      newNames: ["first", "last"],
    });
    expect(split.table.headers).toEqual(["first", "last", "role"]);
    expect(split.table.rows[0]).toEqual(["Ada", "Lovelace", "Eng"]);

    const merged = mergeCsvColumns(split.csv, {
      columnIndices: [0, 1],
      separator: " ",
      newColumnName: "name",
      removeSource: true,
    });
    expect(merged.table.headers).toEqual(["role", "name"]);
    expect(merged.table.rows[0][1]).toBe("Ada Lovelace");

    const filtered = sortAndFilterCsv("item,price\nA,50\nB,10\nC,120", {
      filterColumn: 1,
      filterOp: "gt",
      filterValue: "20",
      sortColumn: 1,
      sortDir: "desc",
    });
    expect(filtered.matchedRows).toBe(2);
    expect(filtered.table.rows.map((r) => r[0])).toEqual(["C", "A"]);

    const bins = buildHistogramBins([10, 12, 15, 25, 30, 40], 3);
    expect(bins).toHaveLength(3);
    expect(bins.reduce((s, b) => s + b.count, 0)).toBe(6);
  });
});

describe("Batch 6 — Web Crypto AES-256-GCM & File engines", () => {
  it("encrypts and decrypts text with AES-256-GCM and rejects wrong passwords or tampering", async () => {
    const secret = "Confidential ALLKIT payload 🔐 — 100% browser-local!";
    const enc = await encryptTextAesGcm(secret, "s3cr3t-passphrase!");
    expect(enc.error).toBeUndefined();
    expect(enc.output.startsWith("ALLKIT1.")).toBe(true);

    const dec = await decryptTextAesGcm(enc.output, "s3cr3t-passphrase!");
    expect(dec.error).toBeUndefined();
    expect(dec.output).toBe(secret);

    const wrong = await decryptTextAesGcm(enc.output, "wrong-password");
    expect(wrong.error).toMatch(/incorrect password/i);

    const tampered = `${enc.output.slice(0, -4)}AAAA`;
    const badAuth = await decryptTextAesGcm(tampered, "s3cr3t-passphrase!");
    expect(badAuth.error).toBeDefined();
  });

  it("encrypts and decrypts binary files preserving original filename and MIME type", async () => {
    const payload = new Uint8Array([0, 1, 2, 255, 128, 64, 42]);
    const enc = await encryptFileAesGcm(payload, { name: "ledger.bin", type: "application/octet-stream" }, "vault-key-99");
    expect(enc.error).toBeUndefined();
    expect(enc.bytes?.slice(0, 4)).toEqual(new Uint8Array([0x41, 0x4b, 0x45, 0x31])); // AKE1

    const dec = await decryptFileAesGcm(enc.bytes!, "vault-key-99");
    expect(dec.error).toBeUndefined();
    expect(dec.name).toBe("ledger.bin");
    expect(dec.type).toBe("application/octet-stream");
    expect(dec.bytes).toEqual(payload);

    const bad = await decryptFileAesGcm(enc.bytes!, "bad-key");
    expect(bad.error).toMatch(/incorrect password/i);
  });

  it("handles batch rename, SHA-256 duplicate grouping, byte compare, and folder summaries", async () => {
    const renamed = applyBatchRenameRules(["IMG 001.JPG", "IMG 001.JPG"], {
      prefix: "trip-",
      caseMode: "slug",
      addIndex: true,
      startIndex: 1,
      padDigits: 3,
    });
    expect(renamed).toEqual(["trip-img-001-001.JPG", "trip-img-001-002.JPG"]);

    const h1 = await sha256Hex(new TextEncoder().encode("same-data"));
    const h2 = await sha256Hex(new TextEncoder().encode("other"));
    const dupes = groupDuplicateEntries([
      { name: "a.txt", size: 100, hash: h1 },
      { name: "b.txt", size: 100, hash: h1 },
      { name: "c.txt", size: 50, hash: h2 },
    ]);
    expect(dupes.groups).toHaveLength(1);
    expect(dupes.wastedBytes).toBe(100);

    const cmp = await compareByteArrays(new Uint8Array([1, 2, 3, 4]), new Uint8Array([1, 9, 3, 4, 5]));
    expect(cmp.identical).toBe(false);
    expect(cmp.firstDiffOffset).toBe(1);
    expect(cmp.diffByteCount).toBe(2);

    const folder = summarizeFolderEntries([
      { path: "src/a.ts", size: 400 },
      { path: "src/b.ts", size: 600 },
      { path: "README.md", size: 200 },
    ]);
    expect(folder.totalFiles).toBe(3);
    expect(folder.totalBytes).toBe(1200);
    expect(folder.byExtension[0]).toEqual({ ext: ".ts", count: 2, bytes: 1000 });
  });
});

describe("Batch 6 — Scientific Math, Finance & Display engines", () => {
  it("evaluates scientific expressions safely with DEG/RAD, powers, and factorials", () => {
    expect(evaluateScientificExpression("sin(30) + sqrt(144) * 2^3", "deg").value).toBe(96.5);
    expect(evaluateScientificExpression("cos(pi)", "rad").value).toBe(-1);
    expect(evaluateScientificExpression("5! + log10(1000)").value).toBe(123);
    expect(evaluateScientificExpression("2^3^2").value).toBe(512); // right-associative
    expect(evaluateScientificExpression("1 / 0").error).toMatch(/division by zero/i);
  });

  it("computes exact BigInt factorials, quadratic real/complex roots, fractions, modulo, ratios, and weighted averages", () => {
    const f100 = exactFactorialBigInt(100);
    expect(f100.digits).toBe(158);
    expect(f100.value?.startsWith("933262154439441526816992388562")).toBe(true);

    const qReal = solveQuadratic(1, -5, 6);
    expect(qReal.kind).toBe("two-real");
    expect(qReal.roots).toEqual(["x₁ = 3", "x₂ = 2"]);

    const qComplex = solveQuadratic(1, 0, 4);
    expect(qComplex.kind).toBe("complex");
    expect(qComplex.roots).toEqual(["x₁ = 0 + 2i", "x₂ = 0 − 2i"]);

    const frac = computeFractions(3, 4, "+", 5, 6);
    expect(frac.numerator).toBe(19);
    expect(frac.denominator).toBe(12);
    expect(frac.mixed).toBe("1 7/12");

    const mod = computeModuloVsRemainder(-7, 4);
    expect(mod.jsRemainder).toBe(-3);
    expect(mod.euclideanMod).toBe(1);

    const ratio = simplifyRatioAndProportion(1920, 1080, 1280);
    expect(ratio.simplified).toBe("16 : 9");
    expect(ratio.solvedX).toBe(720);

    const wavg = computeWeightedAverage([
      { value: 90, weight: 0.4 },
      { value: 80, weight: 0.6 },
    ]);
    expect(wavg.weightedAverage).toBe(84);
  });

  it("computes financial, everyday, and display/DPI formulas accurately", () => {
    expect(calculateCagr(10000, 20000, 5).cagrPct).toBeCloseTo(14.87, 2);
    expect(calculateSip(500, 12, 10).futureValue).toBeGreaterThan(110000);
    expect(calculateInflation(1000, 3, 10).futureCost).toBeCloseTo(1343.92, 1);
    expect(calculateSavingsGoal(10000, 2000, 500, 6).months).toBe(16);
    expect(calculateRuleOf72(8).ruleOf72Years).toBe(9);
    expect(calculateTipAndSplit(120, 15, 3).perPersonTotal).toBe(46);
    expect(calculateTdeeCalories({ sex: "male", age: 30, weightKg: 75, heightCm: 178, activityFactor: 1.55 }).bmr).toBe(1718);
    expect(calculateFuelCost(500, 7, 1.5).totalCost).toBe(52.5);
    expect(calculateElectricityCost(1000, 5, 0.2).monthlyCost).toBe(30);
    expect(calculateRunningPace(10, 3000).pacePerKm).toBe("5:00 /km");
    expect(calculateDpiPrintSize(3000, 2400, 300)).toMatchObject({ widthIn: 10, heightIn: 8 });
    expect(calculateResolutionMetrics(3840, 2160, 27)).toMatchObject({ aspectRatio: "16:9", ppi: 163.2 });
  });
});

describe("Batch 6 — Time, Calendar & Generator engines", () => {
  it("parses and sums durations, formats HMS and ISO 8601, ISO weeks, working days, and generators", () => {
    expect(parseDurationToSeconds("1h 30m 15s").seconds).toBe(5415);
    expect(formatSecondsToHms(5415)).toBe("01:30:15");
    expect(secondsToIso8601Duration(90061)).toBe("P1DT1H1M1S");

    const sum = evaluateDurationSum("1h 30m\n02:15:00\n45m");
    expect(sum.hms).toBe("04:30:00");
    expect(sum.iso8601).toBe("PT4H30M");

    const wk = getIsoWeekInfo("2026-12-07");
    expect(wk.isoWeek).toBe(50);
    expect(wk.isoYear).toBe(2026);
    expect(wk.quarter).toBe(4);

    expect(formatRelativeTime(new Date("2026-12-10T00:00:00Z"), new Date("2026-12-07T00:00:00Z"))).toContain("3 days");

    const wd = countWorkingDays("2026-12-01", "2026-12-31", "2026-12-25");
    expect(wd.calendarDays).toBe(31);
    expect(wd.skippedHolidays).toBe(1);
    expect(wd.workingDays).toBe(22);

    const added = addSubtractDays("2026-12-04", 2, true); // Fri + 2 business days = Tue Dec 8
    expect(added.resultDate).toBe("2026-12-08");
    expect(added.weekday).toBe("Tuesday");

    expect(hslToHexAndRgb(0, 100, 50).hex).toBe("#FF0000");
    const names = generateRandomNames(5, 42);
    expect(names).toHaveLength(5);
    expect(names[0].email).toContain("@example.com");
  });
});
