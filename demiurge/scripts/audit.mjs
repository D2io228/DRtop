// Static part of the quality gates (docs/DESIGN.md, sections 2 and 8). Exits with 1 on a violation.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const SRC = new URL('../src', import.meta.url).pathname;
const MAX_LINES = 400;
const HOT = /^(sim|world|render)\//;

/** [name, pattern, which files] */
const RULES = [
  ['Math.random is forbidden', /Math\.random/, /./],
  ['the type "any" is forbidden', /(?::|\bas|<|,|\|)\s*any\b(?!\w)/, /\.tsx?$/],
  ['unfinished work', /\b(TODO|FIXME|XXX|HACK)\b/, /./],
  ['suppressed type errors', /@ts-(ignore|expect-error|nocheck)/, /\.tsx?$/],
  ['timer loops are forbidden', /setInterval/, /./],
  ['forEach in render, world or sim code', /\.forEach\(/, HOT],
  ['forms are dead in sandboxed frames', /<form\b/, /\.tsx$/],
  ['emoji are forbidden', /\p{Emoji_Presentation}/u, /./],
  ['WebGL is forbidden', /webgl/i, /./],
  ['text belongs in strings', />\s*[A-Z][a-z]+[^<>{}=;]*<\//, /\.tsx$/],
  ['colors belong in theme.css', /#[0-9a-f]{3,8}\b/i, /^ui\/(?!theme\.css)/],
];

const files = readdirSync(SRC, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name));

let violations = 0;
const fail = (file, line, message) => {
  violations++;
  console.error(`${file}:${line}  ${message}`);
};

for (const path of files) {
  const file = relative(SRC, path);
  const lines = readFileSync(path, 'utf8').split('\n');
  if (lines.length > MAX_LINES && !/\.css$/.test(file)) fail(file, lines.length, `longer than ${MAX_LINES} lines`);
  lines.forEach((text, i) => {
    for (const [message, pattern, where] of RULES) {
      if (where.test(file) && pattern.test(text)) fail(file, i + 1, `${message}: ${text.trim()}`);
    }
  });
}

console.log(violations === 0 ? `audit: ${files.length} files, no violations` : `audit: ${violations} violations`);
process.exit(violations === 0 ? 0 : 1);
