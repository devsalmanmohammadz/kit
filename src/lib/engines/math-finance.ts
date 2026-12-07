// Pure scientific math, financial, everyday, and display/print calculation engines (zero eval()).

// ============================================================================
// 1. Safe Recursive-Descent Scientific Expression Evaluator
// ============================================================================

export function evaluateScientificExpression(
  expr: string,
  angleMode: "deg" | "rad" = "deg",
  ans = 0,
): { value?: number; error?: string } {
  const src = expr.trim();
  if (!src) return { error: "Enter a mathematical expression." };

  const tokens: Array<{ type: "num" | "id" | "op"; val: string }> = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      const m = /^\d*\.?\d+(?:[eE][+-]?\d+)?/.exec(src.slice(i));
      if (!m) return { error: `Invalid number near '${src.slice(i, i + 6)}'.` };
      tokens.push({ type: "num", val: m[0] });
      i += m[0].length;
    } else if (/[A-Za-z_π]/.test(ch)) {
      const m = /^[A-Za-z_π][A-Za-z0-9_]*/.exec(src.slice(i));
      if (!m) return { error: `Invalid identifier near '${ch}'.` };
      tokens.push({ type: "id", val: m[0].toLowerCase() });
      i += m[0].length;
    } else if ("+-*/^%()!,".includes(ch)) {
      tokens.push({ type: "op", val: ch });
      i++;
    } else if (ch === "×") {
      tokens.push({ type: "op", val: "*" });
      i++;
    } else if (ch === "÷") {
      tokens.push({ type: "op", val: "/" });
      i++;
    } else if (ch === "−") {
      tokens.push({ type: "op", val: "-" });
      i++;
    } else {
      return { error: `Unsupported symbol '${ch}'.` };
    }
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const toRad = (x: number) => (angleMode === "deg" ? (x * Math.PI) / 180 : x);
  const fromRad = (x: number) => (angleMode === "deg" ? (x * 180) / Math.PI : x);

  const factorialNum = (n: number): number => {
    if (!Number.isInteger(n) || n < 0) throw new Error("Factorial requires a non-negative integer.");
    if (n > 170) throw new Error("Overflow: factorial exceeds IEEE-754 max (170!). Use Factorial Calculator for exact BigInt.");
    let acc = 1;
    for (let k = 2; k <= n; k++) acc *= k;
    return acc;
  };

  const parseAddSub = (): number => {
    let left = parseMulDiv();
    while (peek()?.type === "op" && (peek().val === "+" || peek().val === "-")) {
      const op = consume().val;
      const right = parseMulDiv();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  };

  const parseMulDiv = (): number => {
    let left = parsePower();
    while (peek()?.type === "op" && (peek().val === "*" || peek().val === "/" || peek().val === "%")) {
      const op = consume().val;
      const right = parsePower();
      if (op === "/") {
        if (right === 0) throw new Error("Division by zero.");
        left /= right;
      } else if (op === "%") {
        left %= right;
      } else {
        left *= right;
      }
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (peek()?.type === "op" && peek().val === "^") {
      consume();
      const exp = parsePower(); // right-associative
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    if (peek()?.type === "op" && peek().val === "+") {
      consume();
      return parseUnary();
    }
    if (peek()?.type === "op" && peek().val === "-") {
      consume();
      return -parseUnary();
    }
    return parsePostfix();
  };

  const parsePostfix = (): number => {
    let val = parsePrimary();
    while (peek()?.type === "op" && peek().val === "!") {
      consume();
      val = factorialNum(val);
    }
    return val;
  };

  const parsePrimary = (): number => {
    const tok = peek();
    if (!tok) throw new Error("Unexpected end of expression.");
    if (tok.type === "num") {
      consume();
      return Number(tok.val);
    }
    if (tok.type === "op" && tok.val === "(") {
      consume();
      const v = parseAddSub();
      if (peek()?.type !== "op" || peek()?.val !== ")") throw new Error("Missing closing parenthesis ')'.");
      consume();
      return v;
    }
    if (tok.type === "id") {
      consume();
      const name = tok.val;
      if (name === "pi" || name === "π") return Math.PI;
      if (name === "e") return Math.E;
      if (name === "ans") return ans;
      if (peek()?.type !== "op" || peek()?.val !== "(") {
        throw new Error(`Unknown constant or missing '(' after '${name}'.`);
      }
      consume(); // '('
      const args: number[] = [];
      if (!(peek()?.type === "op" && peek()?.val === ")")) {
        args.push(parseAddSub());
        while (peek()?.type === "op" && peek()?.val === ",") {
          consume();
          args.push(parseAddSub());
        }
      }
      if (peek()?.type !== "op" || peek()?.val !== ")") throw new Error(`Missing ')' after '${name}(...'.`);
      consume();
      const x = args[0] ?? 0;
      switch (name) {
        case "sin": return Math.sin(toRad(x));
        case "cos": return Math.cos(toRad(x));
        case "tan": return Math.tan(toRad(x));
        case "asin": return fromRad(Math.asin(x));
        case "acos": return fromRad(Math.acos(x));
        case "atan": return fromRad(Math.atan(x));
        case "sinh": return Math.sinh(x);
        case "cosh": return Math.cosh(x);
        case "tanh": return Math.tanh(x);
        case "sqrt": return Math.sqrt(x);
        case "cbrt": return Math.cbrt(x);
        case "abs": return Math.abs(x);
        case "ln": return Math.log(x);
        case "log":
        case "log10": return Math.log10(x);
        case "log2": return Math.log2(x);
        case "exp": return Math.exp(x);
        case "floor": return Math.floor(x);
        case "ceil": return Math.ceil(x);
        case "round": return Math.round(x);
        case "pow": return Math.pow(x, args[1] ?? 2);
        case "max": return Math.max(...args);
        case "min": return Math.min(...args);
        case "fact": return factorialNum(x);
        default: throw new Error(`Unknown function '${name}'.`);
      }
    }
    throw new Error(`Unexpected token '${tok.val}'.`);
  };

  try {
    const value = parseAddSub();
    if (pos < tokens.length) return { error: `Unexpected trailing token '${tokens[pos].val}'.` };
    if (!Number.isFinite(value)) return { error: "Result is undefined or out of floating-point range." };
    return { value: Math.abs(value) < 1e-15 ? 0 : +value.toPrecision(12) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Invalid expression." };
  }
}

// ============================================================================
// 2. Exact Math Calculators
// ============================================================================

export function gcdInt(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function simplifyRatioAndProportion(a: number, b: number, c?: number) {
  const g = gcdInt(a, b);
  const simA = a / g;
  const simB = b / g;
  const solvedX = c !== undefined && a !== 0 ? +((b * c) / a).toFixed(6) : null;
  return {
    simplified: `${simA} : ${simB}`,
    decimal: b !== 0 ? +(a / b).toFixed(6) : null,
    solvedX,
  };
}

export function exactFactorialBigInt(n: number): { value?: string; digits?: number; error?: string } {
  if (!Number.isInteger(n) || n < 0) return { error: "Enter a non-negative integer (0 to 2000)." };
  if (n > 2000) return { error: "Maximum supported input is 2000! to keep browser rendering instant." };
  let acc = BigInt(1);
  for (let i = 2; i <= n; i++) acc *= BigInt(i);
  const value = acc.toString();
  return { value, digits: value.length };
}

export function solveQuadratic(a: number, b: number, c: number): {
  discriminant: number;
  kind: "two-real" | "one-real" | "complex" | "linear";
  roots: string[];
  vertex?: { x: number; y: number };
} {
  if (a === 0) {
    return {
      discriminant: 0,
      kind: "linear",
      roots: b === 0 ? ["No unique root"] : [`x = ${+(-c / b).toFixed(6)}`],
    };
  }
  const d = b * b - 4 * a * c;
  const vx = +(-b / (2 * a)).toFixed(6);
  const vy = +(a * vx * vx + b * vx + c).toFixed(6);
  if (d > 0) {
    const s = Math.sqrt(d);
    const r1 = +((-b + s) / (2 * a)).toFixed(6);
    const r2 = +((-b - s) / (2 * a)).toFixed(6);
    return { discriminant: +d.toFixed(6), kind: "two-real", roots: [`x₁ = ${r1}`, `x₂ = ${r2}`], vertex: { x: vx, y: vy } };
  }
  if (d === 0) {
    const r = +(-b / (2 * a)).toFixed(6);
    return { discriminant: 0, kind: "one-real", roots: [`x = ${r} (double root)`], vertex: { x: vx, y: vy } };
  }
  const real = +(-b / (2 * a)).toFixed(6);
  const imag = +(Math.sqrt(-d) / Math.abs(2 * a)).toFixed(6);
  return {
    discriminant: +d.toFixed(6),
    kind: "complex",
    roots: [`x₁ = ${real} + ${imag}i`, `x₂ = ${real} − ${imag}i`],
    vertex: { x: vx, y: vy },
  };
}

export function computeFractions(
  n1: number,
  d1: number,
  op: "+" | "-" | "*" | "/",
  n2: number,
  d2: number,
): { numerator: number; denominator: number; mixed: string; decimal: number; error?: string } {
  if (d1 === 0 || d2 === 0) return { numerator: 0, denominator: 1, mixed: "", decimal: 0, error: "Denominators cannot be zero." };
  if (op === "/" && n2 === 0) return { numerator: 0, denominator: 1, mixed: "", decimal: 0, error: "Cannot divide by zero." };

  let num = 0;
  let den = 1;
  if (op === "+") { num = n1 * d2 + n2 * d1; den = d1 * d2; }
  else if (op === "-") { num = n1 * d2 - n2 * d1; den = d1 * d2; }
  else if (op === "*") { num = n1 * n2; den = d1 * d2; }
  else { num = n1 * d2; den = d1 * n2; }

  if (den < 0) { num = -num; den = -den; }
  const g = gcdInt(num, den);
  num /= g;
  den /= g;

  const whole = Math.trunc(num / den);
  const rem = Math.abs(num % den);
  const mixed = rem === 0 ? String(whole) : whole === 0 ? `${num}/${den}` : `${whole} ${rem}/${den}`;
  return { numerator: num, denominator: den, mixed, decimal: +(num / den).toFixed(6) };
}

export function computeModuloVsRemainder(dividend: number, divisor: number) {
  if (divisor === 0) return { error: "Divisor cannot be zero." };
  const truncQuotient = Math.trunc(dividend / divisor);
  const floorQuotient = Math.floor(dividend / divisor);
  const jsRemainder = dividend % divisor;
  const euclideanMod = ((dividend % divisor) + Math.abs(divisor)) % Math.abs(divisor);
  return { truncQuotient, floorQuotient, jsRemainder, euclideanMod };
}

export function computeWeightedAverage(items: Array<{ value: number; weight: number }>) {
  const totalWeight = items.reduce((s, x) => s + x.weight, 0);
  if (totalWeight === 0) return { error: "Total weight must be greater than zero.", weightedAverage: 0, totalWeight: 0, simpleAverage: 0 };
  const weightedSum = items.reduce((s, x) => s + x.value * x.weight, 0);
  const simpleAverage = items.reduce((s, x) => s + x.value, 0) / Math.max(1, items.length);
  return {
    weightedAverage: +(weightedSum / totalWeight).toFixed(4),
    totalWeight: +totalWeight.toFixed(4),
    simpleAverage: +simpleAverage.toFixed(4),
  };
}

// ============================================================================
// 3. Finance, Everyday & Display Calculators
// ============================================================================

export function calculateCagr(startVal: number, endVal: number, years: number) {
  if (startVal <= 0 || endVal <= 0 || years <= 0) return { error: "Start value, end value, and years must be positive." };
  const cagr = (Math.pow(endVal / startVal, 1 / years) - 1) * 100;
  const totalReturnPct = ((endVal - startVal) / startVal) * 100;
  return { cagrPct: +cagr.toFixed(2), totalReturnPct: +totalReturnPct.toFixed(2), netGain: +(endVal - startVal).toFixed(2) };
}

export function calculateSip(monthlyAmount: number, annualRatePct: number, years: number) {
  const months = Math.max(1, Math.round(years * 12));
  const r = annualRatePct / 100 / 12;
  const invested = monthlyAmount * months;
  const futureValue =
    r === 0 ? invested : monthlyAmount * ((Math.pow(1 + r, months) - 1) / r) * (1 + r);
  return {
    invested: +invested.toFixed(2),
    futureValue: +futureValue.toFixed(2),
    estReturns: +(futureValue - invested).toFixed(2),
  };
}

export function calculateInflation(amount: number, annualRatePct: number, years: number) {
  const factor = Math.pow(1 + annualRatePct / 100, years);
  return {
    futureCost: +(amount * factor).toFixed(2),
    purchasingPowerToday: +(amount / factor).toFixed(2),
    cumulativeInflationPct: +((factor - 1) * 100).toFixed(2),
  };
}

export function calculateSavingsGoal(target: number, initial: number, monthly: number, annualRatePct: number) {
  if (target <= initial) return { months: 0, years: 0, totalContributed: initial, interestEarned: 0 };
  const r = annualRatePct / 100 / 12;
  let balance = initial;
  let months = 0;
  while (balance < target && months < 1200) {
    balance = balance * (1 + r) + monthly;
    months++;
  }
  const totalContributed = initial + monthly * months;
  return {
    months,
    years: +(months / 12).toFixed(1),
    totalContributed: +totalContributed.toFixed(2),
    interestEarned: +Math.max(0, balance - totalContributed).toFixed(2),
    reached: balance >= target,
  };
}

export function calculateRuleOf72(annualRatePct: number) {
  if (annualRatePct <= 0) return { error: "Annual return rate must be greater than 0%." };
  return {
    ruleOf72Years: +(72 / annualRatePct).toFixed(2),
    exactYears: +(Math.log(2) / Math.log(1 + annualRatePct / 100)).toFixed(2),
  };
}

export function calculateTipAndSplit(bill: number, tipPct: number, people: number) {
  const count = Math.max(1, Math.round(people));
  const tipAmount = (bill * tipPct) / 100;
  const total = bill + tipAmount;
  return {
    tipAmount: +tipAmount.toFixed(2),
    total: +total.toFixed(2),
    perPersonTotal: +(total / count).toFixed(2),
    perPersonTip: +(tipAmount / count).toFixed(2),
  };
}

export function calculateTdeeCalories(opts: {
  sex: "male" | "female";
  age: number;
  weightKg: number;
  heightCm: number;
  activityFactor: number;
}) {
  const base = 10 * opts.weightKg + 6.25 * opts.heightCm - 5 * opts.age;
  const bmr = Math.round(opts.sex === "male" ? base + 5 : base - 161);
  const maintenance = Math.round(bmr * opts.activityFactor);
  return {
    bmr,
    maintenance,
    mildLoss: maintenance - 250,
    weightLoss: maintenance - 500,
    leanGain: maintenance + 300,
  };
}

export function calculateFuelCost(distanceKm: number, litersPer100Km: number, pricePerLiter: number) {
  const litersNeeded = (distanceKm * litersPer100Km) / 100;
  const totalCost = litersNeeded * pricePerLiter;
  return {
    litersNeeded: +litersNeeded.toFixed(2),
    totalCost: +totalCost.toFixed(2),
    costPerKm: distanceKm > 0 ? +(totalCost / distanceKm).toFixed(3) : 0,
  };
}

export function calculateElectricityCost(watts: number, hoursPerDay: number, costPerKwh: number) {
  const kwhPerDay = (watts / 1000) * hoursPerDay;
  const daily = kwhPerDay * costPerKwh;
  return {
    kwhPerDay: +kwhPerDay.toFixed(3),
    dailyCost: +daily.toFixed(2),
    monthlyCost: +(daily * 30).toFixed(2),
    yearlyCost: +(daily * 365).toFixed(2),
  };
}

export function calculateRunningPace(distanceKm: number, totalSeconds: number) {
  if (distanceKm <= 0 || totalSeconds <= 0) return { error: "Distance and time must be greater than zero." };
  const secPerKm = totalSeconds / distanceKm;
  const secPerMile = secPerKm * 1.609344;
  const fmt = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.round(sec % 60);
    return h > 0
      ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
      : `${m}:${String(s).padStart(2, "0")}`;
  };
  return {
    pacePerKm: `${fmt(secPerKm)} /km`,
    pacePerMile: `${fmt(secPerMile)} /mi`,
    speedKmh: +(distanceKm / (totalSeconds / 3600)).toFixed(2),
    speedMph: +((distanceKm / 1.609344) / (totalSeconds / 3600)).toFixed(2),
    predictions: [
      { race: "5K", time: fmt(secPerKm * 5) },
      { race: "10K", time: fmt(secPerKm * 10) },
      { race: "Half Marathon", time: fmt(secPerKm * 21.0975) },
      { race: "Marathon", time: fmt(secPerKm * 42.195) },
    ],
  };
}

export function calculateDpiPrintSize(widthPx: number, heightPx: number, dpi: number) {
  const safeDpi = Math.max(1, dpi);
  const widthIn = widthPx / safeDpi;
  const heightIn = heightPx / safeDpi;
  return {
    widthIn: +widthIn.toFixed(2),
    heightIn: +heightIn.toFixed(2),
    widthCm: +(widthIn * 2.54).toFixed(2),
    heightCm: +(heightIn * 2.54).toFixed(2),
    megapixels: +((widthPx * heightPx) / 1_000_000).toFixed(2),
  };
}

export function calculateResolutionMetrics(widthPx: number, heightPx: number, diagonalInches: number) {
  const totalPixels = widthPx * heightPx;
  const g = gcdInt(widthPx, heightPx);
  const ppi = diagonalInches > 0 ? Math.sqrt(widthPx * widthPx + heightPx * heightPx) / diagonalInches : 0;
  return {
    totalPixels,
    megapixels: +(totalPixels / 1_000_000).toFixed(2),
    aspectRatio: `${widthPx / g}:${heightPx / g}`,
    ppi: +ppi.toFixed(1),
    dotPitchMm: ppi > 0 ? +(25.4 / ppi).toFixed(4) : 0,
  };
}
