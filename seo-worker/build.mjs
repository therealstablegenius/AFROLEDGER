import { mkdir,copyFile } from 'node:fs/promises';
const dest = new URL('./dist/',import.meta.url);
await mkdir(dest,{recursive:true});
await copyFile(new URL('../docs/economic-restoration.html',import.meta.url),new URL('economic-restoration.html',dest));
