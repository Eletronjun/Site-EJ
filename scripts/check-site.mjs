import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = process.cwd();
const errors = [];
const warnings = [];

const VOID_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

function listFiles(dirRel, ext) {
  const dirAbs = path.join(ROOT, dirRel);
  if (!fs.existsSync(dirAbs)) return [];
  return fs
    .readdirSync(dirAbs, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(ext))
    .map((entry) => path.join(dirRel, entry.name));
}

function isExternalOrVirtual(ref) {
  return /^(https?:|mailto:|tel:|#|data:|javascript:)/i.test(ref);
}

function resolveLocalPath(fromFileRel, ref) {
  const clean = ref.split(/[?#]/)[0].trim();
  if (!clean) return null;
  if (clean.startsWith("/")) {
    return path.join(ROOT, clean.slice(1));
  }
  return path.join(ROOT, path.dirname(fromFileRel), clean);
}

// 1. Validate JavaScript syntax
const jsFiles = listFiles("js", ".js");
for (const file of jsFiles) {
  try {
    execFileSync(process.execPath, ["--check", path.join(ROOT, file)], {
      stdio: "pipe",
    });
  } catch (err) {
    const stderr = err.stderr ? err.stderr.toString().trim() : err.message;
    errors.push(`Erro de sintaxe JS em ${file}:\n${stderr}`);
  }
}

// 2. Validate HTML local references and tag balance
const htmlFiles = [
  ...listFiles(".", ".html"),
  ...listFiles("pages", ".html"),
];

for (const file of htmlFiles) {
  const raw = fs.readFileSync(path.join(ROOT, file), "utf8");
  const withoutComments = raw.replace(/<!--[\s\S]*?-->/g, "");

  for (const match of withoutComments.matchAll(/(?:src|href)=["']([^"']+)["']/g)) {
    const ref = match[1];
    if (isExternalOrVirtual(ref)) continue;
    const target = resolveLocalPath(file, ref);
    if (target && !fs.existsSync(target)) {
      errors.push(`Referência quebrada em ${file}: "${ref}" não encontrado`);
    }
  }

  for (const match of withoutComments.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
    const ref = match[1];
    if (isExternalOrVirtual(ref)) continue;
    const target = resolveLocalPath(file, ref);
    if (target && !fs.existsSync(target)) {
      errors.push(`URL inline quebrada em ${file}: "${ref}" não encontrado`);
    }
  }

  const stripped = withoutComments
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "");

  const stack = [];
  for (const match of stripped.matchAll(/<(\/?)([a-zA-Z0-9-]+)(?:\s[^>]*)?>/g)) {
    const isClosing = match[1] === "/";
    const tag = match[2].toLowerCase();
    if (VOID_TAGS.has(tag) || match[0].endsWith("/>")) continue;

    if (!isClosing) {
      stack.push(tag);
    } else if (stack.length > 0 && stack[stack.length - 1] === tag) {
      stack.pop();
    } else {
      const expected = stack.length > 0 ? `<${stack[stack.length - 1]}>` : "nenhuma";
      errors.push(`Tag HTML desbalanceada em ${file}: </${tag}> (esperava fechar ${expected})`);
    }
  }

  if (stack.length > 0) {
    errors.push(`Tags HTML não fechadas em ${file}: ${stack.map((t) => `<${t}>`).join(", ")}`);
  }
}

// 3. Validate CSS brace balance and url(...) references
const cssFiles = listFiles("css", ".css");
for (const file of cssFiles) {
  const raw = fs.readFileSync(path.join(ROOT, file), "utf8");
  const withoutComments = raw.replace(/\/\*[\s\S]*?\*\//g, "");

  const withoutStrings = withoutComments.replace(/"(?:\\.|[^"])*"|'(?:\\.|[^'])*'/g, "");
  const openBraces = (withoutStrings.match(/\{/g) || []).length;
  const closeBraces = (withoutStrings.match(/\}/g) || []).length;
  if (openBraces !== closeBraces) {
    errors.push(`Chaves CSS desbalanceadas em ${file}: ${openBraces} "{" vs ${closeBraces} "}"`);
  }

  for (const match of withoutComments.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
    const ref = match[1];
    if (isExternalOrVirtual(ref)) continue;
    const target = resolveLocalPath(file, ref);
    if (target && !fs.existsSync(target)) {
      errors.push(`URL CSS quebrada em ${file}: "${ref}" não encontrado`);
    }
  }
}

// 4. Warn about heavy assets (> 3 MB) without blocking CI
const MAX_ASSET_BYTES = 3 * 1024 * 1024;
const assetsDir = path.join(ROOT, "assets");
if (fs.existsSync(assetsDir)) {
  for (const entry of fs.readdirSync(assetsDir, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const size = fs.statSync(path.join(assetsDir, entry.name)).size;
    if (size > MAX_ASSET_BYTES) {
      const mb = (size / (1024 * 1024)).toFixed(2);
      warnings.push(`Asset pesado em assets/${entry.name}: ${mb} MB (considere otimizar)`);
    }
  }
}

console.log(
  `Validados: ${htmlFiles.length} HTML, ${cssFiles.length} CSS, ${jsFiles.length} JS.`
);

if (warnings.length > 0) {
  console.log("\nAvisos:");
  for (const warn of warnings) {
    console.log(`⚠️  ${warn}`);
  }
}

if (errors.length > 0) {
  console.error("\nFalhas encontradas:");
  for (const err of errors) {
    console.error(`❌ ${err}`);
  }
  process.exit(1);
}

console.log("✅ Todas as verificações passaram sem erros.");
