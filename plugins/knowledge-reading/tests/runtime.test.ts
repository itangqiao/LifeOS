// Discover the fixed release, host admission and orphan-group regressions via
// the existing root plugin-owned test command, not extra CI machinery.
for(const name of ['admission.test.mjs','bundle.test.mjs','group.test.mjs','release.test.mjs']){
 await import(new URL('../runtime/'+name,import.meta.url).href);
}
