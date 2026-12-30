// Simple release allowlist; not a substitute for full secret scanning or review.
import fs from 'node:fs';
import path from 'node:path';
const root=new URL('..',import.meta.url).pathname;
const allowed=new Set(['README.md','SECURITY.md','package.json','.gitignore','.github/workflows/ci.yml','docs/ARCHITECTURE.md','scripts/release-audit.mjs','src/util.mjs','src/family.mjs','src/retrieval.mjs','src/leases.mjs','src/adjudication.mjs','src/guardrails.mjs','src/memory-store.mjs','examples/synthetic.mjs','examples/demo.mjs','test/reference.test.mjs']);
let count=0;
const denied=[/jayant/i,/mathur/i,/@(?:gmail|outlook|live)\.(?:com|in)/i,/appg(?:prj|dep|ver)_/i,/chatgpt\.site/i,/onedrive\.live\.com/i,/\bsk-[A-Za-z0-9_-]{20,}\b/,/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/];
function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name),rel=path.relative(root,p);if(rel==='.git')continue;if(e.isSymbolicLink())throw Error('Unexpected symlink '+rel);if(e.isDirectory()){walk(p);continue;}if(!allowed.has(rel))throw Error('Unexpected file '+rel);let t=fs.readFileSync(p,'utf8');if(rel!=='scripts/release-audit.mjs'&&denied.some(r=>r.test(t)))throw Error('Unexpected sensitive pattern in '+rel);count++;}}
walk(root);if(count!==allowed.size)throw Error('File count mismatch');
console.log('PASS release allowlist: '+count+' text files, no known sensitive patterns or bundled binaries');
