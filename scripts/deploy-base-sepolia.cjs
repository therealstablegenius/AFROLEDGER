// Keep the uploaded command as a compatibility entry point for unsigned review.
console.error('Unsigned Base Sepolia preparation. No broadcast or key input.');
const {spawnSync}=require('node:child_process');
const result=spawnSync(process.execPath,[require.resolve('./prepare-deployment.cjs'),...process.argv.slice(2)],{stdio:'inherit'});
process.exitCode=result.status??1;
