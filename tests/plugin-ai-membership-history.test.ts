import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm,readFile,writeFile,readdir,symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { MEMBERSHIP_SOURCES,parseMembershipArticle,type MembershipSnapshot } from '../plugins/ai-intelligence/src/membership.ts';
import { appendMembershipAttempt,readMembershipHistory,membershipHistoryView,writeMembershipReport } from '../plugins/ai-intelligence/src/membership-history.ts';
import { renderMembershipReport } from '../plugins/ai-intelligence/src/membership-report.ts';
const titles={plus:'ChatGPT Plus',pro:'ChatGPT Pro',go:'ChatGPT Go',usage:'ChatGPT and Codex usage limits'};
const snapshot=(day:number,price='$20',failed:string[]=[]):MembershipSnapshot=>({schema:1,checkedAt:'2026-12-'+String(day).padStart(2,'0')+'T01:00:00.000Z',sources:MEMBERSHIP_SOURCES.map(s=>failed.includes(s.id)?{id:s.id,url:s.url,status:'error',error:'HTTP 503'}:parseMembershipArticle('<main><h1>'+titles[s.id]+'</h1><article><p>Price: '+price+' per month.</p><p>Access to eligible features.</p><p>Usage limits may vary by account.</p></article></main>',s))});
async function fixture(fn:(root:string)=>Promise<void>){const root=await mkdtemp(join(tmpdir(),'lifeos-membership-history-'));try{await fn(root);}finally{await rm(root,{recursive:true,force:true});}}
test('each source compares its own most recent successful baseline across outages',()=>{
 const a=snapshot(8),b=snapshot(9,'$25',['plus']),c=snapshot(10,'$30',['go']);
 const view=membershipHistoryView([c,a,b]);
 assert.equal(view.attempts,3);assert.equal(view.checkedAt,c.checkedAt);
 assert.equal(view.sources[0].baseline?.checkedAt,a.checkedAt);assert.equal(view.sources[0].change.state,'changed');
 assert.match(view.sources[0].change.removed![0].text,/\$20/);
 assert.equal(view.sources[1].baseline?.checkedAt,b.checkedAt);
 assert.equal(view.sources[2].change.state,'unavailable');assert.equal(view.sources[2].baseline?.checkedAt,b.checkedAt);
 assert.equal(view.sources[2].change.removed,undefined);
});
test('first success and simultaneous observation do not fabricate an earlier baseline',()=>{
 const a=snapshot(8),b=snapshot(8,'$25');
 for(const view of [membershipHistoryView([a]),membershipHistoryView([a,b])])assert.ok(view.sources.every(s=>s.change.state==='no-baseline'));
 assert.throws(()=>membershipHistoryView([]),/empty/);
});
test('immutable archive records successful and failed attempts without rewriting previous files',()=>fixture(async root=>{
 const a=snapshot(8),b=snapshot(9,'$20',['plus','pro','go','usage']);
 const p=await appendMembershipAttempt(root,a),before=await readFile(p,'utf8');
 await appendMembershipAttempt(root,b);assert.equal(await readFile(p,'utf8'),before);
 const history=await readMembershipHistory(root);assert.deepEqual(history,[a,b]);
 assert.ok(membershipHistoryView(history).sources.every(s=>s.change.state==='unavailable'&&s.baseline));
 assert.equal((await readdir(root)).length,2);
}));
test('archive rejects malformed and symbolic records without erasing existing data',()=>fixture(async root=>{
 const p=await appendMembershipAttempt(root,snapshot(8));
 const bad=join(root,'membership-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.json');
 await symlink(p,bad);await assert.rejects(readMembershipHistory(root),/unsafe membership archive/);
 await rm(bad);await writeFile(bad,'{}');await assert.rejects(readMembershipHistory(root),/invalid membership snapshot/);
 assert.ok((await readFile(p,'utf8')).includes('2026-12-08'));
}));
test('report labels stale evidence and bounded index differences; escapes error text',()=>{
 const a=snapshot(8),b=snapshot(9,'$25',['go']);
 const go=b.sources.find(s=>s.id==='go')!;if(go.status==='error')go.error='<script>alert(1)</script>';
 const html=renderMembershipReport(membershipHistoryView([a,b]));
 assert.match(html,/ChatGPT 会员情报/);assert.match(html,/历史有效证据（非当前确认）/);assert.match(html,/本次新增收录/);assert.match(html,/本次未收录/);
 assert.match(html,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/);assert.doesNotMatch(html,/<script>|<a\s/);
});
test('HTML publication refuses overwrite and removes temporary file',()=>fixture(async root=>{
 const p=join(root,'report.html');await writeMembershipReport(p,'first');
 await assert.rejects(writeMembershipReport(p,'second'),/EEXIST/);
 assert.equal(await readFile(p,'utf8'),'first');assert.deepEqual(await readdir(root),['report.html']);
}));
