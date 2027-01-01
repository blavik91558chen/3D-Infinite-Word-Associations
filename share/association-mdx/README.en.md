# Association MDX Word Table Format Specification

English | [简体中文](README.md)

This directory ships the English association word table `en_assoc.mdx`. The format is language-agnostic and can be used to build association MDX word tables for other languages; **you are welcome to create word tables for any language following this specification and contribute them to this repository** (workflow and checklist in Section 8).

| File | Language | Title (MDX Title) | Entries | Size (approx.) |
| --- | --- | --- | ---: | ---: |
| `en_assoc.mdx` | English | 英语联想词表 | 201,556 | 12.5 MB |

The English association data in `en_assoc.mdx` comes from the following sources (recorded in the source data `source` field): WordNet 3.1, CMUdict, ECDICT, 词以类记 SAT, Tatoeba, and thesaurus.com. Data files are not covered by the MIT license; check the licenses and attribution requirements of the upstream data before using or redistributing it.

---

## 1. Overall Structure

Each association MDX consists of three layers:

1. **MDX container**: a standard MDict/MDX file with UTF-8 encoding and zlib compression, whose header carries the `Title` and `Description` attributes.
2. **Input source text**: the packer input is plain text; each entry is always three lines: `headword`, `single-line JSON`, and `</>`.
3. **Entry body JSON**: an object describing the various association types centered on that headword.

The MDX bodies in this directory **store single-line JSON directly**, with no `<html>`, no `<script>`, and no CSS dependencies.

---

## 2. MDX Container Specification

### 2.1 Packing Command

Association MDX files can be generated with any compatible MDict packer (for example the `pack-mdx` command from an MDX toolchain; this repository does not ship a packer executable). A typical command:

```text
pack-mdx --input en_assoc.source.txt --output en_assoc.mdx ^
  --title "英语联想词表" ^
  --description "WorkCal 英语离线联想 MDX 词表：近义、反义、同类、搭配、短语、同根、形近、近音。" ^
  --force
```

Options:

- `--input`: UTF-8 source text; format errors report the line number.
- `--output`: output `.mdx`; `--force` allows overwriting an existing file.
- `--title`: written to the MDX header `Title`, which is the title shown in the host's word-table dropdown. When omitted, the host falls back to the file name.
- `--description`: written to the MDX header `Description`; optional.
- `--stylesheet-file`: optional CSS; association word tables do not need it.
- Packing always processes **UTF-8 source text → UTF-8 MDX**, using the standard MDict index and zlib compression.

The packer is recommended to read the file back and verify it after writing: compare the sorted `(headword, body)` pairs one by one against the source text, and fail on any mismatch. On success it prints something like:

```json
{
  "kind": "MDX",
  "input": "en_assoc.source.txt",
  "output": "en_assoc.mdx",
  "entries": 201556,
  "outputBytes": 13132011,
  "verificationPassed": true
}
```

### 2.2 Entry Body Storage

- Headword key: the string stored in the MDX index; after normalization it should be the lowercase base form (see Section 6).
- Entry body: the single-line JSON text from the second line of the source record; the packer does not add any HTML wrapper.
- Put only one entry per headword to avoid duplicate keys (lookups generally take the first match).

When reading, the component/host also accepts the following wrappers (for old tables or compatibility needs, but **new tables should always use plain JSON**):

- Plain JSON: `{"word":"dom","s":["семья"]}`
- `<script type="application/json">{"word":"dom","s":["семья"]}</script>`
- `<pre>{"word":"dom","s":["семья"]}</pre>` (common HTML entity escapes are supported)

---

## 3. Source Text Input Format

### 3.1 Entry Record Format

UTF-8 encoding (no BOM recommended), LF line endings. Each entry must be exactly three lines:

```text
headword
single-line JSON body
</>
```

Example:

```text
book
{"word":"book","s":["volume","publication"],"a":["cancel"],"c":[["novel","topic"]],"k":[["book in","v.+prep."]],"p":[["book bag","书包，书袋"]],"r":["booklet","booker"],"h":["bush","cook"],"similar_spelling":["brook","rook"]}
</>
```

### 3.2 Parsing Rules

- Three-line records can be written consecutively; no blank line is needed between entries.
- The headword line is `trim()`-ed, must not be empty, and must not contain line breaks; write only the word itself, without HTML.
- The body starts after the headword line and ends at a line containing only `</>`; the body must not be empty.
- The body is stored as raw text with only one trailing newline removed. **Therefore the JSON must be a single complete line**:
  - Do not pretty-print the JSON across multiple lines;
  - `\n` and `\r` inside strings must be escaped (generator scripts usually replace them with spaces);
  - The body must not contain a line that is just `</>`.
- `</>` must be on its own line (surrounding whitespace allowed), and the preceding entry must have a body.
- Blank lines before the headword line are ignored; blank lines between the headword and the body become part of the body, so avoid them.
- Sort headwords in a file in ascending Unicode order when possible, to make comparison and reproduction easier.

---

## 4. Entry JSON Specification

### 4.1 Top-Level Fields

The entry body is a JSON object. `word` is the center word / headword; the remaining fields describe association categories. Besides `word`, the object **must contain at least one valid association field**, otherwise import validation will not treat the entry as association data.

Compact keys (used by `en_assoc.mdx`):

| Key | Type | Meaning | UI category | Recommended limit |
| --- | --- | --- | --- | ---: |
| `word` | `string` | Center word / base form; should match the MDX headword | Current association center | — |
| `s` | `string[]` | Synonyms / near-synonyms | Synonyms | 24 |
| `a` | `string[]` | Antonyms | Antonyms | 8 |
| `c` | `(string \| [string, string])[]` | Category words; the second item of a pair is the category label | Category words | 12 |
| `k` | `(string \| [string, string])[]` | Collocations; the second item of a pair is the collocation pattern/label | Collocations | 12 |
| `p` | `(string \| [string, string])[]` | Phrases; the second item of a pair is the Chinese translation | Phrases | 20 |
| `r` | `string[]` | Same-root / word-family words | Same-root words | 18 |
| `h` | `string[]` | Near-homophones | Near-homophones | 8 |
| `similar_spelling` | `string[]` | Similar spellings (note the standard key name uses an underscore) | Similar spellings | 8 |

Notes:

- The simplest array element is a string; use a two-item array `[word, label/translation]` when extra information is needed:
  - The second item of `c` is treated as `topic` (category label) by the component;
  - The second item of `k` is treated as `pattern` (collocation pattern) by the component;
  - The second item of `p` is treated as `translation` (phrase translation) by the component.
- Two-item arrays should strictly contain two items; drop an empty label and use a plain string instead to reduce size.
- Within each array, sort by word frequency / association strength from high to low and deduplicate case-insensitively; do not include the center word itself.
- Fields may be omitted; do not emit empty category fields (not even `[]`) to keep entries smaller.
- Full API object fields such as `strength` and `pos` are not required in this format; the component accepts object items, but compact MDX tables should consistently use strings/two-item arrays.
- When reading, the component also accepts long key names (`synonyms`, `antonyms`, `categories`, `topic_words`, `collocations`, `phrases`, `same_root`, `near_homophones`, `similarSpelling`, `similar_spellings`); however, new word tables should use the compact keys above, which are smaller and match existing files.

### 4.2 Full Example

```json
{"word":"book","s":["volume","publication"],"a":["cancel","dismiss"],"c":[["novel","topic"],["reading","topic"]],"k":[["book in","v.+prep."],["book up","v.+adv."]],"p":[["book bag","书包，书袋"],["by the book","按规矩"]],"r":["booklet","booker","bookable"],"h":["bush","cook","look"],"similar_spelling":["brook","rook","cook"]}
```

> Real output omits empty fields and never contains `[]`.

### 4.3 JSON Writing Requirements

- UTF-8; output Chinese, Cyrillic, and other scripts directly (`ensure_ascii=False`), not as `\uXXXX`.
- Single line with compact separators: `json.dumps(payload, ensure_ascii=False, separators=(",", ":"))`.
- Replace newlines/carriage returns in keys and string values with spaces so the three-line source format is not broken.
- Do not write JSON that contains only `word` and no association fields.

---

## 5. Sources and Fields of the Bundled File

| File | Source | Fields used | Notes |
| --- | --- | --- | --- |
| `en_assoc.mdx` | English association JSON word table (`associations.json.gz`, same source as the efollow.cn online association API) | `s/a/c/k/p/h/r/similar_spelling` | Field mapping: `synonyms→s`, `antonyms→a`, `topic_words(topic)+categories→c`, `collocations(pattern)→k`, `phrases(translation)→p`, `same_root→r`, `near_homophones→h`, `similar_spelling→similar_spelling`; the upstream data already provides same-root, similar-spelling, and near-homophone relations. |

This file uses no HTML wrapper and contains no `styles`/CSS references; `word` always matches the MDX headword.

Other languages can be built with the same field specification: for example Russian typically uses `s/a/c/k/r/similar_spelling` (same-root words and similar spellings can be derived from local dictionary headwords), while Spanish may additionally include `p/h` fields.

---

## 6. Headword Rules and Query Matching

### 6.1 Writing Headwords

- Use the **lowercase base form / dictionary lemma** as the MDX headword when possible, and make the `word` field match it exactly.
- Do not surround headwords with punctuation, spaces, or accents; when accents need to be kept (such as Spanish headwords), the query side will also try de-accented candidates.
- Do not repeat the same headword in one file; merge homographs into a single entry (or express the multiple senses in `s/a/...`).
- Normalize headwords before generation exactly like lookups do: trim, lowercase, collapse repeated whitespace, convert curly quotes to straight quotes, and map Russian `ё→е`.

### 6.2 Query Candidate Rules

When the component or host looks up an MDX table, generate candidate headwords in the following order and query them one by one, returning the first hit:

1. Raw input, lowercase, Russian `ё→е`, normalized punctuation/whitespace, Latin accent folding (`áéíóúüà → aeiouua`);
2. If the word contains Cyrillic: strip common Russian case endings, and handle `-ся/-сь`, `-ь/-й/-с`;
3. Otherwise try plural, gender, verb conjugation, and `s/es/ed/ing` ending fallbacks following Spanish/English rules.

Implications for new languages:

- If the language has cases or conjugations that the existing candidate rules do not cover, **the safest approach is to also include common inflected forms as headwords in the MDX**, or add candidate rules for that language to `candidatesForWord` in `src/mdx.ts` and contribute them back to this repository.
- When a specific table is selected in the component, only that MDX is queried and a miss returns an empty result without falling back to the base source; in "Auto" mode a miss continues with other imported tables and the base source.

---

## 7. Import and Validation Recommendations

When importing an association MDX table, check the following in order:

1. The file extension must be `.mdx`, and the file must exist and open with an MDict library;
2. The word table must not be empty;
3. Check the first 4 entries: at least one body must parse as JSON after removing wrappers such as `<script type="application/json">` / `<pre>`, and the object must contain at least one association field besides `word` (`s/a/c/k/p/r/h/synonyms/antonyms/categories/topic_words/collocations/phrases/same_root/near_homophones/similar_spelling`, etc.);
4. Read the MDX header `Title` as the display name (fall back to the file name when missing); `Description` is optional;
5. Register the table and clear the association cache.

Therefore, even a tiny test word table should contain at least one entry with valid association JSON; if all of the first 4 entries are invalid, the file is rejected as "not an association word table".

---

## 8. Workflow for Creating a New Language MDX

### 8.1 Recommended Generator Skeleton

```python
import json
from pathlib import Path

entries: dict[str, dict[str, object]] = {
    "casa": {
        "s": ["hogar", "vivienda"],
        "a": ["calle"],
        "c": [["edificio", "上位"]],
        "k": [["casa de campo", "N + de + N"]],
        "p": [["en casa", "在家"]],
        "r": ["casero"],
        "h": ["caza"],
        "similar_spelling": ["cama"],
    },
}
source = Path("xx_assoc.source.txt")
with source.open("w", encoding="utf-8", newline="\n") as out:
    for word in sorted(entries):
        payload = {"word": word, **entries[word]}
        if len(payload) <= 1:
            continue
        body = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
        body = body.replace("\n", " ").replace("\r", " ")
        out.write(f"{word}\n{body}\n</>\n")
```

Then use any compatible packer as described in Section 2.1 to produce `xx_assoc.mdx`, and import it into the host or component for verification.

### 8.2 Pre-Generation Checklist

- [ ] Headwords are lowercase base forms and match the `word` field;
- [ ] Every entry has at least one association field, and empty fields are omitted;
- [ ] `s/a/r/h/similar_spelling` are string arrays; `c/k/p` are strings or `[word, label/translation]` pairs;
- [ ] All lists are deduplicated case-insensitively, sorted, and do not contain the center word itself;
- [ ] JSON is single-line, compact, UTF-8, with no raw newlines/carriage returns;
- [ ] Source text headwords are sorted in ascending order and each entry ends with a line containing only `</>`;
- [ ] `--title` uses a clear language name so word-table dropdowns are easy to recognize;
- [ ] Packing succeeds and prints `verificationPassed: true`;
- [ ] After importing into the host or component, spot-check: a base-form word, an inflected word, and a word with no result.

### 8.3 Integration with the 3D Association Component

- The `3D Infinite Word Associations` component in this repository includes a browser-side MDX 2.0 reader (`src/mdx.ts`) and can directly import and query association MDX tables built to this specification: click "＋ Import MDX" in the component, choose the `.mdx` file, and once validation passes it is saved to IndexedDB and immediately used as the active source for lookups.
- To read tables in your own code, use `openAssociationMdx(data, fileName)` to validate and open the table, then `new MdxAssociationSource(table)` to query with the headword candidate rules; alternatively convert the MDX to JSON and pass it to `JsonAssociationSource`, or bridge a native MDict library (such as Tauri/Rust `mdictlib`) through `FunctionAssociationSource`.
- The component supports MDX 2.0, UTF-8 / UTF-16LE / UTF-16BE, and uncompressed or zlib-compressed text word tables by default; encrypted dictionaries and LZO compression are not supported. Keep these parameters when packing new word tables.
