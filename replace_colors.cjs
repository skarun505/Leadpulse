// CommonJS script — run with: node replace_colors.cjs
const fs   = require('fs');
const path = require('path');

const dir   = path.join(__dirname, 'src', 'components');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.tsx') || f.endsWith('.ts'));

const replacements = [
  // text colours
  ['text-slate-100', 'text-text'],
  ['text-slate-200', 'text-text'],
  ['text-slate-300', 'text-text'],
  ['text-slate-400', 'text-text-muted'],
  ['text-slate-500', 'text-text-muted'],
  ['text-slate-600', 'text-text-dim'],
  ['text-gray-100',  'text-text'],
  ['text-gray-200',  'text-text'],
  ['text-gray-300',  'text-text'],
  ['text-gray-400',  'text-text-muted'],
  ['text-gray-500',  'text-text-muted'],
  ['text-gray-600',  'text-text-dim'],
  // bg colours
  ['bg-slate-900',   'bg-surface-3'],
  ['bg-slate-800',   'bg-surface-2'],
  ['bg-slate-700',   'bg-surface-2'],
  // borders
  ['border-slate-700', 'border-border-soft'],
  ['border-slate-600', 'border-border-soft'],
];

let totalChanges = 0;

for (const file of files) {
  const filePath = path.join(dir, file);
  let content    = fs.readFileSync(filePath, 'utf8');
  let original   = content;

  for (const [from, to] of replacements) {
    content = content.replaceAll(from, to);
  }

  if (content !== original) {
    fs.writeFileSync(filePath, content, 'utf8');
    totalChanges++;
    console.log(`✓ ${file}`);
  }
}

console.log(`\nDone — ${totalChanges} files updated.`);
