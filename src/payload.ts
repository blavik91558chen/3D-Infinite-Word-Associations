import type {
  AssociationKind,
  AssociationSphereGroup,
  AssociationSphereItem,
} from './associationSphere';

export interface AssociationApiItem {
  word?: unknown;
  strength?: unknown;
  pos?: unknown;
  pattern?: unknown;
  topic?: unknown;
  translation?: unknown;
}

export type AssociationPairField = 'topic' | 'pattern' | 'translation';

export interface AssociationResult {
  word: string;
  groups: AssociationSphereGroup[];
}

/** Raw payload keys accepted by the component (compact MDX keys and long API keys). */
const ASSOCIATION_DATA_KEYS = [
  's', 'a', 'c', 'k', 'p', 'r', 'h',
  'synonyms', 'antonyms', 'categories', 'topic_words', 'topicWords',
  'collocations', 'phrases', 'same_root', 'sameRoot',
  'similar_spelling', 'similarSpelling', 'similar_spellings',
  'near_homophones', 'nearHomophones',
] as const;

export function hasAssociationData(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const record = raw as Record<string, unknown>;
  return ASSOCIATION_DATA_KEYS.some((key) => record[key] !== undefined && record[key] !== null);
}

/**
 * Normalize one association list. Accepts:
 * - strings: `["happy", "glad"]`
 * - compact pairs: `[["book in", "v.+prep."]]` when `pairField` is given
 * - API objects: `[{ "word": "happy", "strength": 4, "pos": "adj." }]`
 */
export function associationItems(
  raw: unknown,
  pairField?: AssociationPairField,
): AssociationSphereItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const items: AssociationSphereItem[] = [];
  for (const entry of raw) {
    let word = '';
    let strength: number | undefined;
    let pos: string | undefined;
    let pattern: string | undefined;
    let topic: string | undefined;
    let translation: string | undefined;
    if (typeof entry === 'string') {
      word = entry.trim();
    } else if (Array.isArray(entry) && pairField) {
      // Compact association MDX payloads store categories, collocations and
      // phrases as [word, label/translation] pairs.
      word = typeof entry[0] === 'string' ? entry[0].trim() : '';
      const label = entry.length > 1 && entry[1] != null ? String(entry[1]).trim() : '';
      if (label) {
        if (pairField === 'topic') topic = label;
        else if (pairField === 'pattern') pattern = label;
        else translation = label;
      }
    } else if (entry && typeof entry === 'object') {
      const item = entry as AssociationApiItem;
      word = typeof item.word === 'string' ? item.word.trim() : '';
      const numericStrength = Number(item.strength);
      if (Number.isFinite(numericStrength) && numericStrength > 0) {
        strength = Math.max(1, Math.min(5, Math.round(numericStrength)));
      }
      pos = typeof item.pos === 'string' && item.pos.trim() ? item.pos.trim() : undefined;
      pattern = typeof item.pattern === 'string' && item.pattern.trim() ? item.pattern.trim() : undefined;
      topic = typeof item.topic === 'string' && item.topic.trim() ? item.topic.trim() : undefined;
      translation = typeof item.translation === 'string' && item.translation.trim()
        ? item.translation.trim()
        : undefined;
    }
    const key = word.toLowerCase();
    if (!word || seen.has(key)) continue;
    seen.add(key);
    items.push({ word, strength, pos, pattern, topic, translation });
  }
  return items;
}

/**
 * Convert a raw association payload (compact MDX keys or long API keys) into
 * the ordered list of groups rendered by {@link AssociationSphereView}.
 */
export function normalizeAssociationPayload(raw: unknown, requestedWord = ''): AssociationResult {
  const data = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const categoryItems = [
    ...associationItems(data.topic_words ?? data.topicWords),
    ...associationItems(data.categories, 'topic'),
    ...associationItems(data.c, 'topic'),
  ];
  const categoryWords = new Set<string>();
  const mergedCategories = categoryItems.filter((item) => {
    const key = item.word.toLowerCase();
    if (categoryWords.has(key)) return false;
    categoryWords.add(key);
    return true;
  });
  const definitions: Array<[AssociationKind, unknown]> = [
    ['sameRoot', data.same_root ?? data.sameRoot ?? data.r],
    ['antonym', data.antonyms ?? data.a],
    ['synonym', data.synonyms ?? data.s],
    ['similarSpelling', data.similar_spelling ?? data.similarSpelling ?? data.similar_spellings],
    ['nearHomophone', data.near_homophones ?? data.nearHomophones ?? data.h],
    ['category', mergedCategories],
    ['collocation', associationItems(data.collocations ?? data.k, 'pattern')],
    ['phrase', associationItems(data.phrases ?? data.p, 'translation')],
  ];
  const groups: AssociationSphereGroup[] = definitions
    .map(([kind, items]) => ({ kind, items: associationItems(items) }))
    .filter((group) => group.items.length > 0);
  return {
    word: typeof data.word === 'string' && data.word.trim()
      ? data.word.trim()
      : typeof data.lemma === 'string' && data.lemma.trim()
        ? data.lemma.trim()
        : requestedWord,
    groups,
  };
}
