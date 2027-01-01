export type AssociationKind =
  | 'synonym'
  | 'antonym'
  | 'sameRoot'
  | 'similarSpelling'
  | 'nearHomophone'
  | 'category'
  | 'collocation'
  | 'phrase';

export interface AssociationSphereItem {
  word: string;
  strength?: number;
  pos?: string;
  pattern?: string;
  topic?: string;
  translation?: string;
}

export interface AssociationSphereGroup {
  kind: AssociationKind;
  items: AssociationSphereItem[];
}

const KIND_COLORS: Record<AssociationKind, string> = {
  synonym: '#1e88e5',
  antonym: '#f2b705',
  sameRoot: '#43a047',
  similarSpelling: '#8e24aa',
  nearHomophone: '#ff7b7b',
  category: '#8a98a3',
  collocation: '#00897b',
  phrase: '#8d6e63',
};

const CORE_WORD_COLOR = '#e53935';
const CORE_DOT_RADIUS = 9;

export const ASSOCIATION_KINDS: Array<{ kind: AssociationKind; zh: string; en: string }> = [
  { kind: 'sameRoot', zh: '同根词', en: 'Word family' },
  { kind: 'antonym', zh: '反义词', en: 'Antonyms' },
  { kind: 'synonym', zh: '近义词', en: 'Synonyms' },
  { kind: 'similarSpelling', zh: '形近词', en: 'Similar spelling' },
  { kind: 'nearHomophone', zh: '近音词', en: 'Similar sound' },
  { kind: 'category', zh: '同类词', en: 'Related topic' },
  { kind: 'collocation', zh: '搭配', en: 'Collocations' },
  { kind: 'phrase', zh: '词组短语', en: 'Phrases' },
];

export function associationKindColor(kind: AssociationKind) {
  return KIND_COLORS[kind];
}

interface SphereNode {
  word: string;
  kind: AssociationKind;
  x: number;
  y: number;
  z: number;
  strength: number;
}

interface ProjectedNode extends SphereNode {
  screenX: number;
  screenY: number;
  radius: number;
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.max(minimum, Math.min(maximum, value));
}

function allocateSlots(sizes: number[], maxNodes: number) {
  const allocation = sizes.map(() => 0);
  let remaining = Math.min(maxNodes, sizes.reduce((sum, size) => sum + size, 0));
  for (let index = 0; index < sizes.length && remaining > 0; index++) {
    if (sizes[index] === 0) continue;
    allocation[index] = 1;
    remaining--;
  }
  while (remaining > 0) {
    let best = -1;
    let bestShare = 0;
    for (let index = 0; index < sizes.length; index++) {
      if (allocation[index] >= sizes[index]) continue;
      const share = sizes[index] / (allocation[index] + 1);
      if (share > bestShare) {
        bestShare = share;
        best = index;
      }
    }
    if (best < 0) break;
    allocation[best]++;
    remaining--;
  }
  return allocation;
}

function rgba(hex: string, alpha: number) {
  const normalized = hex.replace('#', '');
  const value = normalized.length === 3
    ? normalized.split('').map((character) => character + character).join('')
    : normalized;
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${clamp(alpha, 0, 1)})`;
}

function truncateLabel(value: string, maximum = 15) {
  const characters = Array.from(value);
  return characters.length > maximum ? `${characters.slice(0, maximum - 1).join('')}…` : value;
}

/**
 * 3D Infinite Word Associations — Canvas 3D 联想球。
 * 节点按联想类型分层铺在球面上，组越大越靠近赤道。
 */
export class AssociationSphereView {
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly onTapWord: (word: string) => void;
  private readonly stars: Array<{ x: number; y: number; radius: number }>;
  private readonly resizeObserver: ResizeObserver;
  private readonly intersectionObserver: IntersectionObserver | null;
  private centerWord = '';
  private groups: AssociationSphereGroup[] = [];
  private nodes: SphereNode[] = [];
  private projected: ProjectedNode[] = [];
  private yaw = 0.6;
  private pitch = 0.26;
  private zoom = 1;
  private dragging = false;
  private pointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private pointerDownAt = 0;
  private moved = false;
  private lastInteraction = performance.now();
  private hoveredWord: string | null = null;
  private width = 1;
  private height = 1;
  private visible = false;
  private autoRotate = true;
  private animationFrame = 0;
  private lastFrame = 0;

  constructor(canvas: HTMLCanvasElement, onTapWord: (word: string) => void) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d')!;
    this.onTapWord = onTapWord;
    const random = this.seededRandom(7);
    this.stars = Array.from({ length: 70 }, () => ({
      x: random(),
      y: random(),
      radius: 0.55 + random() * 0.8,
    }));
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.intersectionObserver = typeof IntersectionObserver === 'undefined'
      ? null
      : new IntersectionObserver((entries) => {
          this.visible = entries.some((entry) => entry.isIntersecting);
          if (this.visible) this.schedule();
          else this.stop();
        });
    // 构造时只建立轻量对象；真正的观察器、Canvas 像素缓冲与动画只在完整日历打开后由 resume() 启用。
    canvas.width = 1;
    canvas.height = 1;
    this.bindEvents();
  }

  resume() {
    this.resizeObserver.observe(this.canvas);
    this.intersectionObserver?.observe(this.canvas);
    this.visible = true;
    this.lastFrame = 0;
    this.resize();
    this.schedule();
  }

  suspend() {
    this.stop();
    this.resizeObserver.disconnect();
    this.intersectionObserver?.disconnect();
    this.visible = false;
    this.dragging = false;
    this.pointerId = null;
    this.hoveredWord = null;
    this.centerWord = '';
    this.groups = [];
    this.nodes = [];
    this.projected = [];
    this.canvas.width = 1;
    this.canvas.height = 1;
    this.width = 1;
    this.height = 1;
    this.lastFrame = 0;
  }

  setGroups(centerWord: string, groups: AssociationSphereGroup[]) {
    this.centerWord = centerWord;
    this.groups = groups;
    this.hoveredWord = null;
    this.nodes = this.buildNodes();
    this.lastInteraction = performance.now();
    this.draw();
    this.schedule();
  }

  getCenterWord() {
    return this.centerWord;
  }

  setAutoRotate(enabled: boolean) {
    this.autoRotate = enabled;
    this.lastInteraction = performance.now();
  }

  private seededRandom(seed: number) {
    let state = seed >>> 0;
    return () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 0x100000000;
    };
  }

  private buildNodes() {
    const queues = this.groups.map((group) => group.items.filter((item) => !item.word.includes(' ')));
    const slots = allocateSlots(queues.map((queue) => queue.length), 44);
    const groupedRows = this.groups.map((group, index) => ({
      kind: group.kind,
      items: queues[index].slice(0, slots[index]),
      // 用用户实际看到的分类词数排序；节点有总数上限，不能拿截断后的数量排名。
      size: group.items.length,
      order: index,
    })).filter((ring) => ring.items.length > 0)
      .sort((left, right) => right.size - left.size || left.order - right.order);
    // 同类词始终占用同一条纬线：每组只有一个固定纬度，不再把大组拆到多排。
    const rows: Array<{ kind: AssociationKind; items: AssociationSphereItem[]; phase: number }> =
      groupedRows.map((group, rowIndex) => ({
        kind: group.kind,
        items: group.items,
        phase: rowIndex * 0.37,
      }));

    // 第 1 名固定放在赤道（最大纬圈）；其余分类按名次上下对称，依次放到更小的圈。
    const positions = rows.map((_, index) => {
      if (index === 0) return 0;
      const magnitude = Math.ceil(index / 2);
      return index % 2 === 1 ? -magnitude : magnitude;
    });
    // 按当前实际显示的类别数量，以纬度角度等分赤道到两极的距离。
    // 例如三类时为 0°、-45°、+45°；五类时为 0°、±30°、±60°。
    // 半球内 m 个纬圈将 0°～90° 分成 m+1 段，避免最后一个类别
    // 正好落在 90° 极点而让整圈词挤成一点。
    const hemisphereRingCount = Math.max(1, Math.ceil((rows.length - 1) / 2));
    const latitudeStep = (Math.PI / 2) / (hemisphereRingCount + 1);
    const nodes: SphereNode[] = [];
    rows.forEach((row, rowIndex) => {
      const latitude = (positions[rowIndex] ?? 0) * latitudeStep;
      const cosLatitude = Math.cos(latitude);
      row.items.forEach((item, itemIndex) => {
        const azimuth = (2 * Math.PI * itemIndex) / row.items.length
          + row.phase
          + latitude * 0.6;
        nodes.push({
          word: item.word,
          kind: row.kind,
          x: cosLatitude * Math.cos(azimuth),
          y: Math.sin(latitude),
          z: cosLatitude * Math.sin(azimuth),
          strength: item.strength ?? 0,
        });
      });
    });
    return nodes;
  }

  private resize() {
    if (!this.visible) return;
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const targetWidth = Math.round(this.width * ratio);
    const targetHeight = Math.round(this.height * ratio);
    if (this.canvas.width !== targetWidth || this.canvas.height !== targetHeight) {
      this.canvas.width = targetWidth;
      this.canvas.height = targetHeight;
    }
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.draw();
  }

  private rotatePoint(x: number, y: number, z: number) {
    const cosY = Math.cos(this.yaw);
    const sinY = Math.sin(this.yaw);
    const x1 = x * cosY + z * sinY;
    const z1 = -x * sinY + z * cosY;
    const cosP = Math.cos(this.pitch);
    const sinP = Math.sin(this.pitch);
    return {
      x: x1,
      y: y * cosP - z1 * sinP,
      z: y * sinP + z1 * cosP,
    };
  }

  private projectAll() {
    const centerX = this.width / 2;
    const centerY = this.height / 2;
    const sphereRadius = Math.max(34, Math.min(this.width, this.height) / 2 - 30);
    this.projected = this.nodes.map((node) => {
      const point = this.rotatePoint(node.x, node.y, node.z);
      const perspective = 1 + 0.24 * point.z;
      const depth01 = (point.z + 1) / 2;
      return {
        ...node,
        z: point.z,
        screenX: centerX + point.x * sphereRadius * this.zoom * perspective,
        screenY: centerY - point.y * sphereRadius * this.zoom * perspective,
        radius: 3.6 + 2.8 * depth01,
      };
    });
    return { centerX, centerY, sphereRadius };
  }

  private drawWireframe(
    context: CanvasRenderingContext2D,
    centerX: number,
    centerY: number,
    radius: number,
  ) {
    const circles: Array<(angle: number) => [number, number, number]> = [
      (angle) => [Math.cos(angle), 0, Math.sin(angle)],
      (angle) => [Math.cos(angle), Math.sin(angle), 0],
      (angle) => [0, Math.sin(angle), Math.cos(angle)],
    ];
    const steps = 96;
    const drawDepthPath = (
      front: boolean,
      points: Array<[number, number]>,
      equator: boolean,
    ) => {
      if (points.length < 2) return;
      context.save();
      context.beginPath();
      context.moveTo(points[0][0], points[0][1]);
      for (let index = 1; index < points.length; index++) {
        context.lineTo(points[index][0], points[index][1]);
      }
      const baseAlpha = equator ? 0.2 : 0.14;
      context.strokeStyle = front
        ? `rgba(37, 85, 112, ${baseAlpha})`
        : `rgba(37, 85, 112, ${equator ? 0.15 : 0.11})`;
      context.lineWidth = equator ? (front ? 1.9 : 1.65) : (front ? 1.05 : 0.95);
      context.lineCap = front ? 'butt' : 'round';
      context.setLineDash(front ? [] : [3.2, 3.8]);
      context.stroke();
      context.restore();
    };
    circles.forEach((circle, circleIndex) => {
      const equator = circleIndex === 0;
      let currentFront: boolean | null = null;
      let currentPoints: Array<[number, number]> = [];
      for (let step = 0; step <= steps; step++) {
        const [x, y, z] = circle((2 * Math.PI * step) / steps);
        const point = this.rotatePoint(x, y, z);
        const screenX = centerX + point.x * radius;
        const screenY = centerY - point.y * radius;
        const front = point.z >= 0;
        if (currentFront === null) {
          currentFront = front;
          currentPoints.push([screenX, screenY]);
        } else if (front === currentFront) {
          currentPoints.push([screenX, screenY]);
        } else {
          currentPoints.push([screenX, screenY]);
          drawDepthPath(currentFront, currentPoints, equator);
          currentFront = front;
          currentPoints = [[screenX, screenY]];
        }
      }
      if (currentFront !== null) drawDepthPath(currentFront, currentPoints, equator);
    });
  }

  private draw() {
    const context = this.context;
    context.clearRect(0, 0, this.width, this.height);
    for (const star of this.stars) {
      context.beginPath();
      context.arc(star.x * this.width, star.y * this.height, star.radius, 0, Math.PI * 2);
      context.fillStyle = 'rgba(31, 89, 118, 0.14)';
      context.fill();
    }
    const { centerX, centerY, sphereRadius } = this.projectAll();
    const glow = context.createRadialGradient(centerX, centerY, 0, centerX, centerY, sphereRadius);
    glow.addColorStop(0, 'rgba(79, 110, 247, 0.13)');
    glow.addColorStop(1, 'rgba(79, 110, 247, 0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(centerX, centerY, sphereRadius, 0, Math.PI * 2);
    context.fill();
    this.drawWireframe(context, centerX, centerY, sphereRadius);

    const ordered = [...this.projected].sort((left, right) => left.z - right.z);
    // 放射虚线位于球体内部，统一先画；中心立方体会盖住它们位于正面的部分。
    for (const node of ordered) {
      const depth01 = (node.z + 1) / 2;
      const color = KIND_COLORS[node.kind];
      const hasStrength = node.strength > 0;
      const strengthAlpha = hasStrength ? 0.88 + 0.06 * (node.strength - 1) : 1;
      const lineAlpha = 0.04 + 0.32 * Math.pow(depth01, 1.6);
      context.save();
      context.beginPath();
      context.moveTo(centerX, centerY);
      context.lineTo(node.screenX, node.screenY);
      context.setLineDash([3.5, 4.2]);
      context.lineCap = 'round';
      context.strokeStyle = rgba(color, lineAlpha * strengthAlpha);
      context.lineWidth = 0.68 + 1.25 * (depth01 * depth01);
      context.stroke();
      context.restore();
    }

    // 背面节点先画，球心红点居中，正面节点最后画，保持清晰的前后层次。
    const rearNodes = ordered.filter((node) => node.z < 0);
    const frontNodes = ordered.filter((node) => node.z >= 0);
    for (const node of rearNodes) this.drawNode(context, node);
    this.drawCenterDot(context, centerX, centerY);
    for (const node of frontNodes) this.drawNode(context, node);
    this.drawCenterWordLabel(context);
  }

  private drawNode(context: CanvasRenderingContext2D, node: ProjectedNode) {
    const depth01 = (node.z + 1) / 2;
    const isFront = node.z >= 0;
    const color = KIND_COLORS[node.kind];
    const hasStrength = node.strength > 0;
    const strengthFactor = hasStrength ? 0.88 + 0.06 * (node.strength - 1) : 1;
    const baseRadius = hasStrength
      ? node.radius * (0.86 + 0.07 * (node.strength - 1))
      : node.radius;

    // 用连续的非线性深度曲线区分前后：正面接近实心，背面迅速变淡变小；
    // 节点越过赤道时平滑过渡，旋转中不会突然跳色。
    const depthVisibility = 0.1 + 0.9 * Math.pow(depth01, 1.45);
    const radius = baseRadius * (0.8 + 0.2 * depthVisibility);
    const nodeAlpha = depthVisibility * strengthFactor;

    context.save();
    context.shadowColor = rgba(
      color,
      (0.04 + 0.46 * depthVisibility) * strengthFactor,
    );
    context.shadowBlur = radius * (5.2 - 2.8 * depthVisibility);
    context.beginPath();
    context.arc(node.screenX, node.screenY, radius, 0, Math.PI * 2);
    context.fillStyle = rgba(color, nodeAlpha);
    context.fill();
    context.restore();

    const hovered = node.word === this.hoveredWord;
    if (hovered) {
      context.beginPath();
      context.arc(node.screenX, node.screenY, radius + 5, 0, Math.PI * 2);
      context.strokeStyle = color;
      context.lineWidth = 2;
      context.stroke();
    }

    const fontSize = 8.6
      + 4.8 * depth01
      + (hovered ? 1.5 : 0);
    const fontWeight = isFront ? (hovered ? 700 : 600) : 400;
    const labelAlpha = 0.1 + 0.9 * Math.pow(depth01, 1.55);
    context.save();
    context.shadowColor = rgba(color, (1 - depthVisibility) * 0.2);
    context.shadowBlur = (1 - depthVisibility) * 3.2;
    context.font = `${fontWeight} ${fontSize}px "Segoe UI", "Microsoft YaHei", sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = rgba(color, labelAlpha * strengthFactor);
    context.fillText(truncateLabel(node.word), node.screenX, node.screenY + radius + 10, 96);
    context.restore();
  }

  private drawCenterDot(
    context: CanvasRenderingContext2D,
    centerX: number,
    centerY: number,
  ) {
    context.save();
    context.shadowColor = rgba(CORE_WORD_COLOR, 0.45);
    context.shadowBlur = 18;
    context.beginPath();
    context.arc(centerX, centerY, CORE_DOT_RADIUS, 0, Math.PI * 2);
    context.fillStyle = CORE_WORD_COLOR;
    context.fill();
    context.restore();
  }

  private drawCenterWordLabel(context: CanvasRenderingContext2D) {
    const label = truncateLabel(this.centerWord || 'associations', 24);
    const dotX = 16 + CORE_DOT_RADIUS;
    const centerY = 14 + CORE_DOT_RADIUS;
    const textX = dotX + CORE_DOT_RADIUS + 9;
    context.save();
    context.shadowColor = rgba(CORE_WORD_COLOR, 0.45);
    context.shadowBlur = 18;
    context.beginPath();
    context.arc(dotX, centerY, CORE_DOT_RADIUS, 0, Math.PI * 2);
    context.fillStyle = CORE_WORD_COLOR;
    context.fill();
    context.shadowColor = 'transparent';
    context.shadowBlur = 0;
    context.font = '700 18px "Segoe UI", "Microsoft YaHei", sans-serif';
    context.textAlign = 'left';
    context.textBaseline = 'middle';
    context.lineJoin = 'round';
    context.lineWidth = 4;
    context.strokeStyle = 'rgba(248, 252, 255, 0.92)';
    context.strokeText(label, textX, centerY);
    context.fillStyle = CORE_WORD_COLOR;
    context.fillText(label, textX, centerY);
    context.restore();
  }

  private hitTest(x: number, y: number) {
    let best: ProjectedNode | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const node of this.projected) {
      if (node.z <= 0) continue;
      const distance = Math.hypot(node.screenX - x, node.screenY - y);
      if (distance <= 27 && distance < bestDistance) {
        best = node;
        bestDistance = distance;
      }
    }
    return best;
  }

  private localPoint(event: PointerEvent | WheelEvent) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  private readonly onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    this.dragging = true;
    this.pointerId = event.pointerId;
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;
    this.pointerDownX = event.clientX;
    this.pointerDownY = event.clientY;
    this.pointerDownAt = performance.now();
    this.moved = false;
    this.lastInteraction = performance.now();
    this.canvas.setPointerCapture(event.pointerId);
    this.canvas.style.cursor = 'grabbing';
  };

  private readonly onPointerMove = (event: PointerEvent) => {
    const point = this.localPoint(event);
    if (this.dragging && event.pointerId === this.pointerId) {
      const dx = event.clientX - this.lastPointerX;
      const dy = event.clientY - this.lastPointerY;
      this.lastPointerX = event.clientX;
      this.lastPointerY = event.clientY;
      if (Math.hypot(event.clientX - this.pointerDownX, event.clientY - this.pointerDownY) > 4) {
        this.moved = true;
      }
      this.yaw += dx * 0.008;
      this.pitch = clamp(this.pitch + dy * 0.008, -1.25, 1.25);
      this.lastInteraction = performance.now();
      this.draw();
      return;
    }
    const hovered = this.hitTest(point.x, point.y)?.word ?? null;
    if (hovered !== this.hoveredWord) {
      this.hoveredWord = hovered;
      this.canvas.style.cursor = hovered ? 'pointer' : 'grab';
      this.draw();
    }
  };

  private readonly onPointerUp = (event: PointerEvent) => {
    if (!this.dragging || event.pointerId !== this.pointerId) return;
    this.dragging = false;
    this.pointerId = null;
    this.lastInteraction = performance.now();
    this.canvas.style.cursor = 'grab';
    try {
      this.canvas.releasePointerCapture(event.pointerId);
    } catch {
      // 指针捕获可能已被浏览器释放。
    }
    if (!this.moved && performance.now() - this.pointerDownAt < 650) {
      const point = this.localPoint(event);
      const hit = this.hitTest(point.x, point.y);
      if (hit) this.onTapWord(hit.word);
    }
  };

  private readonly onPointerLeave = () => {
    if (this.dragging) return;
    this.hoveredWord = null;
    this.canvas.style.cursor = 'grab';
    this.draw();
  };

  private readonly onWheel = (event: WheelEvent) => {
    event.preventDefault();
    this.zoom = clamp(this.zoom * Math.exp(-event.deltaY * 0.001), 0.7, 1.55);
    this.lastInteraction = performance.now();
    this.draw();
  };

  private bindEvents() {
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerUp);
    this.canvas.addEventListener('pointerleave', this.onPointerLeave);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
  }

  private readonly frame = (timestamp: number) => {
    this.animationFrame = 0;
    if (!this.visible || document.hidden) return;
    const delta = this.lastFrame === 0 ? 0.016 : Math.min(0.05, (timestamp - this.lastFrame) / 1000);
    this.lastFrame = timestamp;
    if (
      this.autoRotate
      && !this.dragging
      && this.nodes.length > 0
      && timestamp - this.lastInteraction > 1200
    ) {
      this.yaw += delta * 0.28;
    }
    this.draw();
    this.animationFrame = requestAnimationFrame(this.frame);
  };

  private schedule() {
    if (this.animationFrame || !this.visible) return;
    this.lastFrame = 0;
    this.animationFrame = requestAnimationFrame(this.frame);
  }

  private stop() {
    if (this.animationFrame) cancelAnimationFrame(this.animationFrame);
    this.animationFrame = 0;
  }
}
