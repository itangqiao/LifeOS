import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVideoSource, verifyImportedNote } from '../plugins/knowledge-reading/source.ts';

const url = 'https://www.bilibili.com/video/BV1Ab4y1Z7xQ';
const source = parseVideoSource(url);
const note = { sourceUrl: url, providerNoteId: 'fixture-note', original: '原文\n第二段', summary: '摘要' };

test('canonicalizes tracking and first page', () => {
  assert.deepEqual(parseVideoSource(`${url}/?spm_id_from=1&p=1#t=9`), source);
});
test('keeps separate video pages', () => {
  assert.notEqual(parseVideoSource(`${url}?p=2`).key, source.key);
});
test('rejects unsafe or unsupported links and ambiguous pages', () => {
  for (const value of [url.replace('www.bilibili.com', 'www.bilibili.com.evil.test'), url.replace('https:', 'http:'), url.replace('www.', 'user@www.'), 'https://b23.tv/example', `${url}?p=0`, `${url}?p=1&p=2`]) {
    assert.throws(() => parseVideoSource(value));
  }
});
test('preserves the original and summary separately', () => {
  assert.deepEqual(verifyImportedNote(source, note), note);
});
test('rejects cross-source, missing identifier and incomplete content', () => {
  for (const value of [{ ...note, sourceUrl: `${url}?p=2` }, { ...note, providerNoteId: '' }, { ...note, original: ' ' }, { ...note, summary: '' }]) {
    assert.throws(() => verifyImportedNote(source, value));
  }
});
