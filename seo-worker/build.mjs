import { mkdir,readFile,writeFile } from 'node:fs/promises';
const dest = new URL('./dist/',import.meta.url);
const html = await readFile(new URL('../docs/economic-restoration.html',import.meta.url),'utf8');
if (!html.includes('Economic Restoration') || !html.includes('https://afroledger.org/economic-restoration') || !html.includes('wealth-result')) throw new Error('Restoration page validation failed');
await mkdir(dest,{recursive:true});
await writeFile(new URL('page.mjs',dest),'export default '+JSON.stringify(html)+';\n');
