// subtitles.ts is part of the byte-pinned 0.1.0 transcription worker. Changing
// its parser invalidates existing installations. Keep the file import boundary
// separate until the next worker release; share its types and display formatter.
import {formatTranscriptSegments,type TranscriptSegment,type ParsedSubtitle} from './subtitles.ts';
export {formatTranscriptSegments,type TranscriptSegment};
const MAX_FILE_BYTES = 8 * 1024 * 1024, MAX_SEGMENTS = 50_000, MAX_TEXT_LENGTH = 1_800_000, MAX_DURATION_MS = 24 * 60 * 60 * 1000;
function decodeCue(value: string, vtt: boolean): string {
  // Remove only cue syntax, before entity decoding. Never interpret BCC,
  // decoded text, or stored segments as markup.
  const visible = vtt
    ? value.replace(/<\/?(?:b|i|u|ruby|rt|c|v|lang)(?:\.[^\s<>.]+)*(?:[ \t][^<>\n]*)?>|<(?:\d{2}:)?\d{2}:\d{2}\.\d{3}>/gi, '')
    : value.replace(/<\/?(?:b|i|u|s)>|<\/?font(?:[ \t][^<>\n]*)?>/gi, '');
  const decoded = visible.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (entity, token: string) => {
    const key = token.toLowerCase();
    if (key === 'amp') return '&'; if (key === 'lt') return '<'; if (key === 'gt') return '>';
    if (key === 'quot') return '"'; if (key === 'apos') return "'"; if (key === 'nbsp') return ' ';
    const code = key.startsWith('#x') ? Number.parseInt(key.slice(2), 16) : Number.parseInt(key.slice(1), 10);
    return Number.isInteger(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });
  return decoded.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, ' ').trim();
}
function parseTimestamp(value: string): number {
  const parts = value.replace(',', '.').split(':');
  if (parts.length < 2 || parts.length > 3) throw new Error('字幕时间格式无效');
  const secondsPart = parts.pop()!, minutesPart = parts.pop()!, hoursPart = parts.pop() ?? '0';
  const [secondsText, fraction = '0'] = secondsPart.split('.');
  const hours = Number(hoursPart), minutes = Number(minutesPart), seconds = Number(secondsText), millis = Number((fraction + '000').slice(0, 3));
  if (![hours, minutes, seconds, millis].every(Number.isInteger) || hours < 0 || minutes < 0 || minutes > 59 || seconds < 0 || seconds > 59 || millis < 0 || millis > 999) throw new Error('字幕时间值无效');
  return ((hours * 60 + minutes) * 60 + seconds) * 1000 + millis;
}
function validateSegments(input: unknown): TranscriptSegment[] {
  if (!Array.isArray(input) || input.length === 0 || input.length > MAX_SEGMENTS) throw new Error('字幕段数无效');
  let total = 0;
  const rows = input.map((item): TranscriptSegment => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('字幕段格式无效');
    const row = item as Record<string, unknown>;
    if (Object.keys(row).some(key => !['startMs', 'endMs', 'text'].includes(key)) || !Number.isSafeInteger(row.startMs) || !Number.isSafeInteger(row.endMs) || typeof row.text !== 'string') throw new Error('字幕段字段无效');
    const startMs = row.startMs as number, endMs = row.endMs as number, text = row.text;
    if (!text.trim() || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)) throw new Error('字幕段正文无效');
    if (startMs < 0 || endMs <= startMs || endMs > MAX_DURATION_MS || text.length > 10_000) throw new Error('字幕段内容或时间无效');
    total += text.length; if (total > MAX_TEXT_LENGTH) throw new Error('字幕正文超过容量限制');
    return { startMs, endMs, text };
  });
  rows.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
  return rows;
}
export function validateTranscriptSegments(input: unknown): TranscriptSegment[] { return validateSegments(input); }
function parseTimedText(content: string, vtt: boolean): TranscriptSegment[] {
  const lines = content.replace(/^\uFEFF/, '').replace(/\r/g, '').split('\n');
  const timing = /^\s*((?:\d{1,2}:)?\d{2}:\d{2}[,.]\d{1,3})\s*-->\s*((?:\d{1,2}:)?\d{2}:\d{2}[,.]\d{1,3})(?:\s+.*)?$/;
  const segments: TranscriptSegment[] = [];
  for (let index = 0; index < lines.length; index++) {
    const match = timing.exec(lines[index]); if (!match) continue;
    const startMs = parseTimestamp(match[1]), endMs = parseTimestamp(match[2]), body: string[] = [];
    for (index++; index < lines.length && lines[index].trim(); index++) body.push(lines[index]);
    const text = decodeCue(body.join('\n'), vtt);
    if (text) segments.push({ startMs, endMs, text });
  }
  return validateSegments(segments);
}
function parseBccJson(content: string): TranscriptSegment[] {
  let value: unknown;
  try { value = JSON.parse(content.replace(/^\uFEFF/, '')); } catch { throw new Error('BCC JSON 格式无效'); }
  if (!value || typeof value !== 'object' || !Array.isArray((value as { body?: unknown }).body)) throw new Error('BCC JSON 缺少 body 字段');
  return validateSegments((value as { body: unknown[] }).body.map(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('BCC 字幕段格式无效');
    const row = item as Record<string, unknown>;
    if (typeof row.from !== 'number' || typeof row.to !== 'number' || typeof row.content !== 'string' || !Number.isFinite(row.from) || !Number.isFinite(row.to)) throw new Error('BCC 字幕段字段无效');
    return { startMs: Math.round(row.from * 1000), endMs: Math.round(row.to * 1000), text: row.content };
  }));
}
export function parseSubtitleFile(fileName: string, content: string): ParsedSubtitle {
  if (typeof fileName !== 'string' || fileName.length > 180 || /[\\/\u0000-\u001f]/.test(fileName)) throw new Error('字幕文件名无效');
  if (typeof content !== 'string' || new TextEncoder().encode(content).byteLength > MAX_FILE_BYTES) throw new Error('字幕文件超过 8 MiB');
  const extension = fileName.toLowerCase().split('.').pop();
  let format: ParsedSubtitle['format'], segments: TranscriptSegment[];
  if (extension === 'srt') { format = 'srt'; segments = parseTimedText(content, false); }
  else if (extension === 'vtt') { format = 'vtt'; segments = parseTimedText(content, true); }
  else if (extension === 'json') { format = 'bcc-json'; segments = parseBccJson(content); }
  else throw new Error('支持 SRT、WebVTT 和 BCC JSON 字幕文件');
  return { format, segments, original: formatTranscriptSegments(segments) };
}
