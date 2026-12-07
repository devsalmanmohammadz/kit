// Pure TypeScript Utilities Math, Scientific, Financial & Everyday Calculator Engines.
// Zero eval() / new Function(); BigInt exact factorials & rational fractions.

// ============================================================================
// 1. Recursive-Descent Scientific Expression Parser & Evaluator
// ============================================================================

type SciToken =
  | { kind: "num"; value: number }
  | { kind: "id"; value: string }
  | { kind: "op"; value: string }
  | { kind: "lparen" }
  | { kind: "rparen" }
  | { kind: "comma" };

function tokenizeExpression(expr: string): SciToken[] {
  const tokens: SciToken[] = [];
  let i = 0;
  const s = expr.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/π/g, "pi");
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      const m = /^\d*(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(s.slice(i));
      if (!m || !m[0] || m[0] === ".") throw new Error(`Invalid number near '${s.slice(i, i + 8)}'.`);
      tokens.push({ kind: "num", value: Number(m[0]) });
      i += m[0].length;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i));
      tokens.push({ kind: "id", value: m![0].toLowerCase() });
      i += m![0].length;
      continue;
    }
    if ("+-*/%^!".includes(ch)) {
      tokens.push({ kind: "op", value: ch });
      i++;
      continue;
    }
    if (ch === "(") {
      tokens.push({ kind: "lparen" });
      i++;
      continue;
    }
    if (ch === ")") {
      tokens.push({ kind: "rparen" });
      i++;
      continue;
    }
    if (ch === ",") {
      tokens.push({ kind: "comma" });
      i++;
      continue;
    }
    throw new Error(`Unexpected character '${ch}'.`);
  }
  return tokens;
}

function smallFactorial(n: number): number {
  if (!Number.isInteger(n) || n < 0) throw new Error("Factorial requires a non-negative integer.");
  if (n > 170) throw new Error("Value exceeds IEEE-754 float range (use Factorial Calculator for exact n!).");
  let res = 1;
  for (let i = 2; i <= n; i++) res *= i;
  return res;
}

export function evaluateScientificExpression(
  expression: string,
  options: { angleMode?: "deg" | "rad"; ans?: number } = {},
): { value?: number; formatted?: string; error?: string } {
  const trimmed = expression.trim();
  if (!trimmed) return { error: "Enter a mathematical expression." };

  const deg = (options.angleMode ?? "deg") === "deg";
  const toRad = (x: number) => (deg ? (x * Math.PI) / 180 : x);
  const fromRad = (x: number) => (deg ? (x * 180) / Math.PI : x);

  try {
    const tokens = tokenizeExpression(trimmed);
    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    const parseAddSub = (): number => {
      let left = parseMulDiv();
      while (peek()?.kind === "op" && ((peek() as { value: string }).value === "+" || (peek() as { value: string }).value === "-")) {
        const op = (consume() as { value: string }).value;
        const right = parseMulDiv();
        left = op === "+" ? left + right : left - right;
      }
      return left;
    };

    const parseMulDiv = (): number => {
      let left = parseUnary();
      while (peek()?.kind === "op" && "*/%".includes((peek() as { value: string }).value)) {
        const op = (consume() as { value: string }).value;
        const right = parseUnary();
        if (op === "*") left *= right;
        else if (op === "/") {
          if (right === 0) throw new Error("Division by zero.");
          left /= right;
        } else {
          if (right === 0) throw new Error("Modulo by zero.");
          left %= right;
        }
      }
      return left;
    };

    const parseUnary = (): number => {
      if (peek()?.kind === "op" && ((peek() as { value: string }).value === "+" || (peek() as { value: string }).value === "-")) {
        const op = (consume() as { value: string }).value;
        const val = parseUnary();
        return op === "-" ? -val : val;
      }
      return parsePower();
    };

    const parsePower = (): number => {
      const base = parsePostfix();
      if (peek()?.kind === "op" && (peek() as { value: string }).value === "^") {
        consume();
        const exp = parseUnary();
        return Math.pow(base, exp);
      }
      return base;
    };

    const parsePostfix = (): number => {
      let val = parsePrimary();
      while (peek()?.kind === "op" && (peek() as { value: string }).value === "!") {
        consume();
        val = smallFactorial(val);
      }
      return val;
    };

    const callFn = (name: string, args: number[]): number => {
      const a = args[0];
      const b = args[1];
      switch (name) {
        case "sin": return Math.sin(toRad(a));
        case "cos": return Math.cos(toRad(a));
        case "tan": return Math.tan(toRad(a));
        case "asin": return fromRad(Math.asin(a));
        case "acos": return fromRad(Math.acos(a));
        case "atan": return fromRad(Math.atan(a));
        case "sinh": return Math.sinh(a);
        case "cosh": return Math.cosh(a);
        case "tanh": return Math.tanh(a);
        case "sqrt": if (a < 0) throw new Error("Square root of negative number."); return Math.sqrt(a);
        case "cbrt": return Math.cbrt(a);
        case "abs": return Math.abs(a);
        case "ln": if (a <= 0) throw new Error("ln requires a positive value."); return Math.log(a);
        case "log":
        case "log10": if (a <= 0) throw new Error("log requires a positive value."); return Math.log10(a);
        case "log2": if (a <= 0) throw new Error("log2 requires a positive value."); return Math.log2(a);
        case "exp": return Math.exp(a);
        case "floor": return Math.floor(a);
        case "ceil": return Math.ceil(a);
        case "round": return Math.round(a);
        case "pow": return Math.pow(a, b ?? 1);
        case "min": return Math.min(...args);
        case "max": return Math.max(...args);
        default: throw new Error(`Unknown function '${name}'.`);
      }
    };

    const parsePrimary = (): number => {
      const tok = peek();
      if (!tok) throw new Error("Unexpected end of expression.");
      if (tok.kind === "num") {
        consume();
        return tok.value;
      }
      if (tok.kind === "lparen") {
        consume();
        const v = parseAddSub();
        if (peek()?.kind !== "rparen") throw new Error("Missing closing parenthesis ')'.");
        consume();
        return v;
      }
      if (tok.kind === "id") {
        consume();
        if (peek()?.kind === "lparen") {
          consume();
          const args: number[] = [];
          if (peek()?.kind !== "rparen") {
            args.push(parseAddSub());
            while (peek()?.kind === "comma") {
              consume();
              args.push(parseAddSub());
            }
          }
          if (peek()?.kind !== "rparen") throw new Error(`Missing ')' after ${tok.value}(...).`);
          consume();
          if (args.length === 0) throw new Error(`Function '${tok.value}' requires at least one argument.`);
          return callFn(tok.value, args);
        }
        if (tok.value === "pi") return Math.PI;
        if (tok.value === "e") return Math.E;
        if (tok.value === "tau") return Math.PI * 2;
        if (tok.value === "phi") return (1 + Math.sqrt(5)) / 2;
        if (tok.value === "ans") return options.ans ?? 0;
        throw new Error(`Unknown constant '${tok.value}'.`);
      }
      throw new Error("Unexpected token in expression.");
    };

    const value = parseAddSub();
    if (pos < tokens.length) throw new Error("Unexpected trailing tokens in expression.");
    if (!Number.isFinite(value)) throw new Error("Result is undefined or infinite.");
    const rounded = Math.abs(value) < 1e-12 ? 0 : +value.toPrecision(12);
    return { value: rounded, formatted: String(rounded) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Invalid mathematical expression." };
  }
}

// ============================================================================
// 2. Exact Factorial (BigInt), Fractions, Quadratic, Ratio, Log, Modulo, etc.
// ============================================================================

export function computeExactFactorial(n: number): {
  exact: string;
  digits: number;
  scientific: string;
  trailingZeros: number;
  error?: string;
} {
  if (!Number.isInteger(n) || n < 0) {
    return { exact: "", digits: 0, scientific: "", trailingZeros: 0, error: "Enter a non-negative integer (0 – 1000)." };
  }
  if (n > 1000) {
    return { exact: "", digits: 0, scientific: "", trailingZeros: 0, error: "Maximum supported exact factorial is 1000!." };
  }
  let res = BigInt(1);
  for (let i = 2; i <= n; i++) res *= BigInt(i);
  const exact = res.toString();
  const digits = exact.length;
  const scientific = digits > 1 ? `${exact[0]}.${exact.slice(1, 7)} × 10^${digits - 1}` : exact;
  let trailingZeros = 0;
  for (let d = 5; d <= n; d *= 5) trailingZeros += Math.floor(n / d);
  return { exact, digits, scientific, trailingZeros };
}

function bigIntAbs(v: bigint): bigint {
  return v < BigInt(0) ? -v : v;
}

function bigIntGcd(a: bigint, b: bigint): bigint {
  let x = bigIntAbs(a);
  let y = bigIntAbs(b);
  const zero = BigInt(0);
  while (y !== zero) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === zero ? BigInt(1) : x;
}

export function calculateFractions(
  n1: number,
  d1: number,
  op: "+" | "-" | "*" | "/",
  n2: number,
  d2: number,
): {
  simplified: string;
  mixed: string;
  decimal: number;
  numerator: string;
  denominator: string;
  error?: string;
} {
  if (![n1, d1, n2, d2].every(Number.isInteger)) {
    return { simplified: "", mixed: "", decimal: 0, numerator: "", denominator: "", error: "Numerators and denominators must be integers." };
  }
  if (d1 === 0 || d2 === 0) {
    return { simplified: "", mixed: "", decimal: 0, numerator: "", denominator: "", error: "Denominator cannot be zero." };
  }
  if (op === "/" && n2 === 0) {
    return { simplified: "", mixed: "", decimal: 0, numerator: "", denominator: "", error: "Cannot divide by zero fraction." };
  }

  const a = BigInt(n1);
  const b = BigInt(d1);
  const c = BigInt(n2);
  const d = BigInt(d2);

  let num: bigint;
  let den: bigint;
  if (op === "+") {
    num = a * d + c * b;
    den = b * d;
  } else if (op === "-") {
    num = a * d - c * b;
    den = b * d;
  } else if (op === "*") {
    num = a * c;
    den = b * d;
  } else {
    num = a * d;
    den = b * c;
  }

  if (den < BigInt(0)) {
    num = -num;
    den = -den;
  }
  const g = bigIntGcd(num, den);
  num /= g;
  den /= g;

  const simplified = den === BigInt(1) ? num.toString() : `${num.toString()}/${den.toString()}`;
  const whole = num / den;
  const rem = bigIntAbs(num % den);
  const mixed =
    rem === BigInt(0)
      ? whole.toString()
      : whole === BigInt(0)
        ? simplified
        : `${whole.toString()} ${rem.toString()}/${den.toString()}`;

  const decimal = +(Number(num) / Number(den)).toFixed(8);
  return { simplified, mixed, decimal, numerator: num.toString(), denominator: den.toString() };
}

export function solveQuadratic(a: number, b: number, c: number): {
  discriminant: number;
  nature: string;
  roots: string[];
  vertex: { x: number; y: number };
  error?: string;
} {
  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c)) {
    return { discriminant: 0, nature: "", roots: [], vertex: { x: 0, y: 0 }, error: "Enter valid numeric coefficients." };
  }
  if (a === 0) {
    if (b === 0) return { discriminant: 0, nature: "", roots: [], vertex: { x: 0, y: 0 }, error: "Coefficient 'a' must be non-zero for a quadratic equation." };
    const x = +(-c / b).toFixed(6);
    return { discriminant: 0, nature: "Linear equation (a = 0)", roots: [`x = ${x}`], vertex: { x, y: 0 } };
  }

  const D = b * b - 4 * a * c;
  const vx = +(-b / (2 * a)).toFixed(6);
  const vy = +(a * vx * vx + b * vx + c).toFixed(6);

  if (D > 0) {
    const r1 = +((-b + Math.sqrt(D)) / (2 * a)).toFixed(6);
    const r2 = +((-b - Math.sqrt(D)) / (2 * a)).toFixed(6);
    return { discriminant: +D.toFixed(6), nature: "Two distinct real roots", roots: [`x₁ = ${r1}`, `x₂ = ${r2}`], vertex: { x: vx, y: vy } };
  }
  if (D === 0) {
    const r = +(-b / (2 * a)).toFixed(6);
    return { discriminant: 0, nature: "One repeated real root", roots: [`x = ${r}`], vertex: { x: vx, y: vy } };
  }
  const real = +(-b / (2 * a)).toFixed(6);
  const imag = +(Math.sqrt(-D) / Math.abs(2 * a)).toFixed(6);
  return {
    discriminant: +D.toFixed(6),
    nature: "Two complex conjugate roots",
    roots: [`x₁ = ${real} + ${imag}i`, `x₂ = ${real} − ${imag}i`],
    vertex: { x: vx, y: vy },
  };
}

export function solveRatioProportion(a: number, b: number, c: number) {
  const gcdNum = (x: number, y: number): number => {
    let p = Math.abs(Math.round(x));
    let q = Math.abs(Math.round(y));
    while (q) {
      const t = p % q;
      p = q;
      q = t;
    }
    return p || 1;
  };
  const g = Number.isInteger(a) && Number.isInteger(b) && a !== 0 && b !== 0 ? gcdNum(a, b) : 1;
  const simplified = a !== 0 && b !== 0 ? `${a / g} : ${b / g}` : `${a} : ${b}`;
  const x = a !== 0 ? +((b * c) / a).toFixed(6) : null;
  return { simplified, x, factor: a !== 0 ? +(b / a).toFixed(6) : null };
}

export function calculateExponentAndRoot(base: number, exponent: number, rootIndex: number) {
  const power = Math.pow(base, exponent);
  let nthRoot: number | null = null;
  let rootError = "";
  if (rootIndex === 0) {
    rootError = "Root index cannot be 0.";
  } else if (base < 0 && rootIndex % 2 === 0) {
    rootError = "Even root of a negative number is not real.";
  } else {
    nthRoot = base < 0 ? -Math.pow(-base, 1 / rootIndex) : Math.pow(base, 1 / rootIndex);
  }
  return {
    power: Number.isFinite(power) ? +power.toPrecision(10) : null,
    nthRoot: nthRoot !== null && Number.isFinite(nthRoot) ? +nthRoot.toPrecision(10) : null,
    rootError,
  };
}

export function calculateLogarithms(value: number, customBase: number): {
  custom?: number;
  ln?: number;
  log10?: number;
  log2?: number;
  error?: string;
} {
  if (value <= 0) return { error: "Input value must be strictly greater than 0." };
  if (customBase <= 0 || customBase === 1) return { error: "Logarithm base must be > 0 and not equal to 1." };
  return {
    custom: +(Math.log(value) / Math.log(customBase)).toFixed(8),
    ln: +Math.log(value).toFixed(8),
    log10: +Math.log10(value).toFixed(8),
    log2: +Math.log2(value).toFixed(8),
  };
}

export function calculateModulo(dividend: number, divisor: number): {
  jsRemainder?: number;
  euclideanMod?: number;
  truncQuotient?: number;
  floorQuotient?: number;
  error?: string;
} {
  if (divisor === 0) return { error: "Divisor cannot be 0." };
  const jsRemainder = dividend % divisor;
  const euclideanMod = ((dividend % divisor) + Math.abs(divisor)) % Math.abs(divisor);
  const truncQuotient = Math.trunc(dividend / divisor);
  const floorQuotient = Math.floor(dividend / divisor);
  return { jsRemainder, euclideanMod, truncQuotient, floorQuotient };
}

export function calculateWeightedAverage(items: Array<{ value: number; weight: number }>): {
  weightedAverage?: number;
  simpleAverage?: number;
  totalWeight: number;
  error?: string;
} {
  const valid = items.filter((i) => Number.isFinite(i.value) && Number.isFinite(i.weight));
  const totalWeight = valid.reduce((s, i) => s + i.weight, 0);
  if (valid.length === 0 || totalWeight === 0) {
    return { totalWeight: 0, error: "Provide at least one row with a non-zero total weight." };
  }
  const weightedSum = valid.reduce((s, i) => s + i.value * i.weight, 0);
  const simpleAverage = valid.reduce((s, i) => s + i.value, 0) / valid.length;
  return {
    weightedAverage: +(weightedSum / totalWeight).toFixed(6),
    simpleAverage: +simpleAverage.toFixed(6),
    totalWeight: +totalWeight.toFixed(4),
  };
}

// ============================================================================
// 3. Financial, Print/Display & Everyday Calculators
// ============================================================================

export function calculateCagr(startVal: number, endVal: number, years: number): {
  cagrPct?: number;
  totalGrowthPct?: number;
  absoluteGain?: number;
  error?: string;
} {
  if (startVal <= 0 || endVal <= 0 || years <= 0) {
    return { error: "Starting value, ending value, and years must all be positive." };
  }
  const cagr = (Math.pow(endVal / startVal, 1 / years) - 1) * 100;
  const totalGrowthPct = ((endVal - startVal) / startVal) * 100;
  return {
    cagrPct: +cagr.toFixed(2),
    totalGrowthPct: +totalGrowthPct.toFixed(2),
    absoluteGain: +(endVal - startVal).toFixed(2),
  };
}

export function calculateSip(monthlyAmount: number, annualRatePct: number, years: number) {
  const months = Math.max(1, Math.round(years * 12));
  const invested = monthlyAmount * months;
  const r = annualRatePct / 100 / 12;
  const futureValue =
    r === 0 ? invested : monthlyAmount * (((Math.pow(1 + r, months) - 1) / r) * (1 + r));
  return {
    invested: +invested.toFixed(2),
    estimatedReturns: +(futureValue - invested).toFixed(2),
    futureValue: +futureValue.toFixed(2),
    months,
  };
}

export function calculateInflation(amount: number, annualRatePct: number, years: number) {
  const r = annualRatePct / 100;
  const futureCost = amount * Math.pow(1 + r, years);
  const purchasingPower = amount / Math.pow(1 + r, years);
  return {
    futureCost: +futureCost.toFixed(2),
    purchasingPower: +purchasingPower.toFixed(2),
    cumulativeInflationPct: +((Math.pow(1 + r, years) - 1) * 100).toFixed(2),
  };
}

export function calculateSavingsGoal(target: number, current: number, monthlyContrib: number, annualRatePct: number) {
  if (current >= target) return { months: 0, years: 0, totalContributed: 0, interestEarned: 0 };
  if (monthlyContrib <= 0 && annualRatePct <= 0) {
    return { months: -1, years: -1, totalContributed: 0, interestEarned: 0, error: "Add a monthly contribution or positive APY." };
  }
  const r = annualRatePct / 100 / 12;
  let balance = current;
  let months = 0;
  while (balance < target && months < 1200) {
    balance = balance * (1 + r) + monthlyContrib;
    months++;
  }
  const totalContributed = monthlyContrib * months;
  return {
    months,
    years: +(months / 12).toFixed(2),
    totalContributed: +totalContributed.toFixed(2),
    interestEarned: +Math.max(0, balance - current - totalContributed).toFixed(2),
  };
}

export function calculateRuleOf72(annualRatePct: number): {
  rule72Years?: number;
  exactYears?: number;
  error?: string;
} {
  if (annualRatePct <= 0) return { error: "Annual rate must be greater than 0%." };
  return {
    rule72Years: +(72 / annualRatePct).toFixed(2),
    exactYears: +(Math.log(2) / Math.log(1 + annualRatePct / 100)).toFixed(2),
  };
}

export function compareUnitPrices(items: Array<{ label: string; price: number; quantity: number }>) {
  const computed = items.map((item) => ({
    ...item,
    unitPrice: item.quantity > 0 ? +(item.price / item.quantity).toFixed(6) : Infinity,
  }));
  const valid = computed.filter((c) => Number.isFinite(c.unitPrice) && c.unitPrice > 0);
  const best = valid.length ? valid.reduce((a, b) => (a.unitPrice <= b.unitPrice ? a : b)) : null;
  return computed.map((c) => ({
    ...c,
    isBest: best !== null && c.unitPrice === best.unitPrice,
    pctMoreExpensive:
      best && Number.isFinite(c.unitPrice) && best.unitPrice > 0
        ? +(((c.unitPrice - best.unitPrice) / best.unitPrice) * 100).toFixed(1)
        : 0,
  }));
}

export function calculateTipAndSplit(bill: number, tipPct: number, people: number) {
  const safePeople = Math.max(1, Math.round(people));
  const tipAmount = bill * (tipPct / 100);
  const total = bill + tipAmount;
  return {
    tipAmount: +tipAmount.toFixed(2),
    total: +total.toFixed(2),
    perPersonTotal: +(total / safePeople).toFixed(2),
    perPersonTip: +(tipAmount / safePeople).toFixed(2),
  };
}

export function calculateDpiPrint(widthPx: number, heightPx: number, dpi: number) {
  const d = Math.max(1, dpi);
  const widthIn = widthPx / d;
  const heightIn = heightPx / d;
  return {
    widthIn: +widthIn.toFixed(2),
    heightIn: +heightIn.toFixed(2),
    widthCm: +(widthIn * 2.54).toFixed(2),
    heightCm: +(heightIn * 2.54).toFixed(2),
    megapixels: +((widthPx * heightPx) / 1e6).toFixed(2),
  };
}

export function calculateResolution(widthPx: number, heightPx: number, diagonalInches: number) {
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const w = Math.max(1, Math.round(widthPx));
  const h = Math.max(1, Math.round(heightPx));
  const g = gcd(w, h);
  const diagPx = Math.hypot(w, h);
  const ppi = diagonalInches > 0 ? diagPx / diagonalInches : 0;
  return {
    totalPixels: w * h,
    megapixels: +((w * h) / 1e6).toFixed(2),
    aspectRatio: `${w / g}:${h / g}`,
    decimalRatio: +(w / h).toFixed(3),
    ppi: +ppi.toFixed(1),
    dotPitchMm: ppi > 0 ? +(25.4 / ppi).toFixed(4) : 0,
  };
}

export function calculateTdeeCalories(opts: {
  sex: "male" | "female";
  age: number;
  weightKg: number;
  heightCm: number;
  activityMultiplier: number;
}) {
  // Mifflin-St Jeor equation
  const bmr = 10 * opts.weightKg + 6.25 * opts.heightCm - 5 * opts.age + (opts.sex === "male" ? 5 : -161);
  const maintenance = Math.round(bmr * opts.activityMultiplier);
  return {
    bmr: Math.round(bmr),
    maintenance,
    mildLoss: Math.max(1200, maintenance - 250),
    weightLoss: Math.max(1200, maintenance - 500),
    leanGain: maintenance + 300,
  };
}

export function calculateFuelCost(opts: {
  distance: number;
  efficiency: number; // km/L or MPG
  pricePerUnit: number;
  roundTrip?: boolean;
}) {
  const totalDist = opts.roundTrip ? opts.distance * 2 : opts.distance;
  const eff = Math.max(0.1, opts.efficiency);
  const fuelNeeded = totalDist / eff;
  const totalCost = fuelNeeded * opts.pricePerUnit;
  return {
    totalDistance: +totalDist.toFixed(1),
    fuelNeeded: +fuelNeeded.toFixed(2),
    totalCost: +totalCost.toFixed(2),
    costPerUnitDistance: totalDist > 0 ? +(totalCost / totalDist).toFixed(3) : 0,
  };
}

export function calculateElectricityCost(watts: number, hoursPerDay: number, ratePerKwh: number) {
  const kwhPerDay = (watts / 1000) * hoursPerDay;
  const dailyCost = kwhPerDay * ratePerKwh;
  return {
    kwhPerDay: +kwhPerDay.toFixed(3),
    kwhPerMonth: +(kwhPerDay * 30).toFixed(2),
    kwhPerYear: +(kwhPerDay * 365).toFixed(1),
    dailyCost: +dailyCost.toFixed(2),
    monthlyCost: +(dailyCost * 30).toFixed(2),
    yearlyCost: +(dailyCost * 365).toFixed(2),
  };
}

export function calculateRunningPace(distanceKm: number, totalSeconds: number) {
  const d = Math.max(0.01, distanceKm);
  const secPerKm = totalSeconds / d;
  const secPerMile = secPerKm * 1.609344;
  const fmt = (sec: number) => {
    const s = Math.round(sec);
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    return hrs > 0
      ? `${hrs}:${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`
      : `${mins}:${String(rem).padStart(2, "0")}`;
  };
  return {
    pacePerKm: `${fmt(secPerKm)} /km`,
    pacePerMile: `${fmt(secPerMile)} /mi`,
    speedKmh: +(d / (totalSeconds / 3600)).toFixed(2),
    speedMph: +((d / 1.609344) / (totalSeconds / 3600)).toFixed(2),
    predictions: [
      { label: "5K", time: fmt(secPerKm * 5) },
      { label: "10K", time: fmt(secPerKm * 10) },
      { label: "Half Marathon (21.1K)", time: fmt(secPerKm * 21.0975) },
      { label: "Marathon (42.2K)", time: fmt(secPerKm * 42.195) },
    ],
  };
}
