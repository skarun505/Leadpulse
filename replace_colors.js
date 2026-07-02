const fs = require('fs');
const path = require('path');

const dir = 'c:\\Users\\SAVY PC\\Videos\\Personal Project\\LeadPulse\\src\\components';
const files = fs.readdirSync(dir).filter(f => f.endsWith('.tsx'));

const replacements = {
  'text-slate-500': 'text-text-muted',
  'text-slate-400': 'text-text-muted',
  'text-slate-300': 'text-text',
  'text-slate-200': 'text-text',
  'text-slate-600': 'text-text-dim',
  'bg-slate-800': 'bg-surface-2',
  'bg-slate-900': 'bg-surface-3',
  'border-slate-700': 'border-border-soft',
  'border-slate-600': 'border-border-soft',
  'text-gray-500': 'text-text-muted',
  'text-gray-400': 'text-text-muted',
  'text-gray-300': 'text-text',
  'text-white': 'text-text'
};

for (const file of files) {
  const filePath = path.join(dir, file);
  let content = fs.readFileSync(filePath, 'utf8');
  let original = content;
  
  for (const [search, replace] of Object.entries(replacements)) {
    content = content.replace(new RegExp(search, 'g'), replace);
  }
  
  if (content !== original) {
    fs.writeFileSync(filePath, content);
    console.log(`Updated ${file}`);
  }
}
