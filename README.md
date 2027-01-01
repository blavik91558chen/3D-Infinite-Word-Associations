# 3D Infinite Word Associations

[English](README.en.md) | 简体中文

**3D 无限联想学单词** —— 可嵌入的 3D 联想球与联想词表组件。

输入一个单词，组件以中心词为球心，把近义词、反义词、同根词、形近词、近音词、同类词、搭配与词组短语铺在 3D 球面上；点击任意节点或左侧词表中的单词会以该词为新中心继续无限联想，并可通过回调同步查询宿主自己的词典。

本仓库只包含该联想组件的源码与英语联想词表；桌面日历、天气、万年历、注册授权等其他产品功能不在开源范围内。

![3D Infinite Word Associations 产品展示图](docs/showcase.jpeg)

## 特性

- **8 类联想**：近义词、反义词、同根词、形近词、近音词、同类词、搭配、词组短语；分类颜色固定，左侧按分类列出完整词表，底部图例可筛选分类。
- **真正的 3D 交互**：Canvas 2D 绘制的 3D 联想球，自动旋转、拖动旋转、滚轮缩放、悬停高亮、点击节点继续联想。
- **放大视图**：点击“放大”在全组件区域打开放大的 3D 联想球，`Esc` 或“还原”返回。
- **无限联想**：点击球上节点或词表行会以该词为中心重新获取联想词；请求带序号保护，结果自动缓存（最多 24 个词）。
- **可插拔数据源**：`AssociationSource` 接口与内置实现（`JsonAssociationSource`、`UrlJsonSource`、`FunctionAssociationSource`、`ChainedAssociationSource`），可接在线接口、JSON 词表或自定义查询后端。
- **内置联想 MDX 导入**：组件自带“＋ 导入联想MDX”入口，浏览器端直接读取 MDX 2.0 联想词表并保存到 IndexedDB；下拉切换“自动（联想MDX优先，未命中用基础数据源）”或指定词表，可一键移除。
- **双语界面**：中文 / English 自动或手动切换。
- **零框架依赖**：仅使用浏览器 Canvas、DOM 与 IndexedDB，另加 `fflate` 用于 MDX 块的 zlib 解压；构建依赖只有 TypeScript 与 Vite。

## 快速开始

```bash
npm install
npm run dev      # 打开本地演示（默认 http://localhost:5173）
npm run build    # 类型检查并构建演示站点到 dist/
npm run build:lib  # 以 ES 模块库形式构建到 dist-lib/
```

`build:lib` 会同时输出 `dist-lib/infinite-word-associations.js` 与 `dist-lib/infinite-word-associations.css`；集成到其他项目时请一并引入该 CSS（或直接引入 `src/styles.css`）。

演示页面内置了 400 多个常用英文词的联想样本（由完整英文联想词表抽样而来），可尝试输入 `schedule`、`book`、`happy`、`run`、`beautiful` 等。

## 作为组件使用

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
  language: 'zh',
  // 点击球上节点 / 词表行时同步自己的词典面板
  onWordLookup: (word) => {
    console.log('lookup:', word);
  },
});

// 运行时替换数据源或销毁
// explorer.setSource(newSource);
// explorer.setLanguage('en');
// explorer.destroy();
```

`mount` 容器需要有明确高度（如 `height: 600px` 或 `flex: 1; min-height: 0` 的父布局），样式已随 `src/styles.css` 自带并限定在 `.aia-*` 作用域内。

### 导出内容（`src/index.ts`）

| 导出 | 说明 |
| --- | --- |
| `AssociationExplorer` | 完整组件：标题栏、搜索、词表、3D 球、分类图例、放大浮层 |
| `AssociationSphereView` | 可单独使用的 3D 球视图（`setGroups(centerWord, groups)`、`setAutoRotate()`、`resume()`、`suspend()`、`getCenterWord()`） |
| `normalizeAssociationPayload` / `associationItems` | 把紧凑 MDX JSON 或完整 API 对象转换成渲染所需的分类组 |
| `ASSOCIATION_KINDS` / `associationKindColor` | 分类元数据与固定颜色 |
| `JsonAssociationSource` / `UrlJsonSource` / `FunctionAssociationSource` / `ChainedAssociationSource` | 内置数据源实现 |
| `AssociationSource` | 数据源接口：`lookup(word, context?) => Promise<unknown>` |
| `MdxFile` / `MdxAssociationSource` / `openAssociationMdx` | 浏览器端 MDX 2.0 联想词表读取、校验与查询 |
| `candidatesForWord` / `normalizeAssociationQuery` / `parseAssociationEntryJson` | 词头候选、查询规范化与词条 JSON 解析 |
| `listStoredMdx` / `saveStoredMdx` / `deleteStoredMdx` | IndexedDB 中已导入联想 MDX 的读取、保存与删除 |

### 数据源

- `new JsonAssociationSource(data)`：接受 `{ word: payload }` 或 `{ words: { ... } }`，按小写词头查找。
- `new UrlJsonSource(url)`：按需 `fetch` 一个 JSON 词表，只加载一次。
- `new FunctionAssociationSource((word) => myBridge(word))`：把同步/异步自定义查询桥接给组件。
- `new ChainedAssociationSource(...sources)`：依次尝试多个数据源，返回第一个含联想数据的非空结果（`AssociationExplorer` 的“自动”模式用它把已导入的联想 MDX 排在基础数据源之前）。

联想 JSON 同时兼容紧凑键（`s/a/c/k/p/r/h/similar_spelling`）和完整键名（`synonyms/antonyms/categories/topic_words/collocations/phrases/same_root/near_homophones/similarSpelling/similar_spellings`）。

## 联想 MDX 词表

[`share/association-mdx/en_assoc.mdx`](share/association-mdx/en_assoc.mdx) 是完整的英语联想 MDX 词表（201,556 条词头，约 12.5 MB），格式为每个词头的正文直接存放单行联想 JSON。详细格式规范、JSON 字段、词头候选规则、打包方法与新增语种流程见 [`share/association-mdx/README.md`](share/association-mdx/README.md)。

### 在组件中导入联想 MDX

`AssociationExplorer` 标题栏与内容区之间自带联想 MDX 控制条，无需宿主额外实现：

- **＋ 导入联想MDX**：选择 `.mdx` 文件后，组件在浏览器内解析并校验（扩展名必须为 `.mdx`，且前 4 条词条中至少一条是联想 JSON），随后把文件数据存入浏览器 IndexedDB（库名 `3d-infinite-word-associations`，表 `mdx-tables`），刷新页面后自动恢复；导入的词表会立即成为当前来源并重新查询当前单词。
- **来源下拉**：`自动（联想MDX优先，未命中用基础数据源）` 会按导入顺序依次查询所有联想 MDX，未命中再回退到构造组件时传入的 `source`；选中某一部词表后只查该词表，未命中返回空结果、不回落基础数据源。选择会记录在 `localStorage`（键 `3d-infinite-word-associations.association-mdx-source.v1`）。
- **移除**：确认后从 IndexedDB 删除当前词表的副本并恢复“自动”，原 `.mdx` 文件不受影响。

导入示例：在 `npm run dev` 打开的演示页面点击“＋ 导入联想MDX”，选择 `share/association-mdx/en_assoc.mdx`，然后搜索 `schedule`、`book`、`happy` 即可使用完整的离线联想词表。

浏览器端 MDX 读取器支持 MDX 2.0、UTF-8 / UTF-16LE / UTF-16BE 文本编码，以及未压缩或 zlib 压缩的数据块；不支持加密词典和 LZO 压缩。若宿主已在原生层管理 MDX（如 Tauri 的 `mdictlib`），也可以继续通过 `FunctionAssociationSource` 或 `MdxFile` 直接交给组件。

## 欢迎制作各语种的联想 MDX 词表

本仓库目前只附带完整的英语联想词表 [`share/association-mdx/en_assoc.mdx`](share/association-mdx/en_assoc.mdx)。联想 MDX 格式与语言无关，**欢迎大家为任意语种制作并贡献联想 MDX 词表**，让使用该组件的人都能离线查询自己语言的联想词：

- **命名与位置**：建议按 `<语言代码>_assoc.mdx` 命名（如 `ru_assoc.mdx` 俄语、`es_assoc.mdx` 西班牙语、`fr_assoc.mdx` 法语、`de_assoc.mdx` 德语、`ja_assoc.mdx` 日语、`ko_assoc.mdx` 韩语等），放在 `share/association-mdx/` 目录；MDX 头 `Title` 写清晰的语种名称（如“俄语联想词表”）。
- **格式规范**：见 [`share/association-mdx/README.md`](share/association-mdx/README.md)（[English](share/association-mdx/README.en.md)），其中说明了三行源文本格式、联想 JSON 字段（`s/a/c/k/p/r/h/similar_spelling`）、打包方法、词头候选规则、校验要求和生成脚本骨架。
- **词形变化**：组件内置了俄语变格词尾以及西班牙语、英语变位和复数还原等候选规则（`src/mdx.ts` 的 `candidatesForWord`）。如果新语种的变格/变位规则尚未覆盖，可在 MDX 中同时收录常见变形词头，或改进 `candidatesForWord` 并提交 PR。
- **贡献方式**：通过 GitHub Issue 或 Pull Request 提交词表，请说明语种、词条数、文件大小、数据来源与许可，并确认你有权再分发这些数据。联想数据文件不在 MIT 许可范围内，请遵守上游数据各自的许可与署名要求；也欢迎提交查询规则改进、生成脚本和多语言文档翻译。

## 目录结构

```text
.
├── index.html                     # 演示入口
├── README.md                      # 中文说明
├── README.en.md                   # English README
├── public/demo-data.json          # 演示用英文联想样本（420 个词）
├── docs/
│   ├── showcase.jpeg              # 产品展示图
│   └── social-preview.png         # GitHub 社交分享卡片图
├── src/
│   ├── associationSphere.ts       # Canvas 3D 联想球视图
│   ├── payload.ts                 # 联想 JSON 规范化
│   ├── source.ts                  # 数据源接口与内置实现
│   ├── mdx.ts                     # 浏览器端联想 MDX 读取、校验与查询
│   ├── mdx-store.ts               # 已导入联想 MDX 的 IndexedDB 存储
│   ├── explorer.ts                # 完整联想组件（UI + 交互 + 状态 + MDX 导入）
│   ├── styles.css                 # 组件与演示样式
│   ├── main.ts                    # 演示应用
│   └── index.ts                   # 库导出入口
├── share/association-mdx/
│   ├── README.md                  # 联想 MDX 格式规范
│   ├── README.en.md               # 联想 MDX 格式规范（English）
│   └── en_assoc.mdx               # 英语联想 MDX 词表
├── vite.config.ts                 # 演示站点构建
├── vite.lib.config.ts             # ES 模块库构建
└── LICENSE                        # MIT
```

## 开源协议与数据说明

- 本仓库**源代码**以 [MIT License](LICENSE) 开源。
- `share/association-mdx/en_assoc.mdx` 与 `public/demo-data.json` 是联想数据文件，**不在 MIT 许可范围内**。`en_assoc.mdx` 的联想数据来源于 WordNet 3.1、CMUdict、ECDICT、词以类记 SAT、Tatoeba、thesaurus.com 等上游数据（与 efollow.cn 在线联想服务同源），使用或再分发时请遵守各自的许可与署名要求。其他贡献者提交的联想 MDX 词表同样属于数据文件，不在 MIT 许可范围内，请以其声明的来源与许可为准。

---

© 2026 Blavik Chen · [efollow.cn](https://efollow.cn)
