// Pure TypeScript data engines: YAML parser/emitter, XML well-formedness validator,
// JSONPath evaluator, semantic JSON diff, JSON Schema Draft-07 inferrer,
// SQL INSERT / IN clause generators, and deterministic mock data generator.

export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

// ============================================================================
// 1. YAML 1.2 Indentation-Aware Parser & Emitter
// ============================================================================

interface YamlLine {
  lineNo: number;
  indent: number;
  raw: string;
  content: string;
}

function stripYamlComment(text: string): string {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle && text[i - 1] !== "\\") {
      inDouble = !inDouble;
    } else if (ch === "#" && !inSingle && !inDouble && (i === 0 || /\s/.test(text[i - 1]))) {
      return text.slice(0, i).trimEnd();
    }
  }
  return text.trimEnd();
}

function splitTopLevel(input: string, sep: string): string[] {
  const parts: string[] = [];
  let cur = "";
  let depthSquare = 0;
  let depthCurly = 0;
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle && input[i - 1] !== "\\") inDouble = !inDouble;
    else if (!inSingle && !inDouble) {
      if (ch === "[") depthSquare++;
      else if (ch === "]") depthSquare--;
      else if (ch === "{") depthCurly++;
      else if (ch === "}") depthCurly--;
      else if (ch === sep && depthSquare === 0 && depthCurly === 0) {
        parts.push(cur.trim());
        cur = "";
        continue;
      }
    }
    cur += ch;
  }
  if (cur.trim().length > 0) parts.push(cur.trim());
  return parts;
}

function findUnquotedColon(text: string): number {
  let inSingle = false;
  let inDouble = false;
  let depthSquare = 0;
  let depthCurly = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle && text[i - 1] !== "\\") inDouble = !inDouble;
    else if (!inSingle && !inDouble) {
      if (ch === "[") depthSquare++;
      else if (ch === "]") depthSquare--;
      else if (ch === "{") depthCurly++;
      else if (ch === "}") depthCurly--;
      else if (ch === ":" && depthSquare === 0 && depthCurly === 0) {
        const next = text[i + 1];
        if (next === undefined || next === " " || next === "\t") return i;
      }
    }
  }
  return -1;
}

function parseYamlScalar(raw: string, lineNo: number): JsonValue {
  const s = raw.trim();
  if (s === "" || s === "null" || s === "~" || s === "Null" || s === "NULL") return null;
  if (s === "true" || s === "True" || s === "TRUE") return true;
  if (s === "false" || s === "False" || s === "FALSE") return false;

  if (s.startsWith('"')) {
    if (!s.endsWith('"') || s.length < 2) {
      throw new Error(`Line ${lineNo}: Unterminated double-quoted string.`);
    }
    try {
      return JSON.parse(s) as string;
    } catch {
      throw new Error(`Line ${lineNo}: Invalid escape sequence in double-quoted string.`);
    }
  }
  if (s.startsWith("'")) {
    if (!s.endsWith("'") || s.length < 2) {
      throw new Error(`Line ${lineNo}: Unterminated single-quoted string.`);
    }
    return s.slice(1, -1).replace(/''/g, "'");
  }

  if (s.startsWith("[")) {
    if (!s.endsWith("]")) throw new Error(`Line ${lineNo}: Unterminated inline array '['.`);
    const inner = s.slice(1, -1).trim();
    if (!inner) return [];
    return splitTopLevel(inner, ",").map((item) => parseYamlScalar(item, lineNo));
  }

  if (s.startsWith("{")) {
    if (!s.endsWith("}")) throw new Error(`Line ${lineNo}: Unterminated inline object '{'.`);
    const inner = s.slice(1, -1).trim();
    if (!inner) return {};
    const obj: Record<string, JsonValue> = {};
    for (const entry of splitTopLevel(inner, ",")) {
      const colonIdx = findUnquotedColon(entry);
      if (colonIdx === -1) throw new Error(`Line ${lineNo}: Expected 'key: value' inside inline mapping.`);
      const k = String(parseYamlScalar(entry.slice(0, colonIdx), lineNo));
      const v = parseYamlScalar(entry.slice(colonIdx + 1), lineNo);
      obj[k] = v;
    }
    return obj;
  }

  if (/^[+-]?(?:0|[1-9]\d*)$/.test(s)) return Number(s);
  if (/^[+-]?(?:0|[1-9]\d*)\.\d+(?:[eE][+-]?\d+)?$/.test(s)) return Number(s);
  if (/^0x[0-9a-fA-F]+$/.test(s)) return parseInt(s, 16);

  return s;
}

export function parseYaml(input: string): { value?: JsonValue; error?: string } {
  const trimmed = input.trim();
  if (!trimmed) return { error: "Enter YAML content to parse." };

  const rawLines = input.replace(/\r\n/g, "\n").split("\n");
  const lines: YamlLine[] = [];

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    if (/^\t+/.test(line)) {
      return { error: `Line ${i + 1}: Tabs are not allowed for YAML indentation. Use spaces.` };
    }
    const stripped = stripYamlComment(line);
    if (!stripped.trim() || stripped.trim() === "---" || stripped.trim() === "...") continue;
    const indent = stripped.length - stripped.trimStart().length;
    lines.push({ lineNo: i + 1, indent, raw: line, content: stripped.trim() });
  }

  if (lines.length === 0) return { value: null };

  let cursor = 0;

  const parseBlockScalar = (parentIndent: number, style: "|" | ">"): string => {
    const chunks: Array<{ indent: number; text: string }> = [];
    let baseIndent = -1;
    // Collect directly from rawLines starting after current lineNo
    const startRawIdx = lines[cursor - 1].lineNo; // 0-based index of next line in rawLines
    let rawIdx = startRawIdx;
    while (rawIdx < rawLines.length) {
      const rl = rawLines[rawIdx];
      if (!rl.trim()) {
        chunks.push({ indent: baseIndent === -1 ? parentIndent + 1 : baseIndent, text: "" });
        rawIdx++;
        continue;
      }
      const ind = rl.length - rl.trimStart().length;
      if (ind <= parentIndent) break;
      if (baseIndent === -1) baseIndent = ind;
      chunks.push({ indent: ind, text: rl.slice(Math.min(ind, baseIndent)) });
      rawIdx++;
    }
    // Advance cursor past consumed non-empty lines
    while (cursor < lines.length && lines[cursor].lineNo <= rawIdx) {
      cursor++;
    }
    while (chunks.length > 0 && chunks[chunks.length - 1].text === "") chunks.pop();
    if (style === "|") return chunks.map((c) => c.text).join("\n");
    return chunks
      .map((c) => c.text)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  };

  const parseNode = (minIndent: number): JsonValue => {
    const first = lines[cursor];
    if (!first) return null;

    // Block sequence
    if (first.content === "-" || first.content.startsWith("- ")) {
      const seqIndent = first.indent;
      const arr: JsonValue[] = [];
      while (cursor < lines.length) {
        const cur = lines[cursor];
        if (cur.indent < seqIndent) break;
        if (cur.indent > seqIndent) {
          throw new Error(`Line ${cur.lineNo}: Unexpected indentation in YAML list.`);
        }
        if (!(cur.content === "-" || cur.content.startsWith("- "))) break;

        const rest = cur.content.slice(1).trim();
        cursor++;

        if (!rest) {
          if (cursor < lines.length && lines[cursor].indent > seqIndent) {
            arr.push(parseNode(lines[cursor].indent));
          } else {
            arr.push(null);
          }
          continue;
        }

        if (rest === "|" || rest === ">") {
          arr.push(parseBlockScalar(seqIndent, rest));
          continue;
        }

        // Inline mapping inside list item: `- key: value` followed by indented keys
        const colonIdx = findUnquotedColon(rest);
        if (colonIdx !== -1 && !rest.startsWith("{") && !rest.startsWith("[")) {
          const itemObj: Record<string, JsonValue> = {};
          const k = String(parseYamlScalar(rest.slice(0, colonIdx), cur.lineNo));
          const valPart = rest.slice(colonIdx + 1).trim();
          const itemIndent = seqIndent + 2;
          if (!valPart) {
            if (cursor < lines.length && lines[cursor].indent > itemIndent) {
              itemObj[k] = parseNode(lines[cursor].indent);
            } else {
              itemObj[k] = null;
            }
          } else if (valPart === "|" || valPart === ">") {
            itemObj[k] = parseBlockScalar(itemIndent, valPart);
          } else {
            itemObj[k] = parseYamlScalar(valPart, cur.lineNo);
          }

          while (cursor < lines.length && lines[cursor].indent >= itemIndent) {
            const sub = lines[cursor];
            if (sub.indent > itemIndent) {
              throw new Error(`Line ${sub.lineNo}: Unexpected indentation in list mapping item.`);
            }
            const subColon = findUnquotedColon(sub.content);
            if (subColon === -1) break;
            const sk = String(parseYamlScalar(sub.content.slice(0, subColon), sub.lineNo));
            const sv = sub.content.slice(subColon + 1).trim();
            cursor++;
            if (!sv) {
              if (cursor < lines.length && lines[cursor].indent > itemIndent) {
                itemObj[sk] = parseNode(lines[cursor].indent);
              } else {
                itemObj[sk] = null;
              }
            } else if (sv === "|" || sv === ">") {
              itemObj[sk] = parseBlockScalar(itemIndent, sv);
            } else {
              itemObj[sk] = parseYamlScalar(sv, sub.lineNo);
            }
          }
          arr.push(itemObj);
        } else {
          arr.push(parseYamlScalar(rest, cur.lineNo));
        }
      }
      return arr;
    }

    // Block mapping
    const colonCheck = findUnquotedColon(first.content);
    if (colonCheck !== -1 && !first.content.startsWith("{") && !first.content.startsWith("[")) {
      const mapIndent = first.indent;
      const obj: Record<string, JsonValue> = {};
      while (cursor < lines.length) {
        const cur = lines[cursor];
        if (cur.indent < mapIndent) break;
        if (cur.indent > mapIndent) {
          throw new Error(`Line ${cur.lineNo}: Unexpected indentation (${cur.indent} spaces; expected ${mapIndent}).`);
        }
        const colonIdx = findUnquotedColon(cur.content);
        if (colonIdx === -1) {
          throw new Error(`Line ${cur.lineNo}: Expected 'key: value' mapping entry.`);
        }
        const rawKey = cur.content.slice(0, colonIdx).trim();
        if (!rawKey) throw new Error(`Line ${cur.lineNo}: Empty mapping key.`);
        const key = String(parseYamlScalar(rawKey, cur.lineNo));
        const valPart = cur.content.slice(colonIdx + 1).trim();
        cursor++;

        if (!valPart) {
          if (cursor < lines.length && lines[cursor].indent > mapIndent) {
            obj[key] = parseNode(lines[cursor].indent);
          } else if (
            cursor < lines.length &&
            lines[cursor].indent === mapIndent &&
            (lines[cursor].content === "-" || lines[cursor].content.startsWith("- "))
          ) {
            obj[key] = parseNode(mapIndent);
          } else {
            obj[key] = null;
          }
        } else if (valPart === "|" || valPart === ">") {
          obj[key] = parseBlockScalar(mapIndent, valPart);
        } else {
          obj[key] = parseYamlScalar(valPart, cur.lineNo);
        }
      }
      return obj;
    }

    // Single scalar or flow value
    if (first.indent < minIndent) return null;
    cursor++;
    return parseYamlScalar(first.content, first.lineNo);
  };

  try {
    const value = parseNode(lines[0].indent);
    if (cursor < lines.length) {
      return { error: `Line ${lines[cursor].lineNo}: Unexpected trailing content "${lines[cursor].content}".` };
    }
    return { value };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Invalid YAML syntax." };
  }
}

function formatYamlScalar(value: JsonValue): string {
  if (value === null) return "null";
  if (typeof value === "boolean" || typeof value === "number") return String(value);
  const str = String(value);
  if (str === "") return '""';
  if (
    /^(true|false|null|~|\d+(\.\d+)?)$/i.test(str) ||
    /[:#\[\]{}&*!|>'"%@`,?]/.test(str) ||
    /^\s|\s$/.test(str) ||
    str.includes("\n")
  ) {
    return JSON.stringify(str);
  }
  return str;
}

export function stringifyYaml(value: JsonValue, indentSize = 2, level = 0): string {
  const pad = " ".repeat(level * indentSize);
  if (value === null || typeof value !== "object") return formatYamlScalar(value);

  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    return value
      .map((item) => {
        if (item !== null && typeof item === "object") {
          if (Array.isArray(item) && item.length === 0) return `${pad}- []`;
          if (!Array.isArray(item) && Object.keys(item).length === 0) return `${pad}- {}`;
          const nested = stringifyYaml(item, indentSize, level + 1);
          const firstLine = nested.slice((level + 1) * indentSize);
          return `${pad}- ${firstLine}`;
        }
        return `${pad}- ${formatYamlScalar(item)}`;
      })
      .join("\n");
  }

  const entries = Object.entries(value);
  if (entries.length === 0) return "{}";
  return entries
    .map(([k, v]) => {
      const safeKey = /^[a-zA-Z0-9_.-]+$/.test(k) ? k : JSON.stringify(k);
      if (v !== null && typeof v === "object") {
        if (Array.isArray(v) && v.length === 0) return `${pad}${safeKey}: []`;
        if (!Array.isArray(v) && Object.keys(v).length === 0) return `${pad}${safeKey}: {}`;
        return `${pad}${safeKey}:\n${stringifyYaml(v, indentSize, level + 1)}`;
      }
      return `${pad}${safeKey}: ${formatYamlScalar(v)}`;
    })
    .join("\n");
}

export function formatYaml(input: string, indent = 2): { output: string; json?: string; error?: string } {
  const parsed = parseYaml(input);
  if (parsed.error) return { output: "", error: parsed.error };
  const val = parsed.value ?? null;
  return {
    output: stringifyYaml(val, indent),
    json: JSON.stringify(val, null, indent),
  };
}

export function jsonToYaml(input: string, indent = 2): { output: string; error?: string } {
  try {
    const parsed = JSON.parse(input) as JsonValue;
    return { output: stringifyYaml(parsed, indent) };
  } catch (e) {
    return { output: "", error: e instanceof Error ? `Invalid JSON: ${e.message}` : "Invalid JSON." };
  }
}

export function yamlToJson(input: string, indent = 2): { output: string; error?: string } {
  const parsed = parseYaml(input);
  if (parsed.error) return { output: "", error: parsed.error };
  return { output: JSON.stringify(parsed.value ?? null, null, indent) };
}

// ============================================================================
// 2. XML Well-Formedness Validator (Proper Tokenizer & Tag-Stack Checker)
// ============================================================================

export interface XmlValidationReport {
  valid: boolean;
  error?: string;
  line?: number;
  column?: number;
  rootTag?: string;
  elementCount: number;
  attributeCount: number;
  maxDepth: number;
}

export function validateXml(xml: string): XmlValidationReport {
  const trimmed = xml.trim();
  if (!trimmed) {
    return { valid: false, error: "Enter XML content to validate.", elementCount: 0, attributeCount: 0, maxDepth: 0 };
  }

  let i = 0;
  let line = 1;
  let col = 1;
  const stack: Array<{ name: string; line: number }> = [];
  let rootCount = 0;
  let rootTag: string | undefined;
  let elementCount = 0;
  let attributeCount = 0;
  let maxDepth = 0;

  const advance = (count = 1) => {
    for (let k = 0; k < count && i < xml.length; k++) {
      if (xml[i] === "\n") {
        line++;
        col = 1;
      } else {
        col++;
      }
      i++;
    }
  };

  const fail = (msg: string): XmlValidationReport => ({
    valid: false,
    error: `Line ${line}, Col ${col}: ${msg}`,
    line,
    column: col,
    elementCount,
    attributeCount,
    maxDepth,
  });

  while (i < xml.length) {
    if (xml[i] !== "<") {
      if (stack.length === 0 && !/\s/.test(xml[i])) {
        return fail("Unexpected text content outside the root XML element.");
      }
      if (xml[i] === "&") {
        const semi = xml.indexOf(";", i + 1);
        const entity = semi !== -1 ? xml.slice(i, semi + 1) : "";
        if (!/^&(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);$/.test(entity)) {
          return fail("Unescaped '&' or malformed XML entity reference.");
        }
      }
      advance();
      continue;
    }

    // Comment
    if (xml.startsWith("<!--", i)) {
      const end = xml.indexOf("-->", i + 4);
      if (end === -1) return fail("Unterminated XML comment '<!--'.");
      if (xml.slice(i + 4, end).includes("--")) return fail("Double hyphen '--' is forbidden inside XML comments.");
      advance(end + 3 - i);
      continue;
    }

    // CDATA
    if (xml.startsWith("<![CDATA[", i)) {
      if (stack.length === 0) return fail("CDATA section cannot appear outside the root element.");
      const end = xml.indexOf("]]>", i + 9);
      if (end === -1) return fail("Unterminated CDATA section.");
      advance(end + 3 - i);
      continue;
    }

    // Processing instruction <?xml ... ?>
    if (xml.startsWith("<?", i)) {
      const end = xml.indexOf("?>", i + 2);
      if (end === -1) return fail("Unterminated processing instruction '<?'.");
      advance(end + 2 - i);
      continue;
    }

    // DOCTYPE
    if (xml.startsWith("<!DOCTYPE", i)) {
      const end = xml.indexOf(">", i + 9);
      if (end === -1) return fail("Unterminated DOCTYPE declaration.");
      advance(end + 1 - i);
      continue;
    }

    // Closing tag </name>
    if (xml.startsWith("</", i)) {
      advance(2);
      const nameMatch = /^[A-Za-z_][\w:.-]*/.exec(xml.slice(i));
      if (!nameMatch) return fail("Invalid closing tag name.");
      const tagName = nameMatch[0];
      advance(tagName.length);
      while (i < xml.length && /\s/.test(xml[i])) advance();
      if (xml[i] !== ">") return fail(`Expected '>' to close </${tagName}>.`);
      advance();

      const top = stack.pop();
      if (!top) return fail(`Unexpected closing tag </${tagName}> with no matching opening tag.`);
      if (top.name !== tagName) {
        return fail(`Mismatched closing tag </${tagName}>; expected </${top.name}> (opened on line ${top.line}).`);
      }
      continue;
    }

    // Opening or self-closing tag
    advance(); // '<'
    const nameMatch = /^[A-Za-z_][\w:.-]*/.exec(xml.slice(i));
    if (!nameMatch) return fail("Invalid XML tag name.");
    const tagName = nameMatch[0];
    const openLine = line;
    advance(tagName.length);

    if (stack.length === 0) {
      rootCount++;
      if (rootCount > 1) return fail(`Multiple root elements found (<${tagName}> after <${rootTag}>).`);
      rootTag = tagName;
    }

    const seenAttrs = new Set<string>();
    let selfClosing = false;

    while (i < xml.length) {
      let hadSpace = false;
      while (i < xml.length && /\s/.test(xml[i])) {
        hadSpace = true;
        advance();
      }
      if (xml.startsWith("/>", i)) {
        selfClosing = true;
        advance(2);
        break;
      }
      if (xml[i] === ">") {
        advance();
        break;
      }
      if (!hadSpace) return fail(`Missing whitespace before attribute in <${tagName}>.`);
      const attrMatch = /^[A-Za-z_][\w:.-]*/.exec(xml.slice(i));
      if (!attrMatch) return fail(`Malformed attribute inside <${tagName}>.`);
      const attrName = attrMatch[0];
      if (seenAttrs.has(attrName)) return fail(`Duplicate attribute '${attrName}' on <${tagName}>.`);
      seenAttrs.add(attrName);
      attributeCount++;
      advance(attrName.length);
      while (i < xml.length && /\s/.test(xml[i])) advance();
      if (xml[i] !== "=") return fail(`Expected '=' after attribute '${attrName}'.`);
      advance();
      while (i < xml.length && /\s/.test(xml[i])) advance();
      const quote = xml[i];
      if (quote !== '"' && quote !== "'") return fail(`Attribute '${attrName}' value must be quoted.`);
      advance();
      const closeQ = xml.indexOf(quote, i);
      if (closeQ === -1) return fail(`Unterminated attribute value for '${attrName}'.`);
      const attrVal = xml.slice(i, closeQ);
      if (attrVal.includes("<")) return fail(`Attribute '${attrName}' cannot contain '<'.`);
      advance(closeQ - i + 1);
    }

    elementCount++;
    if (!selfClosing) {
      stack.push({ name: tagName, line: openLine });
      maxDepth = Math.max(maxDepth, stack.length);
    } else {
      maxDepth = Math.max(maxDepth, stack.length + 1);
    }
  }

  if (stack.length > 0) {
    const unclosed = stack[stack.length - 1];
    return fail(`Unclosed tag <${unclosed.name}> opened on line ${unclosed.line}.`);
  }
  if (rootCount === 0) {
    return fail("No XML root element found.");
  }

  return { valid: true, rootTag, elementCount, attributeCount, maxDepth };
}

// ============================================================================
// 3. JSONPath Evaluator ($.a.b[*], ..key, [start:end], [?(@.x > 10)])
// ============================================================================

export interface JsonPathMatch {
  path: string;
  value: JsonValue;
}

function evalFilterPredicate(item: JsonValue, expr: string): boolean {
  if (item === null || typeof item !== "object" || Array.isArray(item)) return false;
  const trimmed = expr.trim();
  const cmp = /^@\.([A-Za-z0-9_$.-]+)\s*(==|!=|<=|>=|<|>)\s*(.+)$/.exec(trimmed);
  if (cmp) {
    const propPath = cmp[1].split(".");
    let cur: JsonValue = item;
    for (const seg of propPath) {
      if (cur && typeof cur === "object" && !Array.isArray(cur) && seg in cur) {
        cur = cur[seg];
      } else {
        cur = null;
        break;
      }
    }
    const op = cmp[2];
    const rhsRaw = cmp[3].trim();
    let rhs: JsonValue = rhsRaw;
    if (
      (rhsRaw.startsWith("'") && rhsRaw.endsWith("'")) ||
      (rhsRaw.startsWith('"') && rhsRaw.endsWith('"'))
    ) {
      rhs = rhsRaw.slice(1, -1);
    } else if (rhsRaw === "true") rhs = true;
    else if (rhsRaw === "false") rhs = false;
    else if (rhsRaw === "null") rhs = null;
    else if (!Number.isNaN(Number(rhsRaw))) rhs = Number(rhsRaw);

    switch (op) {
      case "==":
        return cur === rhs;
      case "!=":
        return cur !== rhs;
      case "<":
        return typeof cur === "number" && typeof rhs === "number" && cur < rhs;
      case "<=":
        return typeof cur === "number" && typeof rhs === "number" && cur <= rhs;
      case ">":
        return typeof cur === "number" && typeof rhs === "number" && cur > rhs;
      case ">=":
        return typeof cur === "number" && typeof rhs === "number" && cur >= rhs;
      default:
        return false;
    }
  }
  const exists = /^@\.([A-Za-z0-9_$-]+)$/.exec(trimmed);
  if (exists) {
    return exists[1] in item && item[exists[1]] !== null && item[exists[1]] !== false;
  }
  return false;
}

export function evaluateJsonPath(
  jsonText: string,
  expression: string,
): { matches: JsonPathMatch[]; error?: string } {
  let root: JsonValue;
  try {
    root = JSON.parse(jsonText) as JsonValue;
  } catch (e) {
    return { matches: [], error: e instanceof Error ? `Invalid JSON: ${e.message}` : "Invalid JSON." };
  }

  const expr = expression.trim();
  if (!expr.startsWith("$")) {
    return { matches: [], error: "JSONPath expression must start with '$'." };
  }

  type Token =
    | { kind: "prop"; key: string; recursive: boolean }
    | { kind: "wildcard"; recursive: boolean }
    | { kind: "index"; index: number }
    | { kind: "slice"; start: number | null; end: number | null }
    | { kind: "filter"; expr: string };

  const tokens: Token[] = [];
  let i = 1;
  while (i < expr.length) {
    if (expr.startsWith("..", i)) {
      i += 2;
      if (expr[i] === "*") {
        tokens.push({ kind: "wildcard", recursive: true });
        i++;
      } else {
        const m = /^[A-Za-z0-9_$-]+/.exec(expr.slice(i));
        if (!m) return { matches: [], error: `Unexpected token after '..' at index ${i}.` };
        tokens.push({ kind: "prop", key: m[0], recursive: true });
        i += m[0].length;
      }
    } else if (expr[i] === ".") {
      i++;
      if (expr[i] === "*") {
        tokens.push({ kind: "wildcard", recursive: false });
        i++;
      } else {
        const m = /^[A-Za-z0-9_$-]+/.exec(expr.slice(i));
        if (!m) return { matches: [], error: `Unexpected token after '.' at index ${i}.` };
        tokens.push({ kind: "prop", key: m[0], recursive: false });
        i += m[0].length;
      }
    } else if (expr[i] === "[") {
      const close = expr.indexOf("]", i + 1);
      if (close === -1) return { matches: [], error: "Unclosed '[' bracket in JSONPath." };
      const inner = expr.slice(i + 1, close).trim();
      i = close + 1;
      if (inner === "*") {
        tokens.push({ kind: "wildcard", recursive: false });
      } else if (inner.startsWith("?(") && inner.endsWith(")")) {
        tokens.push({ kind: "filter", expr: inner.slice(2, -1) });
      } else if (
        (inner.startsWith("'") && inner.endsWith("'")) ||
        (inner.startsWith('"') && inner.endsWith('"'))
      ) {
        tokens.push({ kind: "prop", key: inner.slice(1, -1), recursive: false });
      } else if (inner.includes(":")) {
        const [s, e] = inner.split(":");
        tokens.push({
          kind: "slice",
          start: s.trim() === "" ? null : Number(s),
          end: e.trim() === "" ? null : Number(e),
        });
      } else if (/^-?\d+$/.test(inner)) {
        tokens.push({ kind: "index", index: Number(inner) });
      } else {
        return { matches: [], error: `Unsupported bracket selector '[${inner}]'.` };
      }
    } else {
      return { matches: [], error: `Unexpected character '${expr[i]}' at index ${i}.` };
    }
  }

  let current: JsonPathMatch[] = [{ path: "$", value: root }];

  const collectRecursive = (node: JsonPathMatch, out: JsonPathMatch[]) => {
    out.push(node);
    if (Array.isArray(node.value)) {
      node.value.forEach((v, idx) => collectRecursive({ path: `${node.path}[${idx}]`, value: v }, out));
    } else if (node.value && typeof node.value === "object") {
      Object.entries(node.value).forEach(([k, v]) =>
        collectRecursive({ path: `${node.path}.${k}`, value: v }, out),
      );
    }
  };

  for (const tok of tokens) {
    const next: JsonPathMatch[] = [];
    for (const item of current) {
      if (tok.kind === "prop") {
        if (tok.recursive) {
          const all: JsonPathMatch[] = [];
          collectRecursive(item, all);
          for (const desc of all) {
            if (desc.value && typeof desc.value === "object" && !Array.isArray(desc.value) && tok.key in desc.value) {
              next.push({ path: `${desc.path}.${tok.key}`, value: desc.value[tok.key] });
            }
          }
        } else if (item.value && typeof item.value === "object" && !Array.isArray(item.value) && tok.key in item.value) {
          next.push({ path: `${item.path}.${tok.key}`, value: item.value[tok.key] });
        }
      } else if (tok.kind === "wildcard") {
        const pool = tok.recursive
          ? (() => {
              const all: JsonPathMatch[] = [];
              collectRecursive(item, all);
              return all;
            })()
          : [item];
        for (const node of pool) {
          if (Array.isArray(node.value)) {
            node.value.forEach((v, idx) => next.push({ path: `${node.path}[${idx}]`, value: v }));
          } else if (node.value && typeof node.value === "object") {
            Object.entries(node.value).forEach(([k, v]) =>
              next.push({ path: `${node.path}.${k}`, value: v }),
            );
          }
        }
      } else if (tok.kind === "index") {
        if (Array.isArray(item.value)) {
          const idx = tok.index < 0 ? item.value.length + tok.index : tok.index;
          if (idx >= 0 && idx < item.value.length) {
            next.push({ path: `${item.path}[${idx}]`, value: item.value[idx] });
          }
        }
      } else if (tok.kind === "slice") {
        if (Array.isArray(item.value)) {
          const start = tok.start ?? 0;
          const end = tok.end ?? item.value.length;
          const normStart = start < 0 ? Math.max(0, item.value.length + start) : Math.min(item.value.length, start);
          const normEnd = end < 0 ? Math.max(0, item.value.length + end) : Math.min(item.value.length, end);
          for (let idx = normStart; idx < normEnd; idx++) {
            next.push({ path: `${item.path}[${idx}]`, value: item.value[idx] });
          }
        }
      } else if (tok.kind === "filter") {
        if (Array.isArray(item.value)) {
          item.value.forEach((v, idx) => {
            if (evalFilterPredicate(v, tok.expr)) {
              next.push({ path: `${item.path}[${idx}]`, value: v });
            }
          });
        }
      }
    }
    current = next;
  }

  return { matches: current };
}

// ============================================================================
// 4. Semantic JSON Diff (Order-Independent Keys)
// ============================================================================

export interface JsonDiffEntry {
  path: string;
  kind: "added" | "removed" | "changed";
  before?: JsonValue;
  after?: JsonValue;
}

export function diffJsonStrings(
  leftText: string,
  rightText: string,
): { diffs: JsonDiffEntry[]; equal: boolean; error?: string } {
  let a: JsonValue;
  let b: JsonValue;
  try {
    a = JSON.parse(leftText) as JsonValue;
  } catch (e) {
    return { diffs: [], equal: false, error: `Left JSON error: ${e instanceof Error ? e.message : "Invalid JSON"}` };
  }
  try {
    b = JSON.parse(rightText) as JsonValue;
  } catch (e) {
    return { diffs: [], equal: false, error: `Right JSON error: ${e instanceof Error ? e.message : "Invalid JSON"}` };
  }

  const diffs: JsonDiffEntry[] = [];

  const walk = (x: JsonValue, y: JsonValue, path: string) => {
    if (x === y) return;
    if (
      x === null ||
      y === null ||
      typeof x !== "object" ||
      typeof y !== "object" ||
      Array.isArray(x) !== Array.isArray(y)
    ) {
      diffs.push({ path, kind: "changed", before: x, after: y });
      return;
    }

    if (Array.isArray(x) && Array.isArray(y)) {
      const maxLen = Math.max(x.length, y.length);
      for (let i = 0; i < maxLen; i++) {
        const p = `${path}[${i}]`;
        if (i >= x.length) diffs.push({ path: p, kind: "added", after: y[i] });
        else if (i >= y.length) diffs.push({ path: p, kind: "removed", before: x[i] });
        else walk(x[i], y[i], p);
      }
      return;
    }

    const ox = x as Record<string, JsonValue>;
    const oy = y as Record<string, JsonValue>;
    const keys = Array.from(new Set([...Object.keys(ox), ...Object.keys(oy)])).sort();
    for (const k of keys) {
      const p = path === "$" ? `$.${k}` : `${path}.${k}`;
      if (!(k in ox)) diffs.push({ path: p, kind: "added", after: oy[k] });
      else if (!(k in oy)) diffs.push({ path: p, kind: "removed", before: ox[k] });
      else walk(ox[k], oy[k], p);
    }
  };

  walk(a, b, "$");
  return { diffs, equal: diffs.length === 0 };
}

// ============================================================================
// 5. JSON Schema Draft-07 Inferrer
// ============================================================================

function detectStringFormat(s: string): string | undefined {
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(s)) return "date-time";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return "date";
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s)) return "uuid";
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return "email";
  if (/^https?:\/\/\S+$/.test(s)) return "uri";
  return undefined;
}

function inferNodeSchema(val: JsonValue): Record<string, unknown> {
  if (val === null) return { type: "null" };
  if (typeof val === "boolean") return { type: "boolean" };
  if (typeof val === "number") return { type: Number.isInteger(val) ? "integer" : "number" };
  if (typeof val === "string") {
    const fmt = detectStringFormat(val);
    return fmt ? { type: "string", format: fmt } : { type: "string" };
  }
  if (Array.isArray(val)) {
    if (val.length === 0) return { type: "array", items: {} };
    const itemSchemas = val.map(inferNodeSchema);
    const allObjects = itemSchemas.every((s) => s.type === "object");
    if (allObjects) {
      const mergedProps: Record<string, unknown> = {};
      const keyCounts: Record<string, number> = {};
      for (const sch of itemSchemas) {
        const props = (sch.properties ?? {}) as Record<string, unknown>;
        for (const [k, v] of Object.entries(props)) {
          mergedProps[k] = v;
          keyCounts[k] = (keyCounts[k] ?? 0) + 1;
        }
      }
      const required = Object.entries(keyCounts)
        .filter(([, count]) => count === itemSchemas.length)
        .map(([k]) => k);
      return {
        type: "array",
        items: { type: "object", properties: mergedProps, ...(required.length ? { required } : {}) },
      };
    }
    const uniqueTypes = Array.from(new Set(itemSchemas.map((s) => String(s.type))));
    if (uniqueTypes.length === 1) return { type: "array", items: itemSchemas[0] };
    return { type: "array", items: { type: uniqueTypes } };
  }

  const properties: Record<string, unknown> = {};
  const required: string[] = [];
  for (const [k, v] of Object.entries(val)) {
    properties[k] = inferNodeSchema(v);
    if (v !== null) required.push(k);
  }
  return {
    type: "object",
    properties,
    ...(required.length ? { required } : {}),
    additionalProperties: false,
  };
}

export function inferJsonSchema(jsonText: string, title = "GeneratedSchema"): { output: string; error?: string } {
  try {
    const parsed = JSON.parse(jsonText) as JsonValue;
    const schema = {
      $schema: "http://json-schema.org/draft-07/schema#",
      title,
      ...inferNodeSchema(parsed),
    };
    return { output: JSON.stringify(schema, null, 2) };
  } catch (e) {
    return { output: "", error: e instanceof Error ? `Invalid JSON: ${e.message}` : "Invalid JSON." };
  }
}

// ============================================================================
// 6. SQL INSERT & SQL IN Clause Generators
// ============================================================================

export type SqlDialect = "postgresql" | "mysql" | "sqlite" | "sqlserver";

function quoteIdent(name: string, dialect: SqlDialect): string {
  const clean = name.replace(/["`[\]]/g, "");
  if (dialect === "mysql") return `\`${clean}\``;
  if (dialect === "sqlserver") return `[${clean}]`;
  return `"${clean}"`;
}

function sqlLiteral(val: unknown): string {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "number") return Number.isFinite(val) ? String(val) : "NULL";
  if (typeof val === "boolean") return val ? "TRUE" : "FALSE";
  if (typeof val === "object") return `'${JSON.stringify(val).replace(/'/g, "''")}'`;
  return `'${String(val).replace(/'/g, "''")}'`;
}

export function jsonToSqlInserts(
  jsonText: string,
  options: { tableName?: string; dialect?: SqlDialect; batchSize?: number } = {},
): { output: string; rowCount: number; error?: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (e) {
    return { output: "", rowCount: 0, error: e instanceof Error ? `Invalid JSON: ${e.message}` : "Invalid JSON." };
  }

  const rows = Array.isArray(parsed) ? parsed : [parsed];
  const objects = rows.filter((r): r is Record<string, unknown> => !!r && typeof r === "object" && !Array.isArray(r));
  if (objects.length === 0) {
    return { output: "", rowCount: 0, error: "Provide a JSON object or an array of JSON objects." };
  }

  const dialect = options.dialect ?? "postgresql";
  const table = quoteIdent(options.tableName?.trim() || "records", dialect);
  const cols = Array.from(new Set(objects.flatMap((o) => Object.keys(o))));
  const quotedCols = cols.map((c) => quoteIdent(c, dialect)).join(", ");
  const batch = Math.max(1, Math.min(500, Math.round(options.batchSize ?? 50)));

  const statements: string[] = [];
  for (let i = 0; i < objects.length; i += batch) {
    const slice = objects.slice(i, i + batch);
    const values = slice
      .map((row) => `  (${cols.map((c) => sqlLiteral(row[c])).join(", ")})`)
      .join(",\n");
    statements.push(`INSERT INTO ${table} (${quotedCols})\nVALUES\n${values};`);
  }

  return { output: statements.join("\n\n"), rowCount: objects.length };
}

export function buildSqlInClause(
  input: string,
  options: {
    columnName?: string;
    quoteMode?: "auto" | "string" | "number";
    dedupe?: boolean;
    multiline?: boolean;
  } = {},
): { output: string; count: number; error?: string } {
  const rawTokens = input
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (rawTokens.length === 0) {
    return { output: "", count: 0, error: "Enter one or more values separated by new lines or commas." };
  }

  const items = options.dedupe !== false ? Array.from(new Set(rawTokens)) : rawTokens;
  const mode = options.quoteMode ?? "auto";
  const formatted = items.map((val) => {
    const isNum = /^-?\d+(?:\.\d+)?$/.test(val);
    if (mode === "number" || (mode === "auto" && isNum)) {
      return isNum ? val : sqlLiteral(val);
    }
    return `'${val.replace(/'/g, "''")}'`;
  });

  const body = options.multiline ? `\n  ${formatted.join(",\n  ")}\n` : formatted.join(", ");
  const col = options.columnName?.trim();
  const clause = col ? `${col} IN (${body})` : `IN (${body})`;
  return { output: clause, count: items.length };
}

// ============================================================================
// 7. Deterministic Seeded Mock Data Generator (JSON & CSV)
// ============================================================================

export type MockFieldType =
  | "id"
  | "uuid"
  | "fullName"
  | "email"
  | "company"
  | "country"
  | "city"
  | "role"
  | "status"
  | "price"
  | "boolean"
  | "date"
  | "ipv4"
  | "phone";

export interface MockFieldSpec {
  name: string;
  type: MockFieldType;
}

const FIRST_NAMES = ["Ada", "Grace", "Linus", "Maya", "Liam", "Nora", "Devon", "Sora", "Kofi", "Elena", "Tariq", "Hannah"];
const LAST_NAMES = ["Lovelace", "Hopper", "Chen", "Patel", "Okafor", "Lindqvist", "Morales", "Kowalski", "Nakamura", "Brooks", "Silva", "Kerr"];
const COMPANIES = ["Northstar Labs", "Helios Systems", "Redwood Cloud", "Kestrel Works", "Cobalt Data", "Veridian IO", "Loomis Logic", "Signal Craft"];
const CITIES = ["Austin", "London", "Tokyo", "Toronto", "Berlin", "Singapore", "Dublin", "Sydney"];
const COUNTRIES = ["United States", "United Kingdom", "Japan", "Canada", "Germany", "Singapore", "Ireland", "Australia"];
const ROLES = ["Software Engineer", "Product Designer", "Security Analyst", "Data Architect", "Site Reliability", "Tech Lead"];
const STATUSES = ["active", "pending", "archived", "verified"];

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateMockRecords(
  fields: MockFieldSpec[],
  count = 10,
  seed = 42,
): Array<Record<string, string | number | boolean>> {
  const rng = mulberry32(seed);
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rng() * arr.length)];
  const safeCount = Math.max(1, Math.min(500, Math.round(count)));

  return Array.from({ length: safeCount }, (_, rowIdx) => {
    const first = pick(FIRST_NAMES);
    const last = pick(LAST_NAMES);
    const record: Record<string, string | number | boolean> = {};

    for (const field of fields) {
      const key = field.name.trim() || field.type;
      switch (field.type) {
        case "id":
          record[key] = rowIdx + 1;
          break;
        case "uuid": {
          const hex = (n: number) =>
            Array.from({ length: n }, () => Math.floor(rng() * 16).toString(16)).join("");
          record[key] = `${hex(8)}-${hex(4)}-4${hex(3)}-a${hex(3)}-${hex(12)}`;
          break;
        }
        case "fullName":
          record[key] = `${first} ${last}`;
          break;
        case "email":
          record[key] = `${first.toLowerCase()}.${last.toLowerCase()}${rowIdx + 1}@example.com`;
          break;
        case "company":
          record[key] = pick(COMPANIES);
          break;
        case "city":
          record[key] = pick(CITIES);
          break;
        case "country":
          record[key] = pick(COUNTRIES);
          break;
        case "role":
          record[key] = pick(ROLES);
          break;
        case "status":
          record[key] = pick(STATUSES);
          break;
        case "price":
          record[key] = Math.round((15 + rng() * 985) * 100) / 100;
          break;
        case "boolean":
          record[key] = rng() > 0.4;
          break;
        case "date": {
          const dayOffset = Math.floor(rng() * 730);
          const dt = new Date(Date.UTC(2025, 0, 1 + dayOffset));
          record[key] = dt.toISOString().slice(0, 10);
          break;
        }
        case "ipv4":
          record[key] = `192.0.2.${Math.floor(1 + rng() * 253)}`;
          break;
        case "phone":
          record[key] = `+1-555-${String(Math.floor(100 + rng() * 900))}-${String(Math.floor(1000 + rng() * 9000))}`;
          break;
      }
    }
    return record;
  });
}

export function mockRecordsToCsv(records: Array<Record<string, string | number | boolean>>): string {
  if (records.length === 0) return "";
  const headers = Object.keys(records[0]);
  const esc = (v: string | number | boolean) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(","), ...records.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\n");
}
