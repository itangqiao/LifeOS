import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectMembership,compareMembership,parseMembershipArticle,readMembershipSnapshot,MEMBERSHIP_SOURCES } from '../plugins/ai-intelligence/src/membership.ts';
const titles={plus:'What is ChatGPT Plus?',pro:'About ChatGPT Pro tiers',go:'What is ChatGPT Go?',usage:'Understanding ChatGPT and Codex usage limits'};
const html=(id:keyof typeof titles,price='$20')=>'<main><h1>'+titles[id]+'</h1><nav><p>Price $999/month</p></nav><article><p>Price: '+price+' per month.</p><p>Priority access to eligible features &amp; models.</p><p>Usage limits and reset times may vary by account.</p><p>API pricing changes separately.</p><p>Updated 2 days ago</p><script>var s="<p>Price $999</p>";</script></article></main>';
const now=()=>new Date('2026-12-11T00:00:00Z');
const fetcher=(price='$20'):typeof fetch=>async input=>{
 const s=MEMBERSHIP_SOURCES.find(s=>s.url===String(input));assert.ok(s);
 return new Response(html(s.id,price),{headers:{'content-type':'text/html'}});
};
test('membership collector extracts only relevant article evidence and stable digest',()=>{
 const p=MEMBERSHIP_SOURCES[0],r=parseMembershipArticle(html('plus'),p);
 assert.equal(r.evidence.length,3);assert.deepEqual(r.evidence[0].topics,['price']);
 assert.match(r.evidence[1].text,/& models/);assert.ok(r.evidence[2].topics.includes('usage'));
 assert.equal(JSON.stringify(r).includes('$999'),false);assert.equal(JSON.stringify(r).includes('API pricing'),false);
 const later=html('plus').replace('Updated 2 days ago','Updated 3 days ago');
 assert.equal(parseMembershipArticle(later,p).fingerprint,r.fingerprint);
});
test('unexpected page or unrecognized structure fails closed',()=>{
 const p=MEMBERSHIP_SOURCES[0];
 for(const raw of ['<h1>Sign in</h1>',html('go'),'<main><h1>ChatGPT Plus</h1><p>Price: $20 per month.</p></main>'])assert.throws(()=>parseMembershipArticle(raw,p));
});
test('four fixed official URLs are fetched with no redirects and bounded response',async()=>{
 const seen:string[]=[];
 const snapshot=await collectMembership(async(input,options)=>{
  const s=MEMBERSHIP_SOURCES.find(s=>s.url===String(input));assert.ok(s);seen.push(s.url);
  assert.equal(options?.redirect,'error');assert.ok(options?.signal);
  return new Response(html(s.id),{headers:{'content-type':'text/html'}});
 },now);
 assert.equal(new Set(seen).size,4);assert.ok(snapshot.sources.every(s=>s.status==='ok'));assert.deepEqual(readMembershipSnapshot(snapshot),snapshot);
});
test('unavailable sources are not inferred as removed evidence; recovery has no baseline',async()=>{
 const old=await collectMembership(fetcher(),now);
 const partial=await collectMembership(async(input,options)=>String(input)===MEMBERSHIP_SOURCES[0].url?new Response('private error body',{status:403}):fetcher()(input,options),now);
 assert.deepEqual(compareMembership(old,partial)[0],{id:'plus',state:'unavailable'});
 assert.equal(JSON.stringify(partial).includes('private error body'),false);
 assert.deepEqual(compareMembership(partial,old)[0],{id:'plus',state:'no-baseline'});
 assert.deepEqual(compareMembership(undefined,old)[0],{id:'plus',state:'no-baseline'});
});
test('changed price evidence is compared without inferring global account pricing',async()=>{
 const old=await collectMembership(fetcher(),now),fresh=await collectMembership(fetcher('$25'),now);
 assert.ok(compareMembership(old,old).every(c=>c.state==='unchanged'));
 const change=compareMembership(old,fresh)[0];assert.equal(change.state,'changed');
 assert.match(change.added![0].text,/\$25/);assert.match(change.removed![0].text,/\$20/);
});
test('oversize responses and invalid snapshot fingerprints are rejected',async()=>{
 const s=await collectMembership(async()=>new Response('small',{headers:{'content-type':'text/html','content-length':String(9*1024*1024)}}),now);
 assert.ok(s.sources.every(r=>r.status==='error'));
 const valid=await collectMembership(fetcher(),now),bad=structuredClone(valid);
 if(bad.sources[0].status==='ok')bad.sources[0].fingerprint='invalid';
 assert.throws(()=>readMembershipSnapshot(bad),/fingerprint/);
});
