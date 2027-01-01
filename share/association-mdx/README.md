# 联想 MDX 词表格式规范

简体中文 | [English](README.en.md)

本目录附带英语联想词表 `en_assoc.mdx`。该格式与语言无关，可用于制作其他语种的联想 MDX；**欢迎按本规范制作各语种联想词表并贡献到本仓库**（流程与检查清单见第 8 节）。

| 文件 | 语言 | 标题（MDX Title） | 词条数 | 大小（约） |
| --- | --- | --- | ---: | ---: |
| `en_assoc.mdx` | 英语 | 英语联想词表 | 201,556 | 12.5 MB |

`en_assoc.mdx` 的英文联想数据来源（写入源数据 `source` 字段）：WordNet 3.1、CMUdict、ECDICT、词以类记 SAT、Tatoeba、thesaurus.com。数据文件不在 MIT 许可范围内，使用或再分发前请自行确认上游数据的许可与署名要求。

---

## 1. 总体结构

每个联想 MDX 由三层组成：

1. **MDX 容器**：标准 MDict/MDX 文件，UTF-8 编码、zlib 压缩，文件头带 `Title` / `Description` 属性。
2. **输入源文本**：打包器的输入是纯文本，每条词条固定为三行：`词头`、`单行 JSON`、`</>`。
3. **词条正文 JSON**：一个对象，描述以该词头为中心词的各类联想词。

本目录的 MDX 正文**直接存放单行 JSON**，不包 `<html>`、不包 `<script>`、不带 CSS 依赖。

---

## 2. MDX 容器规范

### 2.1 打包命令

联想 MDX 可使用任意兼容的 MDict 打包器生成（例如 MDX 工具链中的 `pack-mdx` 命令；本仓库不附带打包器可执行文件）。典型命令：

```text
pack-mdx --input en_assoc.source.txt --output en_assoc.mdx ^
  --title "英语联想词表" ^
  --description "WorkCal 英语离线联想 MDX 词表：近义、反义、同类、搭配、短语、同根、形近、近音。" ^
  --force
```

参数说明：

- `--input`：UTF-8 源文本；格式错误时报错行号。
- `--output`：输出 `.mdx`；`--force` 允许覆盖已有文件。
- `--title`：写入 MDX 头 `Title`，即宿主词表下拉列表中显示的标题。省略时宿主会回退到文件名。
- `--description`：写入 MDX 头 `Description`，可省略。
- `--stylesheet-file`：可选 CSS；联想词表不需要。
- 打包固定按 **UTF-8 源文本 → UTF-8 MDX** 处理，使用 MDict 标准索引和 zlib 压缩。

推荐打包器在写完后自动回读校验：按排序后的 `(词头, 正文)` 与源文本逐条比对，不一致即失败。成功时输出类似：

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

### 2.2 词条正文存储方式

- 词头键：存储在 MDX 索引中的字符串，规范化后应为小写原形（见第 6 节）。
- 词条正文：就是源文本第二行的单行 JSON 原文；打包器不会额外加 HTML 外壳。
- 每个词头只放一条词条，避免重名键（查询时一般取第一个匹配项）。

组件/宿主读取时也兼容以下包装形式（旧词表或兼容需要时可用，但**新词表建议一律用纯 JSON**）：

- 纯 JSON：`{"word":"dom","s":["семья"]}`
- `<script type="application/json">{"word":"dom","s":["семья"]}</script>`
- `<pre>{"word":"dom","s":["семья"]}</pre>`（支持常见 HTML 实体转义）

---

## 3. 源文本输入格式

### 3.1 词条记录格式

UTF-8 编码（建议无 BOM），LF 换行。每个词条必须是三行：

```text
词头
单行JSON正文
</>
```

示例：

```text
book
{"word":"book","s":["volume","publication"],"a":["cancel"],"c":[["novel","topic"]],"k":[["book in","v.+prep."]],"p":[["book bag","书包，书袋"]],"r":["booklet","booker"],"h":["bush","cook"],"similar_spelling":["brook","rook"]}
</>
```

### 3.2 解析规则

- 三行记录可以连续书写，词条之间不需要空行。
- 词头行会 `trim()`，不能为空、不能含换行；建议只写词本身，不写 HTML。
- 正文从词头行之后开始，直到遇到单独一行的 `</>` 结束；正文不能为空。
- 正文按原始文本保存，只在末尾去掉一个换行。**因此 JSON 必须是完整的一行**：
  - 不要在多行格式化 JSON；
  - 字符串中的 `\n`、`\r` 要转义（生成脚本通常直接替换为空格）；
  - 正文中不能出现单独成行的 `</>`。
- `</>` 必须独占一行（允许前后空白），且前面的词条必须有正文。
- 空行在词头行之前会被忽略；词头之后到正文之间的空行会进入正文，务必要避免。
- 文件内词头建议按 Unicode 升序排序，便于比对与复现。

---

## 4. 词条 JSON 规范

### 4.1 顶层字段

词条正文是一个 JSON 对象。`word` 为中心词/词头，其余为联想分类字段。除 `word` 外，**至少包含一个有效联想字段**，否则导入校验不会把该词条视为联想数据。

紧凑键（`en_assoc.mdx` 使用）：

| 键 | 类型 | 含义 | 界面分类 | 推荐上限 |
| --- | --- | --- | --- | ---: |
| `word` | `string` | 中心词/原形，应与 MDX 词头一致 | 当前联想中心 | — |
| `s` | `string[]` | 同义词/近义词 | 近义词 | 24 |
| `a` | `string[]` | 反义词 | 反义词 | 8 |
| `c` | `(string \| [string, string])[]` | 同类词；二元数组第二项为同类标签 | 同类词 | 12 |
| `k` | `(string \| [string, string])[]` | 搭配；二元数组第二项为搭配格式/标签 | 搭配 | 12 |
| `p` | `(string \| [string, string])[]` | 短语/词组；二元数组第二项为中文译文 | 词组短语 | 20 |
| `r` | `string[]` | 同根词/同族词 | 同根词 | 18 |
| `h` | `string[]` | 近音词 | 近音词 | 8 |
| `similar_spelling` | `string[]` | 形近词（注意标准键名是下划线） | 形近词 | 8 |

补充说明：

- 数组元素最简单的形式是字符串；需要附加说明时用二元数组 `[词, 标签/译文]`：
  - `c` 的第二项会被组件当作 `topic`（同类标签）处理；
  - `k` 的第二项会被组件当作 `pattern`（搭配格式）处理；
  - `p` 的第二项会被组件当作 `translation`（短语译文）处理。
- 二元数组推荐严格写两项，空标签直接退化为字符串，减少体积。
- 每个数组内建议按词频/关联强度从高到低排序，并按小写去重；不要包含中心词本身。
- 字段可以省略；空的分类字段不要输出（`[]` 也不必要），这样词条更小。
- `strength`、`pos` 等完整 API 对象字段不是本格式的必需内容；组件兼容对象形式，但紧凑 MDX 建议统一使用字符串/二元数组。
- 组件读取时也兼容完整键名（`synonyms`、`antonyms`、`categories`、`topic_words`、`collocations`、`phrases`、`same_root`、`near_homophones`、`similarSpelling`、`similar_spellings`）；但新词表统一使用上表的紧凑键，体积更小且与现有文件一致。

### 4.2 完整示例

```json
{"word":"book","s":["volume","publication"],"a":["cancel","dismiss"],"c":[["novel","topic"],["reading","topic"]],"k":[["book in","v.+prep."],["book up","v.+adv."]],"p":[["book bag","书包，书袋"],["by the book","按规矩"]],"r":["booklet","booker","bookable"],"h":["bush","cook","look"],"similar_spelling":["brook","rook","cook"]}
```

> 实际生成时会省略空字段，不会出现 `[]`。

### 4.3 JSON 写法要求

- UTF-8，中文/西里尔字母等直接输出（`ensure_ascii=False`），不要转成 `\uXXXX`。
- 单行、紧凑分隔符：`json.dumps(payload, ensure_ascii=False, separators=(",", ":"))`。
- 键名、字符串值中的换行/回车替换为空格，避免破坏三行源文本格式。
- 只包含 `word` 且没有其他联想字段的 JSON 不要写入。

---

## 5. 当前附带文件的数据来源与字段

| 文件 | 来源 | 使用的字段 | 说明 |
| --- | --- | --- | --- |
| `en_assoc.mdx` | 英文联想 JSON 词表（`associations.json.gz`，与 efollow.cn 在线联想接口同源） | `s/a/c/k/p/h/r/similar_spelling` | 字段映射：`synonyms→s`、`antonyms→a`、`topic_words(topic)+categories→c`、`collocations(pattern)→k`、`phrases(translation)→p`、`same_root→r`、`near_homophones→h`、`similar_spelling→similar_spelling`；上游已带同根/形近/近音。 |

该文件不使用 HTML 包装，也不包含 `styles`/CSS 引用；`word` 统一与 MDX 词头相同。

其他语种可按同样的字段规范制作：例如俄语通常使用 `s/a/c/k/r/similar_spelling`（可从本地词典词头派生同根词与形近词）；西班牙语可能额外包含 `p/h` 字段。

---

## 6. 词头规范与查询匹配

### 6.1 词头书写

- 建议使用**小写原形/词典 lemma** 作为 MDX 词头，并让 `word` 字段与之完全一致。
- 词头两端不要带标点、空格或重音符号；如需保留重音（如西班牙语词典头），查询方会额外尝试去重音候选。
- 不要在同一文件中重复同一词头；若同形异义，请合并到同一词条（或在 `s/a/...` 中体现多义关系）。
- 生成前对词头做与查询一致的规范化：去首尾空白、转小写、合并连续空格、弯曲引号转直引号；俄语 `ё→е`。

### 6.2 查询候选规则

组件或宿主查询 MDX 时，建议按以下顺序生成候选词头并逐个查询，命中第一条即返回：

1. 原始输入、转小写、俄语 `ё→е`、规范化标点空白、拉丁重音折叠（`áéíóúüà → aeiouua`）；
2. 若含西里尔字母：去掉常见俄语变格词尾，并处理 `-ся/-сь`、`-ь/-й/-с`；
3. 否则按西语/英语规则尝试复数、阴阳性、动词变位及 `s/es/ed/ing` 等词尾还原。

对新增语种的启示：

- 如果该语言有变格/变位，而现有候选规则不覆盖它，**最稳妥的做法是在 MDX 中同时收录常见变格形式作为词头**，或者在 `src/mdx.ts` 的 `candidatesForWord` 中增加该语言的候选规则并贡献回本仓库。
- 在组件中选中某一部词表后只查询该 MDX，未命中时直接返回空结果、不再回退基础数据源；选择“自动”时未命中会继续尝试其他已导入词表和基础数据源。

---

## 7. 导入与校验建议

宿主导入联想 MDX 时，建议依次检查：

1. 文件扩展名必须是 `.mdx`，且文件存在、可被 MDict 库打开；
2. 词表非空；
3. 检查前 4 条词条，至少有一条正文去掉 `<script type="application/json">` / `<pre>` 等包装后能被解析为 JSON，且对象中除 `word` 外至少包含一个联想字段（`s/a/c/k/p/r/h/synonyms/antonyms/categories/topic_words/collocations/phrases/same_root/near_homophones/similar_spelling` 等之一）；
4. 读取 MDX 头 `Title` 作为显示名称（缺省回退文件名），`Description` 可选；
5. 登记词表并清空联想缓存。

因此制作新词表时，即使是很小的测试词表也至少放入 1 条含有效联想 JSON 的词条；如果前 4 条都是无效内容，会被判定为“不是联想词表格式”而拒绝导入。

---

## 8. 制作新语种 MDX 的流程

### 8.1 推荐的生成脚本骨架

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

然后用任意兼容打包器按 2.1 节生成 `xx_assoc.mdx`，并在宿主中导入检查。

### 8.2 生成前检查清单

- [ ] 词头已转小写原形，且与 `word` 字段一致；
- [ ] 每个词条至少一个联想字段，空字段已省略；
- [ ] `s/a/r/h/similar_spelling` 是字符串数组，`c/k/p` 是字符串或 `[词, 标签/译文]` 二元数组；
- [ ] 所有列表已按小写去重、排序，且不包含中心词自己；
- [ ] JSON 是单行、紧凑、UTF-8，无原始换行/回车；
- [ ] 源文本词头升序排列，每条以单独一行 `</>` 结束；
- [ ] `--title` 使用清晰的语种名称，方便词表下拉识别；
- [ ] 打包成功输出 `verificationPassed: true`；
- [ ] 导入宿主后抽查：原形词、带变格/变位的词、空结果词各测一次。

### 8.3 与 3D 联想组件的集成

- 本仓库的 `3D Infinite Word Associations` 组件内置浏览器端 MDX 2.0 读取器（`src/mdx.ts`），可以直接导入并查询按本规范制作的联想 MDX：在组件中点击“＋ 导入联想MDX”选择 `.mdx` 文件，校验通过后保存到 IndexedDB，并立即作为当前来源参与查询。
- 在自己的代码中读取时，可用 `openAssociationMdx(data, fileName)` 校验并打开词表，再用 `new MdxAssociationSource(table)` 按候选词头规则查询；也可以先把 MDX 转成 JSON 后交给 `JsonAssociationSource`，或通过 `FunctionAssociationSource` 桥接原生层的 MDict 库（如 Tauri/Rust 的 `mdictlib`）。
- 组件默认支持 MDX 2.0、UTF-8 / UTF-16LE / UTF-16BE、未压缩或 zlib 压缩的文本词表，不支持加密词典与 LZO 压缩；打包新词表时请保持这些参数。
