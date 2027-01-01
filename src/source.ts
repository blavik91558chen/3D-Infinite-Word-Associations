import { hasAssociationData } from './payload';

export interface AssociationSourceContext {
  signal?: AbortSignal;
}

/**
 * Data source used by the association explorer. It receives a word and returns
 * one raw association payload (see `normalizeAssociationPayload` in `payload.ts`).
 */
export interface AssociationSource {
  lookup(word: string, context?: AssociationSourceContext): Promise<unknown>;
}

export type AssociationWordMap = Record<string, unknown>;

export class JsonAssociationSource implements AssociationSource {
  private readonly words: AssociationWordMap;
  private readonly index = new Map<string, string>();

  /**
   * @param data Either a flat `{ word: payload }` map, or an object with a
   *   `words` property holding that map (such as an exported association table).
   */
  constructor(data: unknown) {
    const words = JsonAssociationSource.extractWords(data);
    this.words = words;
    for (const word of Object.keys(words)) {
      const key = word.trim().toLowerCase();
      if (key && !this.index.has(key)) this.index.set(key, word);
    }
  }

  private static extractWords(data: unknown): AssociationWordMap {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
    const record = data as Record<string, unknown>;
    if (record.words && typeof record.words === 'object' && !Array.isArray(record.words)) {
      return record.words as AssociationWordMap;
    }
    return record;
  }

  get size(): number {
    return this.index.size;
  }

  async lookup(word: string): Promise<unknown> {
    const key = word.trim().toLowerCase();
    if (!key) return {};
    const actual = this.index.get(key);
    return actual ? this.words[actual] ?? {} : {};
  }
}

/**
 * Lazy JSON source for large association tables. The JSON document is fetched
 * once and can be laid out either as `{ word: payload }` or `{ words: { ... } }`.
 */
export class UrlJsonSource implements AssociationSource {
  private table: Promise<JsonAssociationSource> | null = null;

  constructor(private readonly url: string) {}

  async lookup(word: string, context?: AssociationSourceContext): Promise<unknown> {
    let table = this.table;
    if (!table) {
      table = this.load(context);
      this.table = table;
    }
    try {
      const source = await table;
      return source.lookup(word);
    } catch (error) {
      if (this.table === table) this.table = null;
      throw error;
    }
  }

  private load(context?: AssociationSourceContext): Promise<JsonAssociationSource> {
    return fetch(this.url, { signal: context?.signal })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Failed to load association table: HTTP ${response.status}`);
        }
        return response.json() as Promise<unknown>;
      })
      .then((data) => new JsonAssociationSource(data));
  }
}

/** Wrap a custom resolver, e.g. an MDX lookup implemented by a host app. */
export class FunctionAssociationSource implements AssociationSource {
  constructor(
    private readonly resolver: (
      word: string,
      context?: AssociationSourceContext,
    ) => Promise<unknown> | unknown,
  ) {}

  async lookup(word: string, context?: AssociationSourceContext): Promise<unknown> {
    return this.resolver(word, context);
  }
}

/**
 * Try each source in order and return the first payload that contains
 * association data. Used by "auto" mode: association MDX tables first, then
 * the explorer's base source. Errors from intermediate sources are skipped;
 * an error from the final source propagates.
 */
export class ChainedAssociationSource implements AssociationSource {
  private readonly sources: AssociationSource[];

  constructor(...sources: AssociationSource[]) {
    this.sources = sources;
  }

  async lookup(word: string, context?: AssociationSourceContext): Promise<unknown> {
    for (let index = 0; index < this.sources.length; index++) {
      const source = this.sources[index];
      let result: unknown;
      try {
        result = await source.lookup(word, context);
      } catch (error) {
        if (index === this.sources.length - 1) throw error;
        continue;
      }
      if (hasAssociationData(result)) return result;
    }
    return {};
  }
}
