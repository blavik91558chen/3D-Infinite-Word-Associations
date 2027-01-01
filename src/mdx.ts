import { unzlibSync } from 'fflate';
import type { AssociationSource } from './source';

export interface MdxHeaderInfo {
  title: string;
  description: string;
  encoding: string;
  generatedByEngineVersion: string;
  keyCaseSensitive: boolean;
  rawXml: string;
}

export interface MdxTableInfo {
  id: string;
  fileName: string;
  title: string;
  description: string;
  entryCount: number;
  fileBytes: number;
  importedAt: number;
}

interface KeywordBlockDescriptor {
  entryCount: number;
  compOffset: number;
  compSize: number;
  decompSize: number;
  firstKey: string;
  lastKey: string;
}

interface RecordBlockDescriptor {
  compOffset: number;
  compSize: number;
  decompOffset: number;
  decompSize: number;
}

interface EncodingInfo {
  label: string;
  unitSize: number;
}

const ASSOCIATION_FIELD_KEYS = [
  's', 'a', 'c', 'k', 'p', 'r', 'h',
  'synonyms', 'antonyms', 'same_root', 'sameRoot',
  'similar_spelling', 'similarSpelling', 'similar_spellings',
  'near_homophones', 'nearHomophones',
  'categories', 'topic_words', 'topicWords',
  'collocations', 'phrases',
] as const;

const LATIN_ACCENTS: Record<string, string> = {
  'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u', 'ü': 'u', 'à': 'a',
};

function readU64(view: DataView, offset: number): number {
  const value = view.getBigUint64(offset, false);
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('不是有效的 MDX 文件：数据偏移超出范围。');
  }
  return Number(value);
}

function u16At(bytes: Uint8Array, offset: number): number {
  if (offset < 0 || offset + 2 > bytes.length) {
    throw new Error('不是有效的 MDX 文件：数据不完整。');
  }
  return new DataView(bytes.buffer, bytes.byteOffset + offset, 2).getUint16(0, false);
}

function u64At(bytes: Uint8Array, offset: number): number {
  if (offset < 0 || offset + 8 > bytes.length) {
    throw new Error('不是有效的 MDX 文件：数据不完整。');
  }
  return readU64(new DataView(bytes.buffer, bytes.byteOffset + offset, 8), 0);
}

function ensureRange(total: number, offset: number, length: number, what: string): void {
  if (offset < 0 || length < 0 || offset + length > total) {
    throw new Error(`不是有效的 MDX 文件：${what}超出文件范围。`);
  }
}

function decodeBlock(block: Uint8Array, expectedLength: number, what: string): Uint8Array {
  if (block.length < 8) {
    throw new Error(`MDX ${what}损坏：数据过短。`);
  }
  const view = new DataView(block.buffer, block.byteOffset, block.byteLength);
  const compression = view.getUint32(0, true);
  let data: Uint8Array;
  if (compression === 0) {
    data = block.subarray(8);
  } else if (compression === 2) {
    try {
      data = unzlibSync(block.subarray(8));
    } catch {
      throw new Error(`MDX ${what}损坏：zlib 解压失败。`);
    }
  } else if (compression === 1) {
    throw new Error(`暂不支持 LZO 压缩的 MDX ${what}。`);
  } else {
    throw new Error(`不是有效的 MDX 文件：未知的压缩类型 ${compression}。`);
  }
  if (data.length !== expectedLength) {
    throw new Error(`MDX ${what}损坏：解压后长度不匹配。`);
  }
  return data;
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-fA-F]+);/g, (_match, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_match, decimal: string) => String.fromCodePoint(Number.parseInt(decimal, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function parseHeaderXml(xml: string): { tag: string; attributes: Record<string, string> } {
  const tagMatch = /^<([A-Za-z_][\w:.-]*)\b/.exec(xml);
  if (!tagMatch) {
    throw new Error('不是有效的 MDX 文件：文件头格式无效。');
  }
  const attributes: Record<string, string> = {};
  const attributePattern = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;
  while ((match = attributePattern.exec(xml)) !== null) {
    attributes[match[1]] = decodeXmlEntities(match[2] ?? match[3] ?? '');
  }
  return { tag: tagMatch[1], attributes };
}

function resolveEncoding(raw: string): EncodingInfo {
  const normalized = raw.trim().toUpperCase().replace(/[_\s]/g, '-');
  if (!normalized || normalized === 'UTF-8' || normalized === 'UTF8') {
    return { label: 'utf-8', unitSize: 1 };
  }
  if (
    normalized === 'UTF-16'
    || normalized === 'UTF-16LE'
    || normalized === 'UTF16LE'
    || normalized === 'UTF-16-LE'
  ) {
    return { label: 'utf-16le', unitSize: 2 };
  }
  if (normalized === 'UTF-16BE' || normalized === 'UTF16BE' || normalized === 'UTF-16-BE') {
    return { label: 'utf-16be', unitSize: 2 };
  }
  return { label: normalized.toLowerCase(), unitSize: 1 };
}

function readTerminatedString(
  bytes: Uint8Array,
  start: number,
  encoding: EncodingInfo,
  decoder: TextDecoder,
  what: string,
): { value: string; next: number } {
  if (encoding.unitSize === 2) {
    for (let position = start; position + 1 < bytes.length; position += 2) {
      if (bytes[position] === 0 && bytes[position + 1] === 0) {
        return {
          value: decoder.decode(bytes.subarray(start, position)),
          next: position + 2,
        };
      }
    }
  } else {
    for (let position = start; position < bytes.length; position += 1) {
      if (bytes[position] === 0) {
        return {
          value: decoder.decode(bytes.subarray(start, position)),
          next: position + 1,
        };
      }
    }
  }
  throw new Error(`不是有效的 MDX 文件：${what}未正确结束。`);
}

function upperBound(values: number[], target: number): number {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (values[middle] <= target) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** Convert markdown-free raw entry content to a JSON object if it looks like an association payload. */
export function stripAssociationEntryContainer(raw: string): string {
  const trimmed = raw.trim();
  const lower = trimmed.toLowerCase();
  const scriptStart = lower.indexOf('<script');
  if (scriptStart >= 0) {
    const tagEndRelative = lower.indexOf('>', scriptStart);
    if (tagEndRelative >= 0) {
      const tagEnd = tagEndRelative + 1;
      const scriptEnd = lower.indexOf('</script>', tagEnd);
      if (lower.slice(scriptStart, tagEnd).includes('application/json') && scriptEnd >= 0) {
        return trimmed.slice(tagEnd, scriptEnd).trim();
      }
    }
  }
  if (lower.startsWith('<pre')) {
    const tagEnd = lower.indexOf('>');
    const preEnd = lower.lastIndexOf('</pre>');
    if (tagEnd >= 0 && preEnd > tagEnd) {
      return trimmed.slice(tagEnd + 1, preEnd)
        .replace(/&quot;/g, '"')
        .replace(/&#34;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&');
    }
  }
  return trimmed;
}

/** Parse an association MDX entry body. Returns null when it is not a related-word JSON object. */
export function parseAssociationEntryJson(raw: string): Record<string, unknown> | null {
  const text = stripAssociationEntryContainer(raw).trim();
  if (!text) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const record = parsed as Record<string, unknown>;
  const hasRelation = ASSOCIATION_FIELD_KEYS.some((key) =>
    Object.prototype.hasOwnProperty.call(record, key),
  );
  return hasRelation ? record : null;
}

export function deaccentLatin(text: string): string {
  let result = '';
  for (const character of text) {
    result += LATIN_ACCENTS[character] ?? character;
  }
  return result;
}

export function normalizeAssociationQuery(raw: string): string {
  let text = raw.trim().toLowerCase().replace(/[’‘]/g, "'").replace(/ё/g, 'е');
  text = text.split(/\s+/).filter(Boolean).join(' ');
  return text.replace(/^[^\p{L}\p{N}'-]+|[^\p{L}\p{N}'-]+$/gu, '');
}

/**
 * Candidate headwords for a typed word, compatible with WorkCal's association
 * lookup rules: case, ё→е, punctuation/accent folding, common Russian case
 * endings, and Spanish/English plural and inflection fallbacks.
 */
export function candidatesForWord(raw: string): string[] {
  const candidates: string[] = [];
  const seen = new Set<string>();
  const charLength = (value: string): number => Array.from(value).length;
  const push = (value: string): void => {
    const trimmed = value.trim();
    if (!trimmed || candidates.length >= 96) return;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push(trimmed);
  };

  const trimmed = raw.trim();
  push(trimmed);
  const lowered = trimmed.toLowerCase();
  push(lowered);
  push(lowered.replace(/ё/g, 'е'));
  const normalized = normalizeAssociationQuery(trimmed);
  push(normalized);
  const plain = deaccentLatin(normalized);
  push(plain);

  const isCyrillic = /[\u0400-\u04FF]/.test(normalized);
  if (isCyrillic) {
    const ruEndings = [
      'ами', 'ями', 'ах', 'ях', 'ов', 'ев', 'ей', 'ий', 'ой', 'ый', 'ая', 'яя', 'ое',
      'ее', 'ые', 'ие', 'ом', 'ем', 'ам', 'ям', 'у', 'ю', 'а', 'я', 'о', 'е', 'и', 'ы',
    ];
    for (const ending of ruEndings) {
      if (!normalized.endsWith(ending)) continue;
      const stem = normalized.slice(0, normalized.length - ending.length);
      if (charLength(stem) < 3) continue;
      push(stem);
      const bare = stem.endsWith('ся') || stem.endsWith('сь') ? stem.slice(0, -2) : stem;
      if (bare !== stem && charLength(bare) >= 3) push(bare);
    }
    for (const short of ['ь', 'й', 'с']) {
      if (!normalized.endsWith(short)) continue;
      const stem = normalized.slice(0, -1);
      if (charLength(stem) >= 3) push(stem);
    }
  } else {
    const extras: string[] = [];
    const extraSeen = new Set<string>();
    const add = (value: string): void => {
      if (charLength(value) < 2 || extraSeen.has(value)) return;
      extraSeen.add(value);
      extras.push(value);
    };
    for (const base of [normalized, plain]) {
      if (base.endsWith('ces') && charLength(base) > 4) {
        add(`${base.slice(0, -3)}z`);
      }
      if (base.endsWith('es') && charLength(base) > 3) {
        add(base.slice(0, -2));
      }
      if (base.endsWith('s') && charLength(base) > 2) {
        add(base.slice(0, -1));
      }
      if (base.endsWith('a')) {
        const stem = base.slice(0, -1);
        if (charLength(stem) >= 2) add(`${stem}o`);
      } else if (base.endsWith('o')) {
        const stem = base.slice(0, -1);
        if (charLength(stem) >= 2) add(`${stem}a`);
      }
      if (base.endsWith('ando')) {
        const stem = base.slice(0, -4);
        if (charLength(stem) > 1) add(`${stem}ar`);
      }
      if (base.endsWith('iendo')) {
        const stem = base.slice(0, -5);
        if (charLength(stem) > 1) {
          add(`${stem}er`);
          add(`${stem}ir`);
        }
      }
      if (base.endsWith('ado')) {
        const stem = base.slice(0, -3);
        if (charLength(stem) > 1) add(`${stem}ar`);
      }
      if (base.endsWith('ido')) {
        const stem = base.slice(0, -3);
        if (charLength(stem) > 1) {
          add(`${stem}er`);
          add(`${stem}ir`);
        }
      }
      for (const ending of [
        'amos', 'emos', 'imos', 'áis', 'éis', 'ían', 'ías', 'ía', 'aban', 'aba',
        'aron', 'aste', 'iste', 'ieron', 'an', 'en', 'as', 'es', 'o', 'a', 'e',
      ]) {
        if (!base.endsWith(ending)) continue;
        const stem = base.slice(0, base.length - ending.length);
        if (charLength(stem) <= 1) continue;
        add(`${stem}ar`);
        add(`${stem}er`);
        add(`${stem}ir`);
      }
    }
    for (const ending of ['s', 'es', 'ed', 'ing']) {
      if (!normalized.endsWith(ending)) continue;
      const stem = normalized.slice(0, normalized.length - ending.length);
      if (charLength(stem) >= 3) push(stem);
    }
    for (const extra of extras) push(extra);
  }
  return candidates;
}

/**
 * Minimal reader for the association MDX format (MDX 2.0, UTF-8/16, zlib or
 * uncompressed blocks). This intentionally does not implement encryption or
 * LZO compression, which are not used by association word tables.
 */
export class MdxFile {
  readonly header: MdxHeaderInfo;
  readonly entryCount: number;
  readonly fileBytes: number;

  private readonly bytes: Uint8Array;
  private readonly decoder: TextDecoder;
  private readonly recordBlocks: RecordBlockDescriptor[];
  private readonly totalDecodedRecordBytes: number;
  private readonly keyIndex: Map<string, number>;
  private readonly recordStarts: number[];
  private readonly firstSampleOffsets: Array<{ key: string; offset: number }>;
  private readonly recordCache = new Map<number, Uint8Array>();

  static open(input: ArrayBuffer | Uint8Array): MdxFile {
    return new MdxFile(input);
  }

  private constructor(input: ArrayBuffer | Uint8Array) {
    let bytes: Uint8Array;
    if (input instanceof Uint8Array) {
      bytes = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    } else if (input instanceof ArrayBuffer) {
      bytes = new Uint8Array(input);
    } else {
      throw new TypeError('MDX 数据必须是 ArrayBuffer 或 Uint8Array。');
    }
    this.bytes = bytes;
    this.fileBytes = bytes.byteLength;

    if (bytes.byteLength < 16) {
      throw new Error('不是有效的 MDX 文件：文件过短。');
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const headerLength = view.getUint32(0, false);
    if (headerLength < 2 || headerLength % 2 !== 0 || 4 + headerLength + 4 > bytes.byteLength) {
      throw new Error('不是有效的 MDX 文件：文件头长度无效。');
    }
    const headerXml = new TextDecoder('utf-16le')
      .decode(bytes.subarray(4, 4 + headerLength))
      .replace(/\0/g, '')
      .trim();
    const { tag, attributes } = parseHeaderXml(headerXml);
    if (tag !== 'Dictionary') {
      throw new Error('不是有效的 MDX 文件：缺少 Dictionary 文件头。');
    }
    const generatedVersion = (attributes.GeneratedByEngineVersion ?? '').trim();
    if (!/^2(?:\.|$)/.test(generatedVersion)) {
      throw new Error(`仅支持 MDX 2.0 格式的联想词表（当前文件版本：${generatedVersion || '未知'}）。`);
    }
    const encrypted = (attributes.Encrypted ?? '').trim().toLowerCase();
    if (encrypted && encrypted !== 'no' && encrypted !== 'false' && encrypted !== '0') {
      throw new Error('暂不支持加密的 MDX 词表。');
    }
    const encoding = resolveEncoding(attributes.Encoding ?? 'UTF-8');
    let decoder: TextDecoder;
    try {
      decoder = new TextDecoder(encoding.label, { fatal: false });
    } catch {
      throw new Error(`暂不支持 MDX 文本编码：${encoding.label}`);
    }
    this.decoder = decoder;
    this.header = {
      title: (attributes.Title ?? '').trim(),
      description: (attributes.Description ?? '').trim(),
      encoding: attributes.Encoding ?? 'UTF-8',
      generatedByEngineVersion: generatedVersion,
      keyCaseSensitive: /^true$/i.test((attributes.KeyCaseSensitive ?? '').trim()),
      rawXml: headerXml,
    };

    const keywordSectionOffset = 4 + headerLength + 4;
    ensureRange(bytes.byteLength, keywordSectionOffset, 44, '关键字区头');
    const keywordHeader = new DataView(
      bytes.buffer,
      bytes.byteOffset + keywordSectionOffset,
      40,
    );
    const blockCount = readU64(keywordHeader, 0);
    const entryCount = readU64(keywordHeader, 8);
    const keyIndexDecompressedLength = readU64(keywordHeader, 16);
    const keyIndexCompressedLength = readU64(keywordHeader, 24);
    const keyBlocksLength = readU64(keywordHeader, 32);
    if (blockCount <= 0 || entryCount <= 0) {
      throw new Error('该 MDX 联想词表没有可用词条。');
    }
    if (blockCount > entryCount || keyIndexCompressedLength < 8) {
      throw new Error('不是有效的 MDX 文件：关键字区参数无效。');
    }

    const keyIndexOffset = keywordSectionOffset + 44;
    const keyBlocksOffset = keyIndexOffset + keyIndexCompressedLength;
    const recordSectionOffset = keyBlocksOffset + keyBlocksLength;
    ensureRange(bytes.byteLength, keyIndexOffset, keyIndexCompressedLength, '关键字索引');
    ensureRange(bytes.byteLength, keyBlocksOffset, keyBlocksLength, '关键字块');
    ensureRange(bytes.byteLength, recordSectionOffset, 32, '记录区头');

    const indexBytes = decodeBlock(
      bytes.subarray(keyIndexOffset, keyIndexOffset + keyIndexCompressedLength),
      keyIndexDecompressedLength,
      '关键字索引',
    );
    const keywordBlocks: KeywordBlockDescriptor[] = [];
    let indexPosition = 0;
    let blockOffset = keyBlocksOffset;
    for (let index = 0; index < blockCount; index += 1) {
      const blockEntryCount = u64At(indexBytes, indexPosition);
      indexPosition += 8;
      const firstUnits = u16At(indexBytes, indexPosition);
      indexPosition += 2;
      const firstLength = firstUnits * encoding.unitSize;
      if (indexPosition + firstLength + encoding.unitSize > indexBytes.length) {
        throw new Error('不是有效的 MDX 文件：关键字索引数据不完整。');
      }
      const firstKey = decoder.decode(indexBytes.subarray(indexPosition, indexPosition + firstLength));
      indexPosition += firstLength + encoding.unitSize;
      const lastUnits = u16At(indexBytes, indexPosition);
      indexPosition += 2;
      const lastLength = lastUnits * encoding.unitSize;
      if (indexPosition + lastLength + encoding.unitSize > indexBytes.length) {
        throw new Error('不是有效的 MDX 文件：关键字索引数据不完整。');
      }
      const lastKey = decoder.decode(indexBytes.subarray(indexPosition, indexPosition + lastLength));
      indexPosition += lastLength + encoding.unitSize;
      const compSize = u64At(indexBytes, indexPosition);
      indexPosition += 8;
      const decompSize = u64At(indexBytes, indexPosition);
      indexPosition += 8;
      if (blockEntryCount === 0) {
        throw new Error('不是有效的 MDX 文件：存在空的关键字块。');
      }
      ensureRange(bytes.byteLength, blockOffset, compSize, '关键字块');
      keywordBlocks.push({
        entryCount: blockEntryCount,
        compOffset: blockOffset,
        compSize,
        decompSize,
        firstKey,
        lastKey,
      });
      blockOffset += compSize;
    }
    if (blockOffset !== keyBlocksOffset + keyBlocksLength) {
      throw new Error('不是有效的 MDX 文件：关键字块长度不一致。');
    }

    const keyIndex = new Map<string, number>();
    const recordStarts: number[] = [];
    const firstSampleOffsets: Array<{ key: string; offset: number }> = [];
    for (const block of keywordBlocks) {
      const blockBytes = decodeBlock(
        bytes.subarray(block.compOffset, block.compOffset + block.compSize),
        block.decompSize,
        '关键字块',
      );
      let blockPosition = 0;
      for (let row = 0; row < block.entryCount; row += 1) {
        const recordStart = u64At(blockBytes, blockPosition);
        blockPosition += 8;
        const key = readTerminatedString(
          blockBytes,
          blockPosition,
          encoding,
          decoder,
          '关键字',
        );
        blockPosition = key.next;
        recordStarts.push(recordStart);
        if (firstSampleOffsets.length < 4) {
          firstSampleOffsets.push({ key: key.value, offset: recordStart });
        }
        MdxFile.registerKey(keyIndex, key.value, recordStart);
      }
      if (blockPosition !== blockBytes.length) {
        throw new Error('不是有效的 MDX 文件：关键字块存在多余数据。');
      }
    }
    if (recordStarts.length !== entryCount) {
      throw new Error('不是有效的 MDX 文件：词条数量与声明不一致。');
    }
    this.entryCount = entryCount;
    this.keyIndex = keyIndex;
    this.firstSampleOffsets = firstSampleOffsets;

    const recordHeader = new DataView(bytes.buffer, bytes.byteOffset + recordSectionOffset, 32);
    const recordBlockCount = readU64(recordHeader, 0);
    const recordEntryCount = readU64(recordHeader, 8);
    const recordIndexLength = readU64(recordHeader, 16);
    const recordBlocksLength = readU64(recordHeader, 24);
    if (recordEntryCount !== entryCount || recordIndexLength !== recordBlockCount * 16) {
      throw new Error('不是有效的 MDX 文件：记录区参数与词条数量不一致。');
    }
    const recordIndexOffset = recordSectionOffset + 32;
    const recordBlocksOffset = recordIndexOffset + recordIndexLength;
    ensureRange(bytes.byteLength, recordIndexOffset, recordIndexLength, '记录区索引');
    ensureRange(bytes.byteLength, recordBlocksOffset, recordBlocksLength, '记录块');
    const recordIndex = new DataView(
      bytes.buffer,
      bytes.byteOffset + recordIndexOffset,
      recordIndexLength,
    );
    const recordBlocks: RecordBlockDescriptor[] = [];
    let compressedOffset = recordBlocksOffset;
    let decompressedOffset = 0;
    for (let index = 0; index < recordBlockCount; index += 1) {
      const compSize = readU64(recordIndex, index * 16);
      const decompSize = readU64(recordIndex, index * 16 + 8);
      ensureRange(bytes.byteLength, compressedOffset, compSize, '记录块');
      recordBlocks.push({
        compOffset: compressedOffset,
        compSize,
        decompOffset: decompressedOffset,
        decompSize,
      });
      compressedOffset += compSize;
      decompressedOffset += decompSize;
    }
    if (compressedOffset !== recordBlocksOffset + recordBlocksLength) {
      throw new Error('不是有效的 MDX 文件：记录块长度不一致。');
    }
    this.recordBlocks = recordBlocks;
    this.totalDecodedRecordBytes = decompressedOffset;
    this.recordStarts = [...new Set(recordStarts)].sort((left, right) => left - right);
  }

  private static registerKey(index: Map<string, number>, rawKey: string, offset: number): void {
    const base = rawKey.trim().toLowerCase();
    if (!base) return;
    const variants = [base, base.replace(/ё/g, 'е'), deaccentLatin(base.replace(/ё/g, 'е'))];
    for (const variant of variants) {
      if (variant && !index.has(variant)) index.set(variant, offset);
    }
  }

  findRecordStart(rawKey: string): number | undefined {
    const normalized = rawKey.trim().toLowerCase();
    if (!normalized) return undefined;
    const direct = this.keyIndex.get(normalized);
    if (direct !== undefined) return direct;
    const withoutYo = normalized.replace(/ё/g, 'е');
    const folded = this.keyIndex.get(withoutYo);
    if (folded !== undefined) return folded;
    return this.keyIndex.get(deaccentLatin(withoutYo));
  }

  readRecord(offset: number): string {
    const index = upperBound(this.recordStarts, offset) - 1;
    if (index < 0 || this.recordStarts[index] !== offset) {
      throw new Error('MDX 记录偏移不存在。');
    }
    const next = index + 1 < this.recordStarts.length
      ? this.recordStarts[index + 1]
      : this.totalDecodedRecordBytes;
    if (next <= offset) return '';
    const data = this.readRecordBytes(offset, next - offset);
    return this.decoder.decode(data).replace(/\0+$/g, '').trim();
  }

  /** Look up a key and parse its association JSON. Returns null on miss or invalid content. */
  lookupPayload(rawKey: string): Record<string, unknown> | null {
    const offset = this.findRecordStart(rawKey);
    if (offset === undefined) return null;
    let content: string;
    try {
      content = this.readRecord(offset);
    } catch {
      return null;
    }
    return parseAssociationEntryJson(content);
  }

  sampleEntries(count: number): Array<{ key: string; content: string }> {
    return this.firstSampleOffsets.slice(0, count).map((sample) => {
      try {
        return { key: sample.key, content: this.readRecord(sample.offset) };
      } catch {
        return { key: sample.key, content: '' };
      }
    });
  }

  private readRecordBytes(offset: number, length: number): Uint8Array {
    const output = new Uint8Array(length);
    let written = 0;
    let position = offset;
    while (written < length) {
      const blockIndex = this.findRecordBlock(position);
      if (blockIndex < 0) {
        throw new Error('MDX 记录超出数据范围。');
      }
      const block = this.recordBlocks[blockIndex];
      const data = this.getRecordBlock(blockIndex);
      const localOffset = position - block.decompOffset;
      const available = Math.min(data.length - localOffset, block.decompSize - localOffset);
      if (available <= 0) {
        throw new Error('MDX 记录块为空。');
      }
      const take = Math.min(length - written, available);
      output.set(data.subarray(localOffset, localOffset + take), written);
      written += take;
      position += take;
    }
    return output;
  }

  private findRecordBlock(position: number): number {
    let low = 0;
    let high = this.recordBlocks.length - 1;
    while (low <= high) {
      const middle = (low + high) >>> 1;
      const block = this.recordBlocks[middle];
      if (position < block.decompOffset) high = middle - 1;
      else if (position >= block.decompOffset + block.decompSize) low = middle + 1;
      else return middle;
    }
    return -1;
  }

  private getRecordBlock(index: number): Uint8Array {
    const cached = this.recordCache.get(index);
    if (cached) return cached;
    const block = this.recordBlocks[index];
    if (!block) throw new Error('MDX 记录块索引无效。');
    const decoded = decodeBlock(
      this.bytes.subarray(block.compOffset, block.compOffset + block.compSize),
      block.decompSize,
      '记录块',
    );
    if (this.recordCache.size >= 12) {
      const oldest = this.recordCache.keys().next().value;
      if (oldest !== undefined) this.recordCache.delete(oldest);
    }
    this.recordCache.set(index, decoded);
    return decoded;
  }
}

export class MdxAssociationSource implements AssociationSource {
  readonly file: MdxFile;

  constructor(table: MdxFile) {
    this.file = table;
  }

  async lookup(word: string): Promise<unknown> {
    for (const candidate of candidatesForWord(word)) {
      const payload = this.file.lookupPayload(candidate);
      if (payload) return payload;
    }
    return {};
  }
}

export interface OpenedAssociationMdx {
  table: MdxFile;
  info: MdxTableInfo;
}

function createTableId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `mdx-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Read and validate an association MDX file. Checks the extension and the
 * first four entries (at least one must contain a related-words JSON object),
 * matching the validation used by the desktop app's import dialog.
 */
export function openAssociationMdx(
  data: ArrayBuffer | Uint8Array,
  fileName: string,
  id?: string,
): OpenedAssociationMdx {
  const name = (fileName ?? '').trim() || 'association.mdx';
  if (!/\.mdx$/i.test(name)) {
    throw new Error('请选择 .mdx 格式的联想词表文件。');
  }
  const table = MdxFile.open(data);
  if (table.entryCount === 0) {
    throw new Error('该 MDX 联想词表没有可用词条。');
  }
  const samples = table.sampleEntries(4);
  if (!samples.some((entry) => parseAssociationEntryJson(entry.content))) {
    throw new Error('该 MDX 不是联想词表格式：词条正文需包含近义词、反义词等联想 JSON 数据。');
  }
  const info: MdxTableInfo = {
    id: id ?? createTableId(),
    fileName: name,
    title: table.header.title || name.replace(/\.mdx$/i, ''),
    description: table.header.description,
    entryCount: table.entryCount,
    fileBytes: table.fileBytes,
    importedAt: Date.now(),
  };
  return { table, info };
}
