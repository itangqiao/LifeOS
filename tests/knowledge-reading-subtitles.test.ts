import test from 'node:test';
import assert from 'node:assert/strict';
import {formatTranscriptSegments,parseSubtitleFile,validateTranscriptSegments} from '../plugins/knowledge-reading/subtitles.ts';
test('parses SRT cues and normalizes timestamp precision',()=>{
  const parsed=parseSubtitleFile('sample.srt','1\n00:00:01,2 --> 00:00:02,450\nHello &amp; world\n\n2\n00:00:02,500 --> 00:00:03,000\nSecond line\n');
  assert.equal(parsed.format,'srt');assert.equal(parsed.segments.length,2);
  assert.equal(parsed.original,'[00:00:01.200 - 00:00:02.450] Hello & world\n[00:00:02.500 - 00:00:03.000] Second line\n');
});
test('parses WebVTT cue identifiers, settings and inline tags',()=>{
  const parsed=parseSubtitleFile('captions.vtt','WEBVTT\n\nchapter-1\n00:01.000 --> 00:02.250 align:start\n<v Speaker>Hello <b>there</b></v>\n');
  assert.equal(parsed.format,'vtt');assert.equal(parsed.segments[0].text,'Hello there');
});
test('parses BCC JSON body with decimal seconds',()=>{
  const parsed=parseSubtitleFile('captions.json',JSON.stringify({body:[{from:0.25,to:1.5,content:'你好'},{from:1.5,to:2.25,content:'世界'}]}));
  assert.equal(parsed.format,'bcc-json');assert.equal(parsed.segments[0].startMs,250);assert.match(parsed.original,/你好/);
});
test('rejects malformed, empty, oversized and unsafe subtitle inputs',()=>{
  for(const [name,content] of [['sample.ass','x'],['bad.srt','00:00:01 --> 00:00:00\ninvalid'],['empty.vtt','WEBVTT\n'],['bad.json','{}'],['../bad.srt','1']])assert.throws(()=>parseSubtitleFile(name,content));
  assert.throws(()=>validateTranscriptSegments([{startMs:0,endMs:1,text:'ok',extra:true}]));
});
test('format is stable for persisted subtitle records',()=>{
  const segments=validateTranscriptSegments([{startMs:0,endMs:1,text:'ok'}]);
  assert.equal(formatTranscriptSegments(segments),'[00:00:00.000 - 00:00:00.001] ok\n');
});

test('rejects subtitle payloads above the 8 MiB import limit',()=>{assert.throws(()=>parseSubtitleFile('large.srt','x'.repeat(8*1024*1024+1)),/8 MiB/);});
