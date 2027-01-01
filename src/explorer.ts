import './styles.css';
import {
  ASSOCIATION_KINDS,
  AssociationSphereView,
  associationKindColor,
  type AssociationKind,
  type AssociationSphereGroup,
} from './associationSphere';
import { normalizeAssociationPayload, type AssociationResult } from './payload';
import { candidatesForWord, MdxFile, openAssociationMdx, type MdxTableInfo } from './mdx';
import { deleteStoredMdx, listStoredMdx, saveStoredMdx, type StoredMdxRecord } from './mdx-store';
import { ChainedAssociationSource, type AssociationSource } from './source';

export type AssociationLanguage = 'zh' | 'en';

export interface AssociationExplorerOptions {
  /** Container element. Its content is replaced by the explorer. */
  mount: HTMLElement;
  /** Association data source, e.g. `JsonAssociationSource` or a custom MDX bridge. */
  source: AssociationSource;
  /** Word to associate on load. When omitted, the search prompt is shown. */
  initialWord?: string;
  /** Rotate the 3D sphere automatically. Defaults to `true`. */
  autoRotate?: boolean;
  /** UI language, defaults to `zh` for Chinese browsers and `en` otherwise. */
  language?: AssociationLanguage;
  /**
   * Called when a word is about to be associated after user navigation
   * (clicking a sphere node or a table row). Useful for syncing a dictionary panel.
   */
  onWordLookup?: (word: string) => void;
}

interface ExplorerLabels {
  title: string;
  subtitle: string;
  inputPlaceholder: string;
  inputLabel: string;
  search: string;
  wordPaneTitle: string;
  wordPaneHint: string;
  expand: string;
  expandTitle: string;
  canvasLabel: string;
  overlayTitle: string;
  overlayHint: string;
  restore: string;
  restoreTitle: string;
  loading: string;
  prompt: string;
  empty: string;
  errorPrefix: string;
  groupEmptyInitial: string;
  groupEmptyFiltered: string;
  none: string;
  mdxSourceLabel: string;
  mdxSelectTitle: string;
  mdxImport: string;
  mdxImportTitle: string;
  mdxImporting: string;
  mdxImported: string;
  mdxImportedNotSaved: string;
  mdxImportFailed: string;
  mdxAuto: string;
  mdxEntriesUnit: string;
  mdxRemove: string;
  mdxRemoveTitle: string;
  mdxRemoved: string;
  mdxRemoveFailed: string;
  mdxConfirmRemove: string;
  mdxLoadFailed: string;
}

const LABELS: Record<AssociationLanguage, ExplorerLabels> = {
  zh: {
    title: '3D 无限联想学单词',
    subtitle: '拖动旋转 · 滚轮缩放 · 点击单词继续联想',
    inputPlaceholder: '输入单词开始联想…',
    inputLabel: '输入联想单词',
    search: '联想',
    wordPaneTitle: '联想词表',
    wordPaneHint: '滚轮或拖动查看',
    expand: '⤢ 放大',
    expandTitle: '放大 3D 联想球',
    canvasLabel: '3D 单词联想球',
    overlayTitle: '3D 无限联想球',
    overlayHint: '拖动旋转 · 滚轮缩放 · 点击单词继续联想',
    restore: '还原',
    restoreTitle: '关闭放大视图',
    loading: '正在生成 3D 联想球…',
    prompt: '输入一个单词开始联想。',
    empty: '没有找到更多联想词，试试另一个单词。',
    errorPrefix: '联想数据暂不可用：',
    groupEmptyInitial: '加载单词后，近义词、反义词、同根词等分类表会显示在这里。',
    groupEmptyFiltered: '当前中心词没有这一分类的单词。',
    none: '暂无',
    mdxSourceLabel: '联想 MDX 词表',
    mdxSelectTitle: '选择联想词表来源',
    mdxImport: '＋ 导入联想MDX',
    mdxImportTitle: '导入联想 MDX 词表（.mdx）',
    mdxImporting: '正在导入联想 MDX 词表…',
    mdxImported: '已导入“{title}”（{count} 条联想词）',
    mdxImportedNotSaved: '已导入“{title}”（{count} 条联想词），但无法保存到本地存储，刷新后会丢失：{message}',
    mdxImportFailed: '联想 MDX 词表导入失败：{message}',
    mdxAuto: '自动（联想MDX优先，未命中用基础数据源）',
    mdxEntriesUnit: '条',
    mdxRemove: '移除',
    mdxRemoveTitle: '移除当前选中的联想 MDX 词表',
    mdxRemoved: '已移除联想 MDX 词表。',
    mdxRemoveFailed: '移除联想 MDX 词表失败：{message}',
    mdxConfirmRemove: '移除联想 MDX 词表“{title}”？浏览器本地存储中的副本会被删除，原 .mdx 文件不受影响。',
    mdxLoadFailed: '读取已保存的联想 MDX 失败：{message}',
  },
  en: {
    title: '3D Infinite Word Associations',
    subtitle: 'Drag to rotate · Scroll to zoom · Click a word to keep associating',
    inputPlaceholder: 'Type a word to associate…',
    inputLabel: 'Word to associate',
    search: 'Associate',
    wordPaneTitle: 'Word tables',
    wordPaneHint: 'Scroll or drag to browse',
    expand: '⤢ Expand',
    expandTitle: 'Expand the 3D association sphere',
    canvasLabel: '3D association sphere',
    overlayTitle: '3D Association Sphere',
    overlayHint: 'Drag to rotate · Scroll to zoom · Click a word to keep associating',
    restore: 'Restore',
    restoreTitle: 'Close expanded view',
    loading: 'Building the 3D association sphere…',
    prompt: 'Type a word to begin.',
    empty: 'No further associations found. Try another word.',
    errorPrefix: 'Association source unavailable: ',
    groupEmptyInitial: 'Synonym, antonym and word-family tables appear here after a word is loaded.',
    groupEmptyFiltered: 'This group has no words for the current center word.',
    none: 'None',
    mdxSourceLabel: 'Association MDX word tables',
    mdxSelectTitle: 'Choose association word source',
    mdxImport: '＋ Import MDX',
    mdxImportTitle: 'Import association MDX word table (.mdx)',
    mdxImporting: 'Importing association MDX…',
    mdxImported: 'Imported “{title}” ({count} entries).',
    mdxImportedNotSaved: 'Imported “{title}” ({count} entries), but it could not be saved to local storage and will be lost on refresh: {message}',
    mdxImportFailed: 'Association MDX import failed: {message}',
    mdxAuto: 'Auto (association MDX first, base source fallback)',
    mdxEntriesUnit: 'entries',
    mdxRemove: 'Remove',
    mdxRemoveTitle: 'Remove the selected association MDX word table',
    mdxRemoved: 'Association MDX removed.',
    mdxRemoveFailed: 'Could not remove association MDX: {message}',
    mdxConfirmRemove: 'Remove association MDX “{title}”? The copy stored in this browser will be deleted; the original .mdx file is not affected.',
    mdxLoadFailed: 'Could not load saved association MDX: {message}',
  },
};

const CACHE_LIMIT = 24;
const MDX_SELECTION_STORAGE_KEY = '3d-infinite-word-associations.association-mdx-source.v1';

type AssociationStatusState = 'idle' | 'loading' | 'ready' | 'empty' | 'error';

interface LoadedMdxTable {
  record: StoredMdxRecord;
  source: AssociationSource;
  persisted: boolean;
}

function formatLabel(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match,
  );
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Opens a stored MDX buffer lazily on first lookup and keeps the parsed table. */
class StoredMdxSource implements AssociationSource {
  private file: MdxFile | null;

  constructor(private readonly record: StoredMdxRecord, file?: MdxFile) {
    this.file = file ?? null;
  }

  async lookup(word: string): Promise<unknown> {
    let file = this.file;
    if (!file) {
      file = MdxFile.open(this.record.data);
      this.file = file;
    }
    for (const candidate of candidatesForWord(word)) {
      const payload = file.lookupPayload(candidate);
      if (payload) return payload;
    }
    return {};
  }
}

const TEMPLATE = `
<section class="aia-panel" aria-label="3D Infinite Word Associations">
  <header class="aia-head">
    <div class="aia-title">
      <span class="aia-orb" aria-hidden="true"></span>
      <span class="aia-title-text">
        <strong class="aia-title-main"></strong>
        <small class="aia-title-sub"></small>
      </span>
    </div>
    <form class="aia-search" autocomplete="off">
      <input class="aia-input" type="search" spellcheck="false" />
      <button class="aia-submit" type="submit"></button>
    </form>
  </header>
  <div class="aia-mdx" role="group">
    <input class="aia-mdx-file" type="file" accept=".mdx" hidden />
    <button class="aia-mdx-import" type="button"></button>
    <select class="aia-mdx-select"></select>
    <button class="aia-mdx-remove" type="button"></button>
    <span class="aia-mdx-status" aria-live="polite"></span>
  </div>
  <div class="aia-body">
    <aside class="aia-words">
      <div class="aia-words-head">
        <strong class="aia-words-title"></strong>
        <small class="aia-words-hint"></small>
      </div>
      <div class="aia-groups"></div>
    </aside>
    <div class="aia-visual">
      <div class="aia-stage">
        <canvas class="aia-canvas"></canvas>
        <button class="aia-expand" type="button"></button>
        <div class="aia-status"></div>
      </div>
      <div class="aia-legend" role="group"></div>
    </div>
  </div>
</section>
<div class="aia-overlay hidden" role="dialog" aria-modal="true">
  <div class="aia-overlay-toolbar">
    <div class="aia-overlay-titles">
      <strong class="aia-overlay-title"></strong>
      <small class="aia-overlay-hint"></small>
    </div>
    <button class="aia-overlay-close" type="button"></button>
  </div>
  <div class="aia-overlay-stage">
    <canvas class="aia-overlay-canvas"></canvas>
    <div class="aia-overlay-status aia-status"></div>
  </div>
</div>
`;

function findElement<T extends Element>(root: ParentNode, selector: string): T {
  const node = root.querySelector(selector);
  if (!node) throw new Error(`AssociationExplorer: missing element ${selector}`);
  return node as T;
}

export class AssociationExplorer {
  private readonly mount: HTMLElement;
  private readonly root: HTMLDivElement;
  private readonly panel: HTMLElement;
  private readonly form: HTMLFormElement;
  private readonly input: HTMLInputElement;
  private readonly submit: HTMLButtonElement;
  private readonly titleMain: HTMLElement;
  private readonly titleSub: HTMLElement;
  private readonly wordsTitle: HTMLElement;
  private readonly wordsHint: HTMLElement;
  private readonly groupList: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly expandButton: HTMLButtonElement;
  private readonly status: HTMLElement;
  private readonly legend: HTMLElement;
  private readonly overlay: HTMLElement;
  private readonly overlayTitle: HTMLElement;
  private readonly overlayHint: HTMLElement;
  private readonly overlayClose: HTMLButtonElement;
  private readonly overlayCanvas: HTMLCanvasElement;
  private readonly overlayStatus: HTMLElement;
  private readonly mdxBar: HTMLElement;
  private readonly mdxFileInput: HTMLInputElement;
  private readonly mdxImport: HTMLButtonElement;
  private readonly mdxSelect: HTMLSelectElement;
  private readonly mdxRemove: HTMLButtonElement;
  private readonly mdxStatus: HTMLElement;
  private readonly sphere: AssociationSphereView;
  private readonly overlaySphere: AssociationSphereView;
  private readonly onWordLookup?: (word: string) => void;

  private baseSource: AssociationSource;
  private source: AssociationSource;
  private language: AssociationLanguage;
  private autoRotate: boolean;
  private cache = new Map<string, AssociationResult>();
  private result: AssociationResult | null = null;
  private counts: Map<AssociationKind, number> | null = null;
  private selectedKind: 'all' | AssociationKind = 'all';
  private statusState: AssociationStatusState = 'idle';
  private errorMessage = '';
  private requestSequence = 0;
  private overlayOpen = false;
  private mdxTables: LoadedMdxTable[] = [];
  private mdxSelectedId = '';
  private mdxLoaded = false;
  private mdxImporting = false;
  private mdxStatusMessage = '';
  private mdxStatusIsError = false;
  private mdxLoadPromise: Promise<void> | null = null;
  private destroyed = false;

  private readonly handleKeydown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && this.overlayOpen) this.closeOverlay();
  };

  constructor(options: AssociationExplorerOptions) {
    if (!(options.mount instanceof HTMLElement)) {
      throw new TypeError('AssociationExplorer: options.mount must be an HTMLElement');
    }
    this.mount = options.mount;
    this.baseSource = options.source;
    this.source = options.source;
    this.onWordLookup = options.onWordLookup;
    this.language = options.language
      ?? (typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en');
    this.autoRotate = options.autoRotate ?? true;

    this.root = document.createElement('div');
    this.root.className = 'aia';
    this.root.innerHTML = TEMPLATE;

    this.panel = findElement<HTMLElement>(this.root, '.aia-panel');
    this.form = findElement<HTMLFormElement>(this.root, '.aia-search');
    this.input = findElement<HTMLInputElement>(this.root, '.aia-input');
    this.submit = findElement<HTMLButtonElement>(this.root, '.aia-submit');
    this.titleMain = findElement<HTMLElement>(this.root, '.aia-title-main');
    this.titleSub = findElement<HTMLElement>(this.root, '.aia-title-sub');
    this.wordsTitle = findElement<HTMLElement>(this.root, '.aia-words-title');
    this.wordsHint = findElement<HTMLElement>(this.root, '.aia-words-hint');
    this.groupList = findElement<HTMLElement>(this.root, '.aia-groups');
    this.canvas = findElement<HTMLCanvasElement>(this.root, '.aia-canvas');
    this.expandButton = findElement<HTMLButtonElement>(this.root, '.aia-expand');
    this.status = findElement<HTMLElement>(this.root, '.aia-stage .aia-status');
    this.legend = findElement<HTMLElement>(this.root, '.aia-legend');
    this.overlay = findElement<HTMLElement>(this.root, '.aia-overlay');
    this.overlayTitle = findElement<HTMLElement>(this.root, '.aia-overlay-title');
    this.overlayHint = findElement<HTMLElement>(this.root, '.aia-overlay-hint');
    this.overlayClose = findElement<HTMLButtonElement>(this.root, '.aia-overlay-close');
    this.overlayCanvas = findElement<HTMLCanvasElement>(this.root, '.aia-overlay-canvas');
    this.overlayStatus = findElement<HTMLElement>(this.root, '.aia-overlay-status');
    this.mdxBar = findElement<HTMLElement>(this.root, '.aia-mdx');
    this.mdxFileInput = findElement<HTMLInputElement>(this.root, '.aia-mdx-file');
    this.mdxImport = findElement<HTMLButtonElement>(this.root, '.aia-mdx-import');
    this.mdxSelect = findElement<HTMLSelectElement>(this.root, '.aia-mdx-select');
    this.mdxRemove = findElement<HTMLButtonElement>(this.root, '.aia-mdx-remove');
    this.mdxStatus = findElement<HTMLElement>(this.root, '.aia-mdx-status');

    this.sphere = new AssociationSphereView(this.canvas, (word) => void this.search(word, true));
    this.sphere.setAutoRotate(this.autoRotate);
    this.overlaySphere = new AssociationSphereView(
      this.overlayCanvas,
      (word) => void this.search(word, true),
    );
    this.overlaySphere.setAutoRotate(this.autoRotate);

    this.mount.replaceChildren(this.root);
    this.applyLabels();
    this.bindEvents();
    this.renderLegend(null);
    this.renderGroups();
    this.refreshStatus();
    this.sphere.resume();

    this.mdxSelectedId = this.readStoredSelection();
    this.mdxLoadPromise = this.loadStoredMdx();

    const initialWord = options.initialWord?.trim() ?? '';
    if (initialWord) void this.search(initialWord, false);
  }

  /** Associate a word. Returns when the current request has been rendered. */
  async search(rawWord: string, lookupWord = true): Promise<void> {
    const word = rawWord.trim().replace(/[‘’]/g, "'");
    if (!word) {
      this.input.focus();
      return;
    }
    if (lookupWord) this.onWordLookup?.(word);

    const sequence = ++this.requestSequence;
    this.statusState = 'loading';
    this.errorMessage = '';
    this.refreshStatus();

    try {
      const key = word.toLowerCase();
      let result = this.cache.get(key);
      if (!result) {
        const response = await this.source.lookup(word);
        if (sequence !== this.requestSequence) return;
        result = normalizeAssociationPayload(response, word);
        this.remember(key, result);
      }
      if (sequence !== this.requestSequence) return;

      this.input.value = result.word;
      this.result = result;
      const counts = new Map<AssociationKind, number>();
      for (const group of result.groups) counts.set(group.kind, group.items.length);
      this.counts = counts;
      if (this.selectedKind !== 'all' && !counts.get(this.selectedKind)) {
        this.selectedKind = 'all';
      }
      this.renderLegend(counts);
      this.renderGroups();
      this.syncSpheres();
      const nodeCount = result.groups.reduce((sum, group) => sum + group.items.length, 0);
      this.statusState = nodeCount > 0 ? 'ready' : 'empty';
      this.refreshStatus();
      if (lookupWord && word.toLowerCase() !== result.word.toLowerCase()) {
        this.onWordLookup?.(result.word);
      }
    } catch (error) {
      if (sequence !== this.requestSequence) return;
      this.errorMessage = error instanceof Error ? error.message : String(error);
      this.result = { word, groups: [] };
      this.counts = new Map();
      this.selectedKind = 'all';
      this.renderLegend(this.counts);
      this.renderGroups();
      this.sphere.setGroups(word, []);
      if (this.overlayOpen) this.overlaySphere.setGroups(word, []);
      this.statusState = 'error';
      this.refreshStatus();
    }
  }

  /** Replace the base data source and reload the current word when available. */
  setSource(source: AssociationSource): void {
    this.baseSource = source;
    this.rebuildSource();
    this.refreshAfterSourceChange();
  }

  private refreshAfterSourceChange(): void {
    this.cache.clear();
    const word = this.result?.word || this.input.value.trim();
    if (word) {
      void this.search(word, false);
      return;
    }
    this.requestSequence++;
    this.result = null;
    this.counts = null;
    this.selectedKind = 'all';
    this.statusState = 'idle';
    this.errorMessage = '';
    this.renderLegend(null);
    this.renderGroups();
    this.sphere.setGroups('', []);
    if (this.overlayOpen) this.overlaySphere.setGroups('', []);
    this.refreshStatus();
  }

  private rebuildSource(): void {
    if (this.mdxSelectedId) {
      const selected = this.mdxTables.find(
        (table) => table.record.id === this.mdxSelectedId,
      );
      if (selected) {
        this.source = selected.source;
        return;
      }
      this.mdxSelectedId = '';
      this.persistMdxSelection();
    }
    if (this.mdxTables.length === 0) {
      this.source = this.baseSource;
      return;
    }
    this.source = new ChainedAssociationSource(
      ...this.mdxTables.map((table) => table.source),
      this.baseSource,
    );
  }

  setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
    this.sphere.setAutoRotate(enabled);
    this.overlaySphere.setAutoRotate(enabled);
  }

  setLanguage(language: AssociationLanguage): void {
    this.language = language;
    this.applyLabels();
    this.renderLegend(this.counts);
    this.renderGroups();
    this.refreshStatus();
  }

  getCenterWord(): string {
    return this.result?.word || this.input.value.trim();
  }

  destroy(): void {
    this.destroyed = true;
    this.requestSequence++;
    this.sphere.suspend();
    this.overlaySphere.suspend();
    document.removeEventListener('keydown', this.handleKeydown);
    this.root.remove();
  }

  private get labels(): ExplorerLabels {
    return LABELS[this.language];
  }

  private applyLabels(): void {
    const labels = this.labels;
    this.root.dataset.lang = this.language;
    this.panel.setAttribute('aria-label', labels.title);
    this.titleMain.textContent = labels.title;
    this.titleSub.textContent = labels.subtitle;
    this.input.placeholder = labels.inputPlaceholder;
    this.input.setAttribute('aria-label', labels.inputLabel);
    this.submit.textContent = labels.search;
    this.wordsTitle.textContent = this.selectedKind === 'all'
      ? labels.wordPaneTitle
      : this.kindLabel(this.selectedKind);
    this.wordsHint.textContent = labels.wordPaneHint;
    this.expandButton.textContent = labels.expand;
    this.expandButton.title = labels.expandTitle;
    this.expandButton.setAttribute('aria-label', labels.expandTitle);
    this.canvas.setAttribute('aria-label', labels.canvasLabel);
    this.overlayTitle.textContent = labels.overlayTitle;
    this.overlayHint.textContent = labels.overlayHint;
    this.overlayClose.textContent = labels.restore;
    this.overlayClose.title = labels.restoreTitle;
    this.overlayClose.setAttribute('aria-label', labels.restoreTitle);
    this.overlayCanvas.setAttribute('aria-label', labels.canvasLabel);
    this.legend.setAttribute('aria-label', labels.wordPaneTitle);
    this.mdxBar.setAttribute('aria-label', labels.mdxSourceLabel);
    this.mdxImport.textContent = labels.mdxImport;
    this.mdxImport.title = labels.mdxImportTitle;
    this.mdxImport.setAttribute('aria-label', labels.mdxImportTitle);
    this.mdxSelect.title = labels.mdxSelectTitle;
    this.mdxSelect.setAttribute('aria-label', labels.mdxSelectTitle);
    this.mdxRemove.textContent = labels.mdxRemove;
    this.mdxRemove.title = labels.mdxRemoveTitle;
    this.mdxRemove.setAttribute('aria-label', labels.mdxRemoveTitle);
    this.mdxFileInput.setAttribute('aria-label', labels.mdxImportTitle);
    this.renderMdxControls();
  }

  private bindEvents(): void {
    this.form.addEventListener('submit', (event) => {
      event.preventDefault();
      void this.search(this.input.value, true);
    });
    this.expandButton.addEventListener('click', () => this.openOverlay());
    this.overlayClose.addEventListener('click', () => this.closeOverlay());
    document.addEventListener('keydown', this.handleKeydown);
    this.mdxImport.addEventListener('click', () => {
      if (!this.mdxImport.disabled) this.mdxFileInput.click();
    });
    this.mdxFileInput.addEventListener('change', () => {
      const file = this.mdxFileInput.files?.[0];
      this.mdxFileInput.value = '';
      if (file) void this.importMdxFile(file);
    });
    this.mdxSelect.addEventListener('change', () => {
      this.mdxSelectedId = this.mdxSelect.value;
      this.persistMdxSelection();
      this.mdxStatusMessage = '';
      this.mdxStatusIsError = false;
      this.renderMdxControls();
      this.rebuildSource();
      this.refreshAfterSourceChange();
    });
    this.mdxRemove.addEventListener('click', () => {
      void this.removeSelectedMdx();
    });
  }

  private readStoredSelection(): string {
    try {
      return localStorage.getItem(MDX_SELECTION_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  }

  private persistMdxSelection(): void {
    try {
      if (this.mdxSelectedId) {
        localStorage.setItem(MDX_SELECTION_STORAGE_KEY, this.mdxSelectedId);
      } else {
        localStorage.removeItem(MDX_SELECTION_STORAGE_KEY);
      }
    } catch {
      // 本地存储不可用时保持当前会话选择。
    }
  }

  private async loadStoredMdx(): Promise<void> {
    try {
      const records = await listStoredMdx();
      if (this.destroyed) return;
      this.mdxTables = records
        .filter((record) => record && typeof record.id === 'string' && record.data)
        .sort((left, right) => (left.importedAt ?? 0) - (right.importedAt ?? 0))
        .map((record) => ({
          record,
          source: new StoredMdxSource(record),
          persisted: true,
        }));
    } catch (error) {
      if (this.destroyed) return;
      this.mdxTables = [];
      this.mdxStatusMessage = formatLabel(this.labels.mdxLoadFailed, { message: errorText(error) });
      this.mdxStatusIsError = true;
    }
    this.mdxLoaded = true;
    if (this.mdxSelectedId
      && !this.mdxTables.some((table) => table.record.id === this.mdxSelectedId)) {
      this.mdxSelectedId = '';
      this.persistMdxSelection();
    }
    this.renderMdxControls();
    this.rebuildSource();
    if (this.mdxTables.length > 0) this.refreshAfterSourceChange();
  }

  private renderMdxControls(): void {
    const labels = this.labels;
    if (this.mdxLoaded && this.mdxSelectedId
      && !this.mdxTables.some((table) => table.record.id === this.mdxSelectedId)) {
      this.mdxSelectedId = '';
      this.persistMdxSelection();
    }
    const fragment = document.createDocumentFragment();
    const automatic = document.createElement('option');
    automatic.value = '';
    automatic.textContent = labels.mdxAuto;
    fragment.appendChild(automatic);
    for (const table of this.mdxTables) {
      const info: MdxTableInfo = table.record;
      const option = document.createElement('option');
      option.value = info.id;
      option.textContent = info.title || info.fileName;
      option.title = `${info.fileName} · ${info.entryCount} ${labels.mdxEntriesUnit}`;
      fragment.appendChild(option);
    }
    this.mdxSelect.replaceChildren(fragment);
    this.mdxSelect.value = this.mdxSelectedId;
    this.mdxRemove.disabled = !this.mdxSelectedId || this.mdxImporting;
    this.mdxImport.disabled = this.mdxImporting || !this.mdxLoaded;
    this.mdxStatus.textContent = this.mdxStatusMessage;
    this.mdxStatus.classList.toggle('is-error', this.mdxStatusIsError);
  }

  private async importMdxFile(file: File): Promise<void> {
    if (this.mdxImporting) return;
    this.mdxImporting = true;
    this.mdxStatusMessage = this.labels.mdxImporting;
    this.mdxStatusIsError = false;
    this.renderMdxControls();
    try {
      if (this.mdxLoadPromise) await this.mdxLoadPromise;
      if (this.destroyed) return;
      const data = await file.arrayBuffer();
      if (this.destroyed) return;
      const opened = openAssociationMdx(data, file.name);
      const fileName = opened.info.fileName.toLowerCase();
      const existing = this.mdxTables.find(
        (table) => table.record.fileName.toLowerCase() === fileName,
      );
      const info: MdxTableInfo = {
        ...opened.info,
        id: existing?.record.id ?? opened.info.id,
      };
      const record: StoredMdxRecord = { ...info, data };
      let persisted = true;
      let saveError = '';
      try {
        await saveStoredMdx(record);
      } catch (error) {
        persisted = false;
        saveError = errorText(error);
      }
      if (this.destroyed) return;
      const loaded: LoadedMdxTable = {
        record,
        source: new StoredMdxSource(record, opened.table),
        persisted,
      };
      if (existing) {
        const index = this.mdxTables.indexOf(existing);
        this.mdxTables.splice(index, 1, loaded);
      } else {
        this.mdxTables.push(loaded);
      }
      this.mdxSelectedId = info.id;
      this.persistMdxSelection();
      this.mdxStatusMessage = persisted
        ? formatLabel(this.labels.mdxImported, { title: info.title, count: info.entryCount })
        : formatLabel(this.labels.mdxImportedNotSaved, {
          title: info.title,
          count: info.entryCount,
          message: saveError,
        });
      this.mdxStatusIsError = !persisted;
      this.rebuildSource();
      this.refreshAfterSourceChange();
    } catch (error) {
      if (this.destroyed) return;
      this.mdxStatusMessage = formatLabel(this.labels.mdxImportFailed, { message: errorText(error) });
      this.mdxStatusIsError = true;
    } finally {
      this.mdxImporting = false;
      if (!this.destroyed) this.renderMdxControls();
    }
  }

  private async removeSelectedMdx(): Promise<void> {
    const id = this.mdxSelectedId;
    if (!id) return;
    const target = this.mdxTables.find((table) => table.record.id === id);
    const title = target?.record.title || id;
    const confirmed = typeof window === 'undefined'
      || window.confirm(formatLabel(this.labels.mdxConfirmRemove, { title }));
    if (!confirmed) return;
    if (target?.persisted) {
      try {
        await deleteStoredMdx(id);
      } catch (error) {
        if (this.destroyed) return;
        this.mdxStatusMessage = formatLabel(this.labels.mdxRemoveFailed, {
          message: errorText(error),
        });
        this.mdxStatusIsError = true;
        this.renderMdxControls();
        return;
      }
    }
    if (this.destroyed) return;
    this.mdxTables = this.mdxTables.filter((table) => table.record.id !== id);
    this.mdxSelectedId = '';
    this.persistMdxSelection();
    this.mdxStatusMessage = this.labels.mdxRemoved;
    this.mdxStatusIsError = false;
    this.renderMdxControls();
    this.rebuildSource();
    this.refreshAfterSourceChange();
  }

  private kindLabel(kind: AssociationKind): string {
    const meta = ASSOCIATION_KINDS.find((item) => item.kind === kind);
    if (!meta) return kind;
    return this.language === 'zh' ? meta.zh : meta.en;
  }

  private remember(key: string, result: AssociationResult): void {
    if (!this.cache.has(key) && this.cache.size >= CACHE_LIMIT) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(key, result);
  }

  private renderLegend(counts: Map<AssociationKind, number> | null): void {
    const labels = this.labels;
    const entries: Array<{
      kind: 'all' | AssociationKind;
      zh: string;
      en: string;
      color: string;
      count?: number;
    }> = [
      { kind: 'all', zh: '全部', en: 'All', color: '#4f6ef7' },
      ...ASSOCIATION_KINDS.map((meta) => ({
        ...meta,
        color: associationKindColor(meta.kind),
        count: counts?.get(meta.kind),
      })),
    ];
    const fragment = document.createDocumentFragment();
    for (const entry of entries) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'aia-legend-item';
      const active = this.selectedKind === entry.kind;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
      const dot = document.createElement('i');
      dot.className = 'aia-legend-dot';
      dot.style.background = entry.color;
      const text = document.createElement('span');
      text.className = 'aia-legend-label';
      const base = this.language === 'zh' ? entry.zh : entry.en;
      text.textContent = base;
      const unavailable = Boolean(counts && entry.kind !== 'all' && !entry.count);
      button.disabled = unavailable;
      button.classList.toggle('is-empty', unavailable);
      button.title = unavailable
        ? `${base} · ${labels.none}`
        : `${base}${entry.count !== undefined ? ` (${entry.count})` : ''}`;
      button.append(dot, text);
      if (!unavailable) {
        button.addEventListener('click', () => this.selectKind(entry.kind));
      }
      fragment.appendChild(button);
    }
    this.legend.replaceChildren(fragment);
  }

  private renderGroups(): void {
    const labels = this.labels;
    const groups = this.result?.groups ?? [];
    this.wordsTitle.textContent = this.selectedKind === 'all'
      ? labels.wordPaneTitle
      : this.kindLabel(this.selectedKind);
    const visible = this.selectedKind === 'all'
      ? groups
      : groups.filter((group) => group.kind === this.selectedKind);
    const fragment = document.createDocumentFragment();

    if (visible.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'aia-groups-empty';
      empty.textContent = groups.length === 0
        ? (this.statusState === 'empty' ? labels.empty : labels.groupEmptyInitial)
        : labels.groupEmptyFiltered;
      fragment.appendChild(empty);
      this.groupList.replaceChildren(fragment);
      return;
    }

    for (const group of visible) {
      const meta = ASSOCIATION_KINDS.find((item) => item.kind === group.kind);
      const section = document.createElement('section');
      section.className = 'aia-table';
      const title = document.createElement('div');
      title.className = 'aia-table-title';
      const dot = document.createElement('i');
      dot.style.background = associationKindColor(group.kind);
      const label = document.createElement('b');
      label.textContent = meta ? this.language === 'zh' ? meta.zh : meta.en : group.kind;
      const count = document.createElement('span');
      count.textContent = String(group.items.length);
      title.append(dot, label, count);
      section.appendChild(title);
      for (const item of group.items) {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'aia-table-row';
        const detail = item.translation || item.pattern || item.topic || '';
        row.title = detail ? `${item.word} — ${detail}` : item.word;
        const word = document.createElement('strong');
        word.textContent = item.word;
        row.appendChild(word);
        row.addEventListener('click', () => void this.search(item.word, true));
        section.appendChild(row);
      }
      fragment.appendChild(section);
    }
    this.groupList.replaceChildren(fragment);
  }

  private activeGroups(): AssociationSphereGroup[] {
    const groups = this.result?.groups ?? [];
    return this.selectedKind === 'all'
      ? groups
      : groups.filter((group) => group.kind === this.selectedKind);
  }

  private syncSpheres(): void {
    const center = this.result?.word || this.input.value.trim();
    const groups = this.activeGroups();
    this.sphere.setGroups(center, groups);
    if (this.overlayOpen) this.overlaySphere.setGroups(center, groups);
  }

  private selectKind(kind: 'all' | AssociationKind): void {
    if (kind !== 'all' && !this.counts?.get(kind)) return;
    this.selectedKind = kind;
    this.renderLegend(this.counts);
    this.renderGroups();
    this.syncSpheres();
  }

  private refreshStatus(): void {
    const labels = this.labels;
    const statuses = [this.status, this.overlayStatus];
    if (this.statusState === 'ready') {
      for (const element of statuses) {
        element.classList.add('hidden');
        element.classList.remove('is-error');
        element.textContent = '';
      }
      return;
    }
    let message = '';
    if (this.statusState === 'loading') message = labels.loading;
    else if (this.statusState === 'empty') message = labels.empty;
    else if (this.statusState === 'error') message = `${labels.errorPrefix}${this.errorMessage}`;
    else message = labels.prompt;
    for (const element of statuses) {
      element.classList.remove('hidden');
      element.classList.toggle('is-error', this.statusState === 'error');
      element.textContent = message;
    }
  }

  private openOverlay(): void {
    this.overlayOpen = true;
    this.overlay.classList.remove('hidden');
    this.overlaySphere.resume();
    this.overlaySphere.setAutoRotate(this.autoRotate);
    this.overlaySphere.setGroups(
      this.result?.word || this.input.value.trim(),
      this.activeGroups(),
    );
    this.overlayClose.focus();
  }

  private closeOverlay(): void {
    if (!this.overlayOpen) return;
    this.overlayOpen = false;
    this.overlay.classList.add('hidden');
    this.overlaySphere.suspend();
    this.expandButton.focus();
  }
}
