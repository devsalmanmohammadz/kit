// Real ISO 32000-2 AES-256 PDF encryption, decryption, password rotation, and permission restrictions
// powered by local QPDF WebAssembly (@neslinesli93/qpdf-wasm, ISC license wrapping Apache-2.0 QPDF).
// Zero external APIs, zero uploads, 100% browser-local execution.

export type QpdfPrintPermission = "none" | "low" | "full";
export type QpdfModifyPermission = "none" | "assembly" | "form" | "annotate" | "all";

export type PdfPermissionOptions = {
  print: QpdfPrintPermission;
  modify: QpdfModifyPermission;
  extract: boolean;
  accessibility: boolean;
};

export type PdfEncryptionInspection = {
  isEncrypted: boolean;
  revision?: string;
  streamMethod?: string;
  stringMethod?: string;
  permissions: {
    printLow: boolean;
    printHigh: boolean;
    modifyAssembly: boolean;
    modifyForms: boolean;
    modifyAnnotations: boolean;
    modifyOther: boolean;
    extractContent: boolean;
    extractAccessibility: boolean;
  };
  rawReport: string;
};

interface QpdfRuntimeInstance {
  callMain: (args: string[]) => number;
  FS: {
    writeFile: (path: string, data: Uint8Array) => void;
    readFile: (path: string) => Uint8Array;
  };
}

type QpdfFactory = (opts: {
  locateFile: () => string;
  noInitialRun: boolean;
  print: (text: string) => void;
  printErr: (text: string) => void;
}) => Promise<QpdfRuntimeInstance>;

let browserFactoryPromise: Promise<QpdfFactory> | null = null;

function loadBrowserQpdfFactory(): Promise<QpdfFactory> {
  if (typeof window === "undefined") {
    throw new Error("Browser QPDF loader called outside browser.");
  }
  const win = window as unknown as { Module?: QpdfFactory };
  if (typeof win.Module === "function") return Promise.resolve(win.Module);
  if (!browserFactoryPromise) {
    browserFactoryPromise = new Promise<QpdfFactory>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>('script[data-allkit-qpdf="1"]');
      if (existing && typeof win.Module === "function") {
        resolve(win.Module);
        return;
      }
      const script = document.createElement("script");
      script.src = "/qpdf.js";
      script.async = true;
      script.dataset.allkitQpdf = "1";
      script.onload = () => {
        if (typeof win.Module === "function") resolve(win.Module);
        else reject(new Error("QPDF WebAssembly module did not initialize."));
      };
      script.onerror = () => reject(new Error("Failed to load local QPDF WebAssembly runtime (/qpdf.js)."));
      document.head.appendChild(script);
    });
  }
  return browserFactoryPromise;
}

async function runQpdf(
  inputBytes: Uint8Array,
  buildArgs: (inputPath: string, outputPath: string) => string[],
  expectOutputFile = true,
): Promise<{ outputBytes?: Uint8Array; stdout: string; stderr: string; exitCode: number }> {
  if (!inputBytes || inputBytes.length < 8) {
    throw new Error("The uploaded file is empty or not a valid PDF.");
  }
  const stdoutLines: string[] = [];
  const stderrLines: string[] = [];

  let factory: QpdfFactory;
  let wasmPath: string;

  if (typeof window !== "undefined") {
    factory = await loadBrowserQpdfFactory();
    wasmPath = "/qpdf.wasm";
  } else {
    const mod = await import("@neslinesli93/qpdf-wasm");
    factory = (mod.default || mod) as unknown as QpdfFactory;
    const { createRequire } = await import("module");
    const req = createRequire(import.meta.url);
    wasmPath = req.resolve("@neslinesli93/qpdf-wasm/dist/qpdf.wasm");
  }

  let exitCode = 0;
  const origLog = console.log;
  const origErr = console.error;
  console.log = (...args: unknown[]) => {
    stdoutLines.push(args.map((a) => String(a)).join(" "));
  };
  console.error = (...args: unknown[]) => {
    stderrLines.push(args.map((a) => String(a)).join(" "));
  };

  let qpdf: QpdfRuntimeInstance;
  const inputPath = "/input.pdf";
  const outputPath = "/output.pdf";
  try {
    qpdf = await factory({
      locateFile: () => wasmPath,
      noInitialRun: true,
      print: (line: string) => stdoutLines.push(String(line)),
      printErr: (line: string) => stderrLines.push(String(line)),
    });
    qpdf.FS.writeFile(inputPath, new Uint8Array(inputBytes));
    exitCode = qpdf.callMain(buildArgs(inputPath, outputPath));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const combined = [...stderrLines, ...stdoutLines, msg].filter(Boolean).join(" ").trim();
    throw new Error(humanizeQpdfError(combined));
  } finally {
    console.log = origLog;
    console.error = origErr;
  }

  const stdout = stdoutLines.join("\n").trim();
  const stderr = stderrLines.join("\n").trim();

  if (exitCode !== 0 && exitCode !== 3) {
    throw new Error(humanizeQpdfError(stderr || stdout || `QPDF exited with code ${exitCode}.`));
  }

  if (!expectOutputFile) return { stdout, stderr, exitCode };

  try {
    const out = qpdf.FS.readFile(outputPath);
    if (!out || out.length === 0) throw new Error("QPDF did not produce an output PDF.");
    return { outputBytes: new Uint8Array(out), stdout, stderr, exitCode };
  } catch {
    throw new Error(humanizeQpdfError(stderr || "Failed to read processed PDF from QPDF runtime."));
  }
}

function humanizeQpdfError(raw: string): string {
  if (/invalid password/i.test(raw)) return "Incorrect password. Enter the valid user or owner password for this PDF.";
  if (/file is not encrypted/i.test(raw)) return "This PDF is not encrypted.";
  if (/damaged|not a pdf|unable to find trailer|startxref/i.test(raw)) {
    return "The uploaded file appears to be malformed or not a valid PDF.";
  }
  return raw || "PDF security operation failed.";
}

export async function inspectPdfEncryption(
  bytes: Uint8Array,
  password = "",
): Promise<PdfEncryptionInspection> {
  const { stdout, stderr } = await runQpdf(
    bytes,
    (inputPath) => ["--show-encryption", ...(password ? [`--password=${password}`] : []), inputPath],
    false,
  );
  const report = [stdout, stderr].filter(Boolean).join("\n").trim();
  const isNotEncrypted = /file is not encrypted/i.test(report);
  const allowed = (label: string) => (isNotEncrypted ? true : new RegExp(`${label}:\\s*allowed`, "i").test(report));

  return {
    isEncrypted: !isNotEncrypted,
    revision: report.match(/R\s*=\s*(\d+)/)?.[1],
    streamMethod: report.match(/stream encryption method:\s*(.+)/i)?.[1]?.trim(),
    stringMethod: report.match(/string encryption method:\s*(.+)/i)?.[1]?.trim(),
    permissions: {
      printLow: allowed("print low resolution"),
      printHigh: allowed("print high resolution"),
      modifyAssembly: allowed("modify document assembly"),
      modifyForms: allowed("modify forms"),
      modifyAnnotations: allowed("modify annotations"),
      modifyOther: allowed("modify other"),
      extractContent: allowed("extract for any purpose"),
      extractAccessibility: allowed("extract for accessibility"),
    },
    rawReport: report,
  };
}

export async function protectPdfWithPassword(
  bytes: Uint8Array,
  options: {
    userPassword: string;
    ownerPassword?: string;
    permissions?: Partial<PdfPermissionOptions>;
  },
): Promise<Uint8Array> {
  const userPw = options.userPassword;
  const ownerPw = options.ownerPassword?.trim() ? options.ownerPassword : userPw;
  if (!userPw && !ownerPw) throw new Error("Enter a password to encrypt this PDF.");

  const perms: PdfPermissionOptions = {
    print: options.permissions?.print ?? "full",
    modify: options.permissions?.modify ?? "all",
    extract: options.permissions?.extract ?? true,
    accessibility: options.permissions?.accessibility ?? true,
  };

  const { outputBytes } = await runQpdf(bytes, (inputPath, outputPath) => [
    inputPath,
    "--encrypt",
    userPw,
    ownerPw,
    "256",
    `--print=${perms.print}`,
    `--modify=${perms.modify}`,
    `--extract=${perms.extract ? "y" : "n"}`,
    `--accessibility=${perms.accessibility ? "y" : "n"}`,
    "--",
    outputPath,
  ]);
  return outputBytes!;
}

export async function unlockPdfWithPassword(bytes: Uint8Array, password: string): Promise<Uint8Array> {
  const { outputBytes } = await runQpdf(bytes, (inputPath, outputPath) => [
    ...(password ? [`--password=${password}`] : []),
    "--decrypt",
    inputPath,
    outputPath,
  ]);
  return outputBytes!;
}

export async function changePdfPassword(
  bytes: Uint8Array,
  options: { currentPassword: string; newUserPassword: string; newOwnerPassword?: string },
): Promise<Uint8Array> {
  if (!options.newUserPassword && !options.newOwnerPassword) throw new Error("Enter a new password to apply.");
  const decrypted = await unlockPdfWithPassword(bytes, options.currentPassword);
  return protectPdfWithPassword(decrypted, {
    userPassword: options.newUserPassword,
    ownerPassword: options.newOwnerPassword || options.newUserPassword,
  });
}

export async function restrictPdfPermissions(
  bytes: Uint8Array,
  options: { ownerPassword: string; userPassword?: string; permissions: PdfPermissionOptions },
): Promise<Uint8Array> {
  if (!options.ownerPassword.trim()) throw new Error("An owner password is required to lock PDF permission flags.");
  return protectPdfWithPassword(bytes, {
    userPassword: options.userPassword || "",
    ownerPassword: options.ownerPassword,
    permissions: options.permissions,
  });
}
