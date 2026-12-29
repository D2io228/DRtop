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

// Every sound of the world is asked for somewhere, apart from its own voice and rule.
const texts = files.map((path) => [relative(SRC, path), readFileSync(path, 'utf8')]);
const effects = texts.find(([file]) => file === 'engine/Effects.ts')[1];
const sounds = /export const SOUNDS = \[([^\]]*)\]/.exec(effects)[1].match(/\w+(?=')/g);
const callers = texts.filter(([file]) => file !== 'engine/Effects.ts' && !/^(render\/icons|engine\/strings)/.test(file)).map(([, text]) => text).join('\n');
for (const id of sounds) if (!new RegExp(`(?:'|key: ')${id}'`).test(callers)) fail('engine/Effects.ts', 1, `the sound "${id}" is never played`);

// The files of the texts are merged into one table: a key that is used twice would silently replace the other text.
const said = new Map();
for (const [file, text] of texts) {
  if (!/^engine\/strings\//.test(file)) continue;
  for (const [n, line] of text.split('\n').entries()) {
    for (const [, key] of line.matchAll(/(?:^\s*|[{,]\s*)'([\w.]+)':/g)) {
      if (said.has(key)) fail(file, n + 1, `the text "${key}" is already in ${said.get(key)}`);
      said.set(key, file);
    }
  }
}

console.log(violations === 0 ? `audit: ${files.length} files, no violations` : `audit: ${violations} violations`);
process.exit(violations === 0 ? 0 : 1);
