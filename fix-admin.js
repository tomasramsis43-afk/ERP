const fs = require('fs');
const bt = String.fromCharCode(96);
const p = 'apps/web/app/(app)/admin/page.tsx';
const lines = fs.readFileSync(p, 'utf8').split(/\r?\n/);
const l1 = "  const customers = useOptions<{ id: string; code: string; nameAr: string }>('customers?pageSize=200', (c) => ({ value: c.id, label: " + bt + "${c.code} · ${c.nameAr}" + bt + " }));";
const l2 = "  const suppliers = useOptions<{ id: string; code: string; nameAr: string }>('suppliers?pageSize=200', (s) => ({ value: s.id, label: " + bt + "${s.code} · ${s.nameAr}" + bt + " }));";
lines[219] = l1;
lines[220] = l2;
// remove stray ); at index 221
if (lines[221].trim() === ');') lines.splice(221, 1);
fs.writeFileSync(p, lines.join('\n'), 'utf8');
console.log('done');
"