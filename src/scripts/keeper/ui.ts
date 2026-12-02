/**
 * Keeper browser components (docs/plans/KEEPER-UPDATE-PLAN.md §7), adapted from the Kotoha admin's ui.js/analytics.js:
 * one element builder, toasts with icons, a shared dialog, KPIs, ranked bar lists, an SVG bar chart with a
 * hover / tap / arrow-key tooltip, and the 7 × 24 hour grid. Every piece of data goes in through textContent.
 */
import { num, numCompact, change } from '../../lib/keeper-format';

type Child = Node | string | null | undefined | false;
type Attrs = Record<string, string | number | boolean | null | undefined | ((e: Event) => void)>;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, children: Child[] = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (typeof v === 'function') node.addEventListener(k.replace(/^on/, ''), v);
    else if (k === 'text') node.textContent = String(v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) node.append(c);
  return node;
}

const SVG = 'http://www.w3.org/2000/svg';
function s(
  tag: string,
  attrs: Record<string, string | number | null | undefined> = {},
  children: Node[] = [],
) {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs))
    if (v !== null && v !== undefined) node.setAttribute(k, String(v));
  node.append(...children);
  return node;
}
const sText = (attrs: Record<string, string | number>, text: string) => {
  const n = s('text', attrs);
  n.textContent = text;
  return n;
};

/** A sprite icon (#k-<name>, from KeeperIcons.astro). */
export function icon(name: string, cls = '') {
  const svg = s('svg', { class: `k-ico ${cls}`.trim(), 'aria-hidden': 'true', focusable: 'false' });
  svg.append(s('use', { href: `#k-${name}` }));
  return svg;
}

// ---------------------------------------------------------------- toasts
const TOAST_ICON = { ok: 'check-circle', error: 'warning-circle', info: 'info' } as const;
export type ToastOpts = { kind?: keyof typeof TOAST_ICON; undo?: () => void; ms?: number };
/** toast('Saved') · toast('Removed #12', () => undo()) · toast('Failed', { kind: 'error' }) */
export function toast(message: string, opts: ToastOpts | (() => void) = {}) {
  const o: ToastOpts = typeof opts === 'function' ? { undo: opts } : opts;
  const kind = o.kind ?? 'ok';
  const host = document.querySelector<HTMLElement>('[data-toasts]');
  if (!host) return;
  const box = h('div', { class: `k-toast k-toast--${kind}`, role: kind === 'error' ? 'alert' : 'status' }, [
    icon(TOAST_ICON[kind]),
    h('span', { text: message }),
  ]);
  if (o.undo) {
    const undo = o.undo;
    box.append(
      h('button', {
        class: 'k-btn',
        type: 'button',
        text: 'Undo',
        onclick: () => {
          undo();
          box.remove();
        },
      }),
    );
  }
  host.append(box);
  setTimeout(() => box.remove(), o.ms ?? (o.undo ? 5000 : 3500));
}

// ---------------------------------------------------------------- dialog
type DialogAction = { label: string; value: string; kind?: 'navy' | 'danger' | 'ghost' };
/** Opens the shared <dialog>. Resolves with the clicked action's value ('' when dismissed). */
export function openDialog(o: {
  title: string;
  icon?: string;
  body: Node[];
  actions: DialogAction[];
}): Promise<string> {
  const dlg = document.querySelector<HTMLDialogElement>('[data-dialog]')!;
  const form = dlg.querySelector('form')!;
  form.replaceChildren(
    h('h2', {}, [o.icon ? icon(o.icon) : null, h('span', { text: o.title })]),
    h('div', { class: 'k-dialog__body' }, o.body),
    h(
      'div',
      { class: 'k-dialog__actions' },
      o.actions.map((a) =>
        h('button', {
          class: `k-btn${a.kind && a.kind !== 'ghost' ? ` k-btn--${a.kind}` : ''}`,
          value: a.value,
          text: a.label,
        }),
      ),
    ),
  );
  return new Promise((resolve) => {
    dlg.addEventListener('close', () => resolve(dlg.returnValue === 'cancel' ? '' : dlg.returnValue), {
      once: true,
    });
    dlg.returnValue = '';
    dlg.showModal();
    form.querySelector<HTMLElement>('input, textarea, select, .k-btn--navy, .k-btn--danger')?.focus();
  });
}

/** Confirmation with an optional free-text reason or a typed confirmation (e.g. the crew number). */
export async function confirmAction(o: {
  title: string;
  message: string;
  confirm: string;
  danger?: boolean;
  reason?: { label: string; value?: string };
  typed?: { label: string; expect: string };
}): Promise<{ ok: boolean; reason: string }> {
  const reason = o.reason
    ? h('input', { class: 'k-input', value: o.reason.value ?? '', maxlength: 300 })
    : null;
  const typed = o.typed ? h('input', { class: 'k-input', inputmode: 'numeric', autocomplete: 'off' }) : null;
  const body: Node[] = [h('p', { text: o.message })];
  if (reason) body.push(h('label', { class: 'k-field' }, [h('span', { text: o.reason!.label }), reason]));
  if (typed) body.push(h('label', { class: 'k-field' }, [h('span', { text: o.typed!.label }), typed]));
  const value = await openDialog({
    title: o.title,
    icon: o.danger ? 'warning' : 'question',
    body,
    actions: [
      { label: 'Cancel', value: 'cancel' },
      { label: o.confirm, value: 'ok', kind: o.danger ? 'danger' : 'navy' },
    ],
  });
  if (value !== 'ok') return { ok: false, reason: '' };
  if (typed && typed.value.trim() !== o.typed!.expect) {
    toast('That did not match, so nothing was changed.', { kind: 'error' });
    return { ok: false, reason: '' };
  }
  return { ok: true, reason: reason?.value.trim() ?? '' };
}

// ---------------------------------------------------------------- states
export function stateBox(
  text: string,
  o: { kind?: 'empty' | 'error' | 'calm'; small?: boolean; retry?: () => void } = {},
) {
  const kind = o.kind ?? 'empty';
  return h(
    'div',
    {
      class: `k-state${o.small ? ' k-state--small' : ''}${kind !== 'empty' ? ` k-state--${kind}` : ''}`,
      role: kind === 'error' ? 'alert' : null,
    },
    [
      icon(kind === 'error' ? 'warning-circle' : kind === 'calm' ? 'check-circle' : 'anchor'),
      h('p', { text }),
      o.retry
        ? h('button', { class: 'k-btn k-btn--sm', type: 'button', text: 'Retry', onclick: o.retry })
        : null,
    ],
  );
}
export const skeleton = (height: number) =>
  h('div', { class: 'k-skel', style: `height:${height}px`, 'aria-hidden': 'true' });

// ---------------------------------------------------------------- KPIs and bar lists
export function kpi(o: {
  icon: string;
  label: string;
  value: string;
  sub?: string;
  now?: number;
  before?: number | null;
  /** flip delta color when a decrease is good (e.g. bounce rate) */
  invert?: boolean;
  /** quiet pill shown in the label row */
  badge?: string;
  /** how the number is counted, shown on hover */
  hint?: string;
}) {
  const c = o.now !== undefined ? change(o.now, o.before) : null;
  const dir = c && o.invert ? (c.dir === 'up' ? 'down' : c.dir === 'down' ? 'up' : 'flat') : c?.dir;
  return h('div', { class: 'k-kpi', ...(o.hint ? { title: o.hint } : {}) }, [
    h('p', { class: 'k-kpi__label' }, [
      icon(o.icon),
      h('span', { text: o.label }),
      o.badge ? h('span', { class: 'k-pill k-kpi__badge', text: o.badge }) : null,
    ]),
    h('p', { class: 'k-kpi__value', text: o.value }),
    o.sub || c
      ? h('p', { class: 'k-kpi__sub' }, [
          c
            ? h('span', {
                class: `k-change k-change--${dir}`,
                text: c.text,
                title: 'Compared with the previous period',
              })
            : null,
          o.sub ? h('span', { text: o.sub }) : null,
        ])
      : null,
  ]);
}

export type BarRow = { label: string; value: number; display?: string; hint?: string };
/** Ranked horizontal bars: rank · label · value (% share), with a filled track and optional expand toggle. */
export function barList(
  rows: BarRow[],
  o: {
    tone?: 'pink' | 'navy' | 'teal' | 'lav';
    empty?: string;
    limit?: number;
    total?: number;
    expandable?: boolean;
  } = {},
) {
  const all = rows.filter((r) => r.value > 0);
  if (!all.length) return stateBox(o.empty ?? 'No data yet.', { small: true });
  const limit = o.limit ?? 10;
  const max = Math.max(1, ...all.map((r) => r.value));
  const cls = `k-bars${o.tone && o.tone !== 'pink' ? ` k-bars--${o.tone}` : ''}`;

  const renderOl = (expanded: boolean) => {
    const list = expanded ? all : all.slice(0, limit);
    return h(
      'ol',
      { class: cls },
      list.map((r, i) => {
        const pctShare = o.total && o.total > 0 ? Math.round((r.value / o.total) * 100) : null;
        return h('li', { class: 'k-bars__row' }, [
          h('span', {
            class: 'k-bars__fill',
            style: `width:${Math.max(2, (r.value / max) * 100)}%`,
            'aria-hidden': 'true',
          }),
          h('span', { class: 'k-bars__rank', text: String(i + 1), 'aria-hidden': 'true' }),
          h('span', { class: 'k-bars__label', title: r.hint ? `${r.label} (${r.hint})` : r.label }, [
            r.label,
            r.hint ? h('small', { text: r.hint }) : null,
          ]),
          h('span', { class: 'k-bars__value' }, [
            r.display ?? num(r.value),
            pctShare !== null
              ? h('span', { class: 'k-bars__pct', text: `${pctShare === 0 ? '<1' : pctShare}%` })
              : null,
          ]),
        ]);
      }),
    );
  };

  if (!o.expandable || all.length <= limit) return renderOl(false);

  let expanded = false;
  const wrap = h('div', { class: 'k-bars-wrap' });
  const btn = h('button', {
    type: 'button',
    class: 'k-bars__toggle',
    text: `Show all ${num(all.length)}`,
    onclick: () => {
      expanded = !expanded;
      btn.textContent = expanded ? `Show top ${limit}` : `Show all ${num(all.length)}`;
      wrap.replaceChild(renderOl(expanded), wrap.firstChild!);
    },
  });
  wrap.append(renderOl(false), btn);
  return wrap;
}

/** A card with an icon heading, an optional hint, and a body. */
export const statCard = (title: string, iconName: string, body: Node, hint?: string, cls?: string) =>
  h('section', { class: cls ? `k-card ${cls}` : 'k-card' }, [
    h('h2', {}, [icon(iconName), h('span', { text: title })]),
    hint ? h('p', { class: 'k-card__sub', text: hint, style: 'margin:-4px 0 10px' }) : null,
    body,
  ]);
export const groupTitle = (text: string) => h('h3', { class: 'k-group-title' }, [h('span', { text })]);

// ---------------------------------------------------------------- charts (shared frame + barChart + lineChart)
export type Point = { key: string; label: string; long: string; a: number; b: number };
type ChartOpts = { aLabel: string; bLabel: string; navy?: boolean; single?: boolean };
type ColSlot = { col: Element; cx: number; top: number };

function chartText(p: Point, o: ChartOpts) {
  return o.single
    ? `${num(p.a)} ${o.aLabel.toLowerCase()}`
    : `${num(p.a)} ${o.aLabel.toLowerCase()} · ${num(p.b)} ${o.bLabel.toLowerCase()}`;
}

function mountResponsiveChart(box: HTMLElement, points: Point[], render: () => void) {
  if (!points.length) {
    box.replaceChildren(stateBox('No data for this period yet.', { small: true }));
    return;
  }
  render();
  let lastW = box.clientWidth;
  const ro = new ResizeObserver(() => {
    if (!box.isConnected) return ro.disconnect();
    if (Math.abs(box.clientWidth - lastW) > 30) {
      lastW = box.clientWidth;
      render();
    }
  });
  ro.observe(box);
}

function wireChartTooltip(
  box: HTMLElement,
  chart: Element,
  points: Point[],
  cols: ColSlot[],
  W: number,
  H: number,
  o: ChartOpts,
) {
  const tip = h('div', { class: 'k-tip', hidden: true, 'aria-live': 'polite' });
  let active = -1;
  const show = (i: number) => {
    if (i < 0 || i >= points.length) return;
    cols[active]?.col.classList.remove('is-active');
    active = i;
    const { col, cx, top } = cols[i]!;
    col.classList.add('is-active');
    const p = points[i]!;
    tip.replaceChildren(h('strong', { text: p.long }), chartText(p, o));
    tip.hidden = false;
    const at = cx / W;
    tip.style.left = `${at * 100}%`;
    tip.style.top = `${(top / H) * 100}%`;
    tip.style.translate = `${at < 0.18 ? '-12%' : at > 0.82 ? '-88%' : '-50%'} calc(-100% - 8px)`;
  };
  const hide = () => {
    cols[active]?.col.classList.remove('is-active');
    active = -1;
    tip.hidden = true;
  };
  chart.addEventListener('pointerover', (e) => {
    const g = (e.target as Element).closest<SVGGElement>('.k-chart__col');
    if (g) show(Number(g.dataset.i));
  });
  box.onpointerleave = hide;
  box.onfocus = () => show(active < 0 ? points.length - 1 : active);
  box.onblur = hide;
  box.onkeydown = (e) => {
    if (e.key === 'ArrowLeft') show(Math.max(0, active - 1));
    else if (e.key === 'ArrowRight') show(Math.min(points.length - 1, active + 1));
    else return;
    e.preventDefault();
  };
  box.replaceChildren(chart, tip);
}

function chartGrid(W: number, padL: number, padR: number, max: number, y: (v: number) => number) {
  const nodes: Node[] = [];
  for (const f of [0.5, 1]) {
    nodes.push(s('line', { x1: padL, x2: W - padR, y1: y(max * f), y2: y(max * f), class: 'k-chart__grid' }));
    nodes.push(
      sText(
        { x: padL - 8, y: y(max * f) + 4, 'text-anchor': 'end', class: 'k-chart__tick' },
        numCompact(Math.round(max * f)),
      ),
    );
  }
  nodes.push(s('line', { x1: padL, x2: W - padR, y1: y(0), y2: y(0), class: 'k-chart__axis' }));
  nodes.push(sText({ x: padL - 8, y: y(0) + 4, 'text-anchor': 'end', class: 'k-chart__tick' }, '0'));
  return nodes;
}

/**
 * Grouped side-by-side bars (or single bars when `o.single`) for discrete daily counts like Notes & reports.
 */
export function barChart(box: HTMLElement, points: Point[], o: ChartOpts) {
  mountResponsiveChart(box, points, () => {
    const W = Math.max(300, Math.round(box.clientWidth || 720));
    const H = W < 480 ? 190 : 220;
    const padL = 40;
    const padB = 26;
    const padT = 12;
    const max = Math.max(1, ...points.map((p) => (o.single ? p.a : Math.max(p.a, p.b))));
    const peakVal = Math.max(0, ...points.map((p) => p.a));
    const step = (W - padL) / Math.max(1, points.length);
    const gap = o.single ? 0 : 2;
    const barW = Math.max(2, Math.min(18, (step * 0.72 - gap) / (o.single ? 1 : 2)));
    const groupW = o.single ? barW : barW * 2 + gap;
    const y = (v: number) => padT + (H - padT - padB) * (1 - v / max);
    const every = Math.max(1, Math.ceil(points.length / (W < 480 ? 5 : 10)));
    const nodes = chartGrid(W, padL, 0, max, y);

    const cols: ColSlot[] = points.map((p, i) => {
      const x0 = padL + i * step + (step - groupW) / 2;
      const title = s('title');
      title.textContent = `${p.long}: ${chartText(p, o)}`;
      const isPeak = peakVal > 0 && p.a === peakVal;
      const col = s('g', { class: 'k-chart__col', 'data-i': i }, [
        title,
        s('rect', {
          x: padL + i * step,
          y: padT,
          width: step,
          height: H - padT - padB,
          rx: 4,
          class: 'k-chart__bg',
        }),
        s('rect', {
          x: x0,
          y: y(p.a),
          width: barW,
          height: Math.max(0, y(0) - y(p.a)),
          rx: 2,
          class: `k-chart__bar${isPeak ? ' k-chart__bar--peak' : ''}`,
        }),
        ...(o.single
          ? []
          : [
              s('rect', {
                x: x0 + barW + gap,
                y: y(p.b),
                width: barW,
                height: Math.max(0, y(0) - y(p.b)),
                rx: 2,
                class: 'k-chart__bar k-chart__bar--b',
              }),
            ]),
        s('rect', { x: padL + i * step, y: 0, width: step, height: H, class: 'k-chart__hit' }),
      ]);
      nodes.push(col);
      const last = i === points.length - 1;
      if ((points.length - 1 - i) % every === 0)
        nodes.push(
          sText(
            {
              x: last ? W : padL + i * step + step / 2,
              y: H - 6,
              'text-anchor': last ? 'end' : 'middle',
              class: 'k-chart__tick',
            },
            p.label,
          ),
        );
      return { col, cx: padL + i * step + step / 2, top: o.single ? y(p.a) : Math.min(y(p.a), y(p.b)) };
    });

    const chart = s(
      'svg',
      {
        viewBox: `0 0 ${W} ${H}`,
        width: W,
        height: H,
        class: `k-chart${o.navy ? ' k-chart--navy' : ''}`,
        role: 'img',
        'aria-label': o.single ? `${o.aLabel} per period` : `${o.aLabel} and ${o.bLabel} per period`,
      },
      nodes,
    );
    wireChartTooltip(box, chart, points, cols, W, H, o);
  });
}

let chartSeq = 0;

/**
 * Clean SVG line/area chart for continuous time-series traffic (`Page views & visitors` or `Visits`).
 */
export function lineChart(box: HTMLElement, points: Point[], o: ChartOpts) {
  mountResponsiveChart(box, points, () => {
    const W = Math.max(300, Math.round(box.clientWidth || 720));
    const H = W < 480 ? 190 : 230;
    const padL = 40;
    const padR = 10;
    const padT = 14;
    const padB = 26;
    const innerW = W - padL - padR;
    const max = Math.max(1, ...points.map((p) => (o.single ? p.a : Math.max(p.a, p.b))));
    const y = (v: number) => padT + (H - padT - padB) * (1 - v / max);
    const xAt = (i: number) =>
      points.length === 1 ? padL + innerW / 2 : padL + (i / (points.length - 1)) * innerW;
    const every = Math.max(1, Math.ceil(points.length / (W < 480 ? 5 : 10)));
    const gradId = `k-area-${++chartSeq}`;
    const nodes: Node[] = [
      s('defs', {}, [
        s('linearGradient', { id: gradId, x1: '0', y1: '0', x2: '0', y2: '1' }, [
          s('stop', { offset: '0%', 'stop-color': '#7fd9f2', 'stop-opacity': '0.26' }),
          s('stop', { offset: '60%', 'stop-color': '#cdb8ea', 'stop-opacity': '0.08' }),
          s('stop', { offset: '100%', 'stop-color': '#fffbfe', 'stop-opacity': '0' }),
        ]),
      ]),
      ...chartGrid(W, padL, padR, max, y),
    ];

    const ptsA = points.map((p, i) => `${xAt(i).toFixed(1)},${y(p.a).toFixed(1)}`);
    const areaD = `M ${xAt(0).toFixed(1)},${y(0).toFixed(1)} L ${ptsA.join(' L ')} L ${xAt(points.length - 1).toFixed(1)},${y(0).toFixed(1)} Z`;
    nodes.push(s('path', { d: areaD, fill: `url(#${gradId})`, class: 'k-line__area' }));
    nodes.push(s('path', { d: `M ${ptsA.join(' L ')}`, class: 'k-line__a' }));

    if (!o.single) {
      const ptsB = points.map((p, i) => `${xAt(i).toFixed(1)},${y(p.b).toFixed(1)}`);
      nodes.push(s('path', { d: `M ${ptsB.join(' L ')}`, class: 'k-line__b' }));
    }

    const hitW = points.length === 1 ? innerW : innerW / (points.length - 1);
    const cols: ColSlot[] = points.map((p, i) => {
      const cx = xAt(i);
      const title = s('title');
      title.textContent = `${p.long}: ${chartText(p, o)}`;
      const col = s('g', { class: 'k-chart__col', 'data-i': i }, [
        title,
        s('line', { x1: cx, x2: cx, y1: padT, y2: y(0), class: 'k-line__cursor' }),
        s('circle', { cx, cy: y(p.a), r: 4, class: 'k-line__dot k-line__dot--a' }),
        ...(o.single ? [] : [s('circle', { cx, cy: y(p.b), r: 3.5, class: 'k-line__dot k-line__dot--b' })]),
        s('rect', { x: cx - hitW / 2, y: 0, width: hitW, height: H, class: 'k-chart__hit' }),
      ]);
      nodes.push(col);
      const last = i === points.length - 1;
      if ((points.length - 1 - i) % every === 0)
        nodes.push(
          sText(
            {
              x: last ? W - padR : i === 0 ? padL : cx,
              y: H - 6,
              'text-anchor': last ? 'end' : i === 0 ? 'start' : 'middle',
              class: 'k-chart__tick',
            },
            p.label,
          ),
        );
      return { col, cx, top: o.single ? y(p.a) : Math.min(y(p.a), y(p.b)) };
    });

    const chart = s(
      'svg',
      {
        viewBox: `0 0 ${W} ${H}`,
        width: W,
        height: H,
        class: 'k-chart k-chart--line',
        role: 'img',
        'aria-label': o.single ? `${o.aLabel} per period` : `${o.aLabel} and ${o.bLabel} per period`,
      },
      nodes,
    );
    wireChartTooltip(box, chart, points, cols, W, H, o);
  });
}

// ---------------------------------------------------------------- 7 × 24 grid
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first, matching the Keeper's week rule
const HOUR_LABELS: Record<number, string> = { 0: '12a', 6: '6a', 12: '12p', 18: '6p' };
/** Busiest hours and days: rows = weekdays (Mon–Sun), columns = hours (keeper time). */
export function heatGrid(grid: number[][]) {
  const max = Math.max(1, ...grid.flat());
  let peak = { d: 1, hr: 0, v: -1 };
  for (const d of DAY_ORDER) {
    (grid[d] ?? []).forEach((v, hr) => {
      if (v > peak.v) peak = { d, hr, v };
    });
  }
  const cells: Node[] = [
    h('span'),
    ...Array.from({ length: 24 }, (_, hr) => h('span', { text: HOUR_LABELS[hr] ?? '' })),
  ];
  for (const d of DAY_ORDER) {
    const row = grid[d] ?? Array<number>(24).fill(0);
    cells.push(h('span', { text: DAYS[d]! }));
    row.forEach((v, hr) =>
      cells.push(
        h('i', {
          style: `--v:${(v / max).toFixed(2)}`,
          title: `${DAYS[d]} ${String(hr).padStart(2, '0')}:00–${String(hr).padStart(2, '0')}:59 · ${num(v)} visits`,
        }),
      ),
    );
  }
  return h('div', {}, [
    h(
      'div',
      { class: 'k-heat', role: 'img', 'aria-label': 'Visits by weekday and hour (Monday to Sunday)' },
      cells,
    ),
    h('div', { class: 'k-heat-foot' }, [
      peak.v > 0
        ? h('p', {
            class: 'k-chart-note',
            text: `Busiest: ${DAYS[peak.d]} ${String(peak.hr).padStart(2, '0')}:00 (${num(peak.v)} visits)`,
          })
        : h('p', { class: 'k-chart-note', text: 'No visits in this period yet.' }),
      h('span', { class: 'k-heat-scale', 'aria-hidden': 'true' }, [
        'Less',
        ...[0, 0.25, 0.5, 0.75, 1].map((v) => h('i', { style: `--v:${v}` })),
        'More',
      ]),
    ]),
  ]);
}

/** Segmented control from radio inputs. */
export function segmented(
  name: string,
  options: [string, string][],
  value: string,
  onChange: (v: string) => void,
  label: string,
) {
  return h(
    'div',
    { class: 'k-seg', role: 'radiogroup', 'aria-label': label },
    options.map(([v, text]) =>
      h('label', {}, [
        h('input', { type: 'radio', name, value: v, checked: v === value, onchange: () => onChange(v) }),
        h('span', { text }),
      ]),
    ),
  );
}

/** fetch() JSON with a "waking up" hint after 2.5 s. */
export async function getJSON<T>(url: string): Promise<T> {
  const slow = setTimeout(() => toast('Waking up the database…', { kind: 'info', ms: 6000 }), 2500);
  try {
    const r = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!r.ok)
      throw new Error(r.status === 401 ? 'Signed out — reload to sign in again.' : `Server said ${r.status}`);
    return (await r.json()) as T;
  } finally {
    clearTimeout(slow);
  }
}
