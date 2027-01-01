# 3D Infinite Word Associations

English | [简体中文](README.md)

**3D Infinite Word Associations** (3D 无限联想学单词) is an embeddable 3D association sphere and word-table component.

Type a word and the component places its synonyms, antonyms, same-root words, similar spellings, near-homophones, category words, collocations, and phrases on a 3D sphere around the center word. Click any node or any word in the left word tables to make it the new center and keep associating infinitely; a callback lets you sync lookups with your own dictionary panel.

This repository contains only the source code of the association component and the English association word table. Other product features such as the desktop calendar, weather, perpetual calendar, and licensing are not open source.

![3D Infinite Word Associations product showcase](docs/showcase.jpeg)

## Features

- **8 association types**: synonyms, antonyms, same-root words, similar spellings, near-homophones, category words, collocations, and phrases. Each type has a fixed color; the left pane lists the full word tables, and the bottom legend filters by type.
- **True 3D interaction**: a 3D association sphere drawn with Canvas 2D — auto-rotate, drag to rotate, scroll to zoom, hover highlight, and click a node to keep associating.
- **Expanded view**: click "Expand" to open a larger 3D sphere across the component area; press `Esc` or "Restore" to return.
- **Infinite associations**: clicking a sphere node or a table row re-associates around that word; requests are guarded by sequence numbers and results are cached (up to 24 words).
- **Pluggable data sources**: the `AssociationSource` interface with built-in implementations (`JsonAssociationSource`, `UrlJsonSource`, `FunctionAssociationSource`, `ChainedAssociationSource`) for online APIs, JSON word tables, or custom lookup backends.
- **Built-in association MDX import**: the component ships a "＋ Import MDX" control that parses MDX 2.0 association tables in the browser and stores them in IndexedDB. Switch the source between "Auto (association MDX first, base source fallback)" and a specific word table, and remove a table in one click.
- **Bilingual UI**: Chinese / English, detected automatically or set manually.
- **No framework dependency**: only browser Canvas, DOM and IndexedDB, plus `fflate` for zlib decompression of MDX blocks; the build dependencies are just TypeScript and Vite.

## Quick Start

```bash
npm install
npm run dev        # start the local demo (default http://localhost:5173)
npm run build      # type-check and build the demo site to dist/
npm run build:lib  # build the ES module library to dist-lib/
```

`build:lib` outputs `dist-lib/infinite-word-associations.js` and `dist-lib/infinite-word-associations.css`; include the CSS when integrating the component into another project (or import `src/styles.css` directly).

The demo bundles association samples for 400+ common English words (sampled from the full English association table); try `schedule`, `book`, `happy`, `run`, `beautiful`, and so on.

## Using as a Component

```ts
import { AssociationExplorer, JsonAssociationSource } from './src';
import type { AssociationWordMap } from './src';

const words: AssociationWordMap = {
  schedule: {
    synonyms: ['agenda', 'timetable', 'calendar'],
    antonyms: ['disorder'],
    same_root: [{ word: 'scheduler', pos: 'n.' }],
    phrases: [{ word: 'on schedule', translation: '按时' }],
  },
};

const explorer = new AssociationExplorer({
  mount: document.getElementById('association')!,
  source: new JsonAssociationSource(words),
  initialWord: 'schedule',
  autoRotate: true,
  language: 'en',
  // sync your own dictionary panel when a sphere node or table row is clicked
  onWordLookup: (word) => {
    console.log('lookup:', word);
  },
});

// Replace the source or destroy at runtime
// explorer.setSource(newSource);
// explorer.setLanguage('zh');
// explorer.destroy();
```

The `mount` container needs a definite height (e.g. `height: 600px` or a parent layout with `flex: 1; min-height: 0`). Styles ship in `src/styles.css` and are scoped to `.aia-*`.

### Exports (`src/index.ts`)

| Export | Description |
| --- | --- |
| `AssociationExplorer` | Full component: header, search, word tables, 3D sphere, category legend, expanded overlay |
| `AssociationSphereView` | Standalone 3D sphere view (`setGroups(centerWord, groups)`, `setAutoRotate()`, `resume()`, `suspend()`, `getCenterWord()`) |
| `normalizeAssociationPayload` / `associationItems` | Convert compact MDX JSON or full API objects into the category groups used for rendering |
| `ASSOCIATION_KINDS` / `associationKindColor` | Category metadata and fixed colors |
| `JsonAssociationSource` / `UrlJsonSource` / `FunctionAssociationSource` / `ChainedAssociationSource` | Built-in data source implementations |
| `AssociationSource` | Data source interface: `lookup(word, context?) => Promise<unknown>` |
| `MdxFile` / `MdxAssociationSource` / `openAssociationMdx` | Browser-side MDX 2.0 association table reader, validator, and lookup |
| `candidatesForWord` / `normalizeAssociationQuery` / `parseAssociationEntryJson` | Headword candidates, query normalization, and entry JSON parsing |
| `listStoredMdx` / `saveStoredMdx` / `deleteStoredMdx` | Read, save, and delete imported association MDX tables in IndexedDB |

### Data Sources

- `new JsonAssociationSource(data)`: accepts `{ word: payload }` or `{ words: { ... } }` and looks up by lowercase headword.
- `new UrlJsonSource(url)`: lazily fetches a JSON word table once.
- `new FunctionAssociationSource((word) => myBridge(word))`: bridges a sync or async custom lookup.
- `new ChainedAssociationSource(...sources)`: tries each source in order and returns the first non-empty result containing association data (`AssociationExplorer`'s "Auto" mode uses it to place imported association MDX ahead of the base source).

Association JSON accepts both compact keys (`s/a/c/k/p/r/h/similar_spelling`) and long key names (`synonyms/antonyms/categories/topic_words/collocations/phrases/same_root/near_homophones/similarSpelling/similar_spellings`).

## Association MDX Word Tables

[`share/association-mdx/en_assoc.mdx`](share/association-mdx/en_assoc.mdx) is the complete English association MDX word table (201,556 headwords, ~12.5 MB). Each entry body is a single line of association JSON. See [`share/association-mdx/README.en.md`](share/association-mdx/README.en.md) (or the [Chinese edition](share/association-mdx/README.md)) for the full format specification, JSON fields, headword candidate rules, packing instructions, and how to add a new language.

### Importing Association MDX in the Component

`AssociationExplorer` renders an association MDX bar between the header and the content area, so hosts do not need to implement anything:

- **＋ Import MDX**: choose a `.mdx` file; the component parses and validates it in the browser (the extension must be `.mdx`, and at least one of the first 4 entries must contain association JSON), then stores the file data in browser IndexedDB (database `3d-infinite-word-associations`, store `mdx-tables`), restored automatically after reload. The imported table immediately becomes the active source and the current word is looked up again.
- **Source dropdown**: `Auto (association MDX first, base source fallback)` queries all imported association MDX tables in import order and falls back to the `source` passed to the component on a miss; selecting a specific table queries only that table and returns an empty result on a miss without falling back to the base source. The choice is stored in `localStorage` (key `3d-infinite-word-associations.association-mdx-source.v1`).
- **Remove**: after confirmation, deletes the selected table's copy from IndexedDB and returns to "Auto"; the original `.mdx` file is untouched.

Example: in the demo page opened by `npm run dev`, click "＋ Import MDX", choose `share/association-mdx/en_assoc.mdx`, then search for `schedule`, `book`, or `happy` to use the complete offline association table.

The browser MDX reader supports MDX 2.0, UTF-8 / UTF-16LE / UTF-16BE text encodings, and uncompressed or zlib-compressed blocks; encrypted dictionaries and LZO compression are not supported. If a host already manages MDX natively (for example with Tauri's `mdictlib`), it can still hand entries to the component via `FunctionAssociationSource` or `MdxFile`.

## Contributing Association MDX Word Tables for Any Language

This repository currently ships only the complete English table [`share/association-mdx/en_assoc.mdx`](share/association-mdx/en_assoc.mdx). The association MDX format is language-agnostic, and **we welcome contributions of association MDX word tables for any language** so that people using this component can look up associations offline in their own language:

- **Naming and location**: name files `<language-code>_assoc.mdx` (for example `ru_assoc.mdx` Russian, `es_assoc.mdx` Spanish, `fr_assoc.mdx` French, `de_assoc.mdx` German, `ja_assoc.mdx` Japanese, `ko_assoc.mdx` Korean) under `share/association-mdx/`; set the MDX header `Title` to a clear language name (for example "俄语联想词表").
- **Format**: see [`share/association-mdx/README.en.md`](share/association-mdx/README.en.md) ([Chinese edition](share/association-mdx/README.md)) for the three-line source format, association JSON fields (`s/a/c/k/p/r/h/similar_spelling`), packing, headword candidate rules, validation, and a generator skeleton.
- **Inflections**: the component already includes candidate rules for Russian case endings and Spanish/English inflection and plural fallbacks (`candidatesForWord` in `src/mdx.ts`). If a new language's morphology is not covered yet, include common inflected forms as headwords in the MDX, or improve `candidatesForWord` and open a pull request.
- **How to contribute**: open a GitHub issue or pull request with the word table, and state the language, entry count, file size, data sources, and license. Confirm that you have the right to redistribute the data. Association data files are not covered by the MIT license; follow the licenses and attribution requirements of the upstream data. Improvements to lookup rules, generator scripts, and documentation translations are welcome too.

## Directory Structure

```text
.
├── index.html                     # demo entry
├── README.md                      # Chinese documentation
├── README.en.md                   # English README
├── public/demo-data.json          # English association samples for the demo (420 words)
├── docs/
│   ├── showcase.jpeg              # product showcase image
│   └── social-preview.png         # GitHub social preview card image
├── src/
│   ├── associationSphere.ts       # Canvas 3D association sphere view
│   ├── payload.ts                 # association JSON normalization
│   ├── source.ts                  # data source interface and built-in implementations
│   ├── mdx.ts                     # browser-side association MDX reader, validator, and lookup
│   ├── mdx-store.ts               # IndexedDB storage for imported association MDX
│   ├── explorer.ts                # full association component (UI + interaction + state + MDX import)
│   ├── styles.css                 # component and demo styles
│   ├── main.ts                    # demo application
│   └── index.ts                   # library export entry
├── share/association-mdx/
│   ├── README.md                  # association MDX format specification
│   ├── README.en.md               # association MDX format specification (English)
│   └── en_assoc.mdx               # English association MDX word table
├── vite.config.ts                 # demo site build
├── vite.lib.config.ts             # ES module library build
└── LICENSE                        # MIT
```

## License and Data Notice

- The **source code** in this repository is licensed under the [MIT License](LICENSE).
- `share/association-mdx/en_assoc.mdx` and `public/demo-data.json` are association data files and are **not covered by the MIT License**. The association data in `en_assoc.mdx` comes from upstream sources including WordNet 3.1, CMUdict, ECDICT, 词以类记 SAT, Tatoeba, and thesaurus.com (the same sources as the online association service at efollow.cn); follow the licenses and attribution requirements of those upstream sources when using or redistributing it. Association MDX tables contributed by others are also data files outside the MIT License; refer to the source and license they state.

---

© 2026 Blavik Chen · [efollow.cn](https://efollow.cn)
