import { runNetworkCli } from './run.ts';
runNetworkCli(process.argv.slice(2)).catch(e=>{console.error(e instanceof Error?e.message:'Network diagnostics failed');process.exitCode=1;});
