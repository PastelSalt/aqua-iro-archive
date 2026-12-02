/**
 * Visitor statistics for the Keeper (docs/plans/KEEPER-UPDATE-PLAN.md §6.1–6.2), after the Kotoha admin's analytics.js:
 * fixed-period KPIs, the visits chart with Daily / Weekly / Monthly, then a "Details for" range bar directly
 * above everything it changes, and breakdowns grouped Audience / Traffic / Engagement. `full` is the Visitors
 * page (every list to 25 rows, OS and language, the 7 × 24 grid); the dashboard shows the top rows.
 */
import { num, duration, pct, KEEPER_TZ_LABEL } from '../../lib/keeper-format';
import {
  h,
  icon,
  kpi,
  barList,
  barChart,
  lineChart,
  heatGrid,
  statCard,
  groupTitle,
  segmented,
  stateBox,
  skeleton,
  getJSON,
  type BarRow,
  type Point,
} from './ui';

type Metric = { x: string; y: number };
type Totals = {
  visits: number;
  visitors: number;
  pageviews: number;
  bounces: number;
  avgVisit: number | null;
};
type Stats = Totals & { prev: Totals | null };
type Visitors = {
  error?: string;
  range: string;
  allEnv: boolean;
  stats: Stats;
  periods: Record<'today' | 'week' | 'month', Totals>;
  unit: 'day' | 'week' | 'month';
  series: { pageviews: Metric[]; visits: Metric[]; visitors: Metric[] };
  paths: Metric[];
  referrers: Metric[];
  countries: Metric[];
  devices: Metric[];
  browsers: Metric[];
  os: Metric[];
  languages: Metric[];
  weekly: number[][] | null;
  fetchedAt: number;
};
type TopCard = {
  title: string;
  icon: string;
  hint?: string;
  rows: BarRow[];
  tone?: 'pink' | 'navy' | 'teal';
};
export type StatsResponse = {
  configured: boolean;
  board: { series: { day: string; notes: number; reports: number }[] };
  visitors: Visitors | { error: string } | null;
  top: TopCard[] | null;
};

const DEVICE: Record<string, string> = {
  mobile: 'Phone',
  desktop: 'Computer',
  laptop: 'Laptop',
  tablet: 'Tablet',
};
const regionName = (() => {
  try {
    const d = new Intl.DisplayNames(['en'], { type: 'region' });
    return (c: string) => (/^[A-Z]{2}$/.test(c) ? (d.of(c) ?? c) : 'Unknown');
  } catch {
    return (c: string) => c;
  }
})();
const langName = (() => {
  try {
    const d = new Intl.DisplayNames(['en'], { type: 'language' });
    return (c: string) => (c ? (d.of(c) ?? c) : 'Unknown');
  } catch {
    return (c: string) => c;
  }
})();
const UNIT_LABEL = { day: 'Daily', week: 'Weekly', month: 'Monthly' } as const;
const RANGES: [string, string][] = [
  ['today', 'Today'],
  ['7d', '7 days'],
  ['30d', '30 days'],
  ['90d', '90 days'],
  ['1y', '1 year'],
];
const HOW = {
  visits: 'Visits: browser tabs that opened at least one page that day',
  visitors:
    'Visitors: different people per day (a daily-changing hash of IP + browser); several days are added up, so one person on 3 days counts 3 times',
  pageviews: 'Page views: every page opened, including moves between pages',
  avgVisit: 'Visible time on the site per visit, from visits that reported any',
  bounce: 'Visits that opened only one page',
};
const rows = (m: Metric[], label: (x: string) => string = (x) => x): BarRow[] =>
  m.map((r) => ({ label: label(r.x), value: r.y }));
const sumRows = (m: Metric[]) => m.reduce((a, r) => a + r.y, 0);

function periodLabel(unit: Visitors['unit'], x: string) {
  const d = new Date(x.length === 7 ? `${x}-01T00:00:00` : x.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return { label: x, long: x };
  if (unit === 'month')
    return {
      label: d.toLocaleString('en-US', { month: 'short' }),
      long: d.toLocaleString('en-US', { month: 'long', year: 'numeric' }),
    };
  const label = d.toLocaleString('en-US', { month: 'numeric', day: 'numeric' });
  const long = d.toLocaleString('en-US', {
    weekday: unit === 'day' ? 'short' : undefined,
    month: 'short',
    day: 'numeric',
  });
  return { label, long: unit === 'week' ? `Week of ${long}` : long };
}

/** Notes & reports per day for the board section (navy chart). */
export function boardChart(box: HTMLElement, series: StatsResponse['board']['series']) {
  const pts: Point[] = series.map((s) => {
    const d = new Date(`${s.day}T00:00:00`);
    return {
      key: s.day,
      label: d.toLocaleString('en-US', { month: 'numeric', day: 'numeric' }),
      long: d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
      a: s.notes,
      b: s.reports,
    };
  });
  barChart(box, pts, { aLabel: 'Notes', bLabel: 'Reports', navy: true });
}

export function renderVisitors(
  host: HTMLElement,
  o: { full: boolean; pageTitles: Record<string, string>; onBoard?: (r: StatsResponse) => void },
) {
  let range = o.full ? '30d' : '7d';
  let unit: Visitors['unit'] = 'day';
  let metric: 'views' | 'visits' = 'views';
  let allEnv = false;
  let lastRes: StatsResponse | null = null;

  const head = (note?: string) =>
    h('div', { class: 'k-section-head' }, [
      o.full
        ? h('span')
        : h('h2', { class: 'k-section-title' }, [icon('chart-bar'), h('span', { text: 'Traffic snapshot' })]),
      h('p', {
        class: 'k-section-note',
        text: note ?? `Counted by the site itself · times in ${KEEPER_TZ_LABEL} · weeks start on Monday`,
      }),
    ]);

  const draw = (r: StatsResponse) => {
    lastRes = r;
    o.onBoard?.(r);
    if (!r.configured) {
      host.replaceChildren(head(), stateBox('Visitor stats are off.', { kind: 'empty' }));
      return;
    }
    const v = r.visitors as Visitors | { error: string } | null;
    if (!v || 'error' in v) {
      host.replaceChildren(
        head(),
        stateBox(`The visitor numbers could not load (${(v as { error?: string })?.error ?? 'no data'}).`, {
          kind: 'error',
          retry: load,
        }),
      );
      return;
    }
    const s = v.stats;
    const P = v.periods;
    const updated = Math.round((Date.now() - v.fetchedAt) / 60000);

    // Chart series: either Page views & visitors (default) or Visits (single series)
    const chartBox = h('div', {
      class: 'k-chart-box',
      tabindex: '0',
      'aria-label': 'Visits chart: use the left and right arrow keys to read each period',
    });
    const allPts: Point[] =
      metric === 'visits'
        ? v.series.visits.map((p) => ({
            key: p.x,
            ...periodLabel(v.unit, p.x),
            a: p.y,
            b: 0,
          }))
        : v.series.pageviews.map((p, i) => ({
            key: p.x,
            ...periodLabel(v.unit, p.x),
            a: p.y,
            b: v.series.visitors[i]?.y ?? 0,
          }));
    // a long range on a young site starts with weeks of nothing: begin at the first period with traffic
    // (but always keep the last 14 periods, so a quiet stretch at the end still shows)
    const firstSeen = allPts.findIndex((p) => p.a > 0 || p.b > 0);
    const pts = firstSeen > 0 ? allPts.slice(Math.min(firstSeen, Math.max(0, allPts.length - 14))) : allPts;
    const winLabel =
      v.unit === 'day'
        ? `Last ${pts.length} days (daily)`
        : v.unit === 'week'
          ? `Last ${pts.length} weeks (from Monday)`
          : `Last ${pts.length} months`;
    const total = h('p', {
      class: 'k-card__sub',
      text:
        metric === 'visits'
          ? `${winLabel} · ${num(pts.reduce((a, p) => a + p.a, 0))} visits`
          : `${winLabel} · ${num(pts.reduce((a, p) => a + p.a, 0))} page views · ${num(pts.reduce((a, p) => a + p.b, 0))} visitors`,
    });

    const bounce = (x: Totals | null) => (x?.visits ? Math.round((x.bounces / x.visits) * 100) : null);
    const pagesPer = (x: Totals | null) => (x?.visits ? x.pageviews / x.visits : null);
    const known = sumRows(v.countries);
    const topCountry = v.countries[0];
    const oneCountry = v.countries.length === 1 && known > 20;
    const limit = 8;

    // Always show all 3 fixed snapshot cards so the 3-column grid stays balanced; annotate matches quietly
    const same = (x: Totals, y: Totals) =>
      x.visits === y.visits && x.visitors === y.visitors && x.pageviews === y.pageviews;
    const periodHint = `${HOW.visits}\n${HOW.visitors}\n${HOW.pageviews}`;
    const periodSub = (x: Totals) => `${num(x.visitors)} visitors · ${num(x.pageviews)} page views`;
    const weekIsToday = same(P.week, P.today);
    const monthIsWeek = same(P.month, P.week);
    const snapshotGrid = h('div', { class: 'k-metrics k-metrics--3 k-metrics--accent' }, [
      kpi({
        icon: 'sun',
        label: 'Today · visits',
        value: num(P.today.visits),
        sub: periodSub(P.today),
        hint: periodHint,
      }),
      kpi({
        icon: 'calendar-dots',
        label: 'This week · visits',
        badge: weekIsToday ? 'same as today' : undefined,
        value: num(P.week.visits),
        sub: periodSub(P.week),
        hint: periodHint,
      }),
      kpi({
        icon: 'calendar',
        label: 'This month · visits',
        badge: monthIsWeek ? (weekIsToday ? 'same as today' : 'same as this week') : undefined,
        value: num(P.month.visits),
        sub: periodSub(P.month),
        hint: periodHint,
      }),
    ]);

    const chartCard = h('section', { class: 'k-card' }, [
      h('div', { class: 'k-card__head' }, [
        h('div', {}, [
          h('h2', {}, [
            icon('chart-line-up'),
            h('span', { text: metric === 'visits' ? 'Visits' : 'Page views & visitors' }),
          ]),
          total,
        ]),
        h('div', { class: 'k-card__controls' }, [
          segmented(
            'k-metric',
            [
              ['views', 'Views & visitors'],
              ['visits', 'Visits'],
            ],
            metric,
            (m) => {
              metric = m as 'views' | 'visits';
              if (lastRes) draw(lastRes);
            },
            'Chart metric',
          ),
          segmented(
            'k-unit',
            (['day', 'week', 'month'] as const).map((u) => [u, UNIT_LABEL[u]]),
            unit,
            (u) => {
              unit = u as Visitors['unit'];
              void load();
            },
            'Chart period',
          ),
        ]),
      ]),
      chartBox,
      h(
        'p',
        { class: 'k-legend k-legend--line' },
        metric === 'visits'
          ? [h('span', {}, [h('i', { class: 'is-a' }), 'Visits'])]
          : [
              h('span', {}, [h('i', { class: 'is-a' }), 'Page views']),
              h('span', {}, [h('i', { class: 'is-b' }), 'Visitors']),
            ],
      ),
    ]);

    const noteLine = `Counted by the site itself · days in ${KEEPER_TZ_LABEL} · ${v.allEnv ? 'including preview & dev · ' : ''}updated ${updated ? `${updated} min ago` : 'just now'}`;

    if (!o.full) {
      host.replaceChildren(
        head(noteLine),
        snapshotGrid,
        chartCard,
        h('p', { class: 'k-dash-links' }, [
          h('a', {
            href: '/keeper/visitors',
            text: 'Open full Visitors report (ranges, countries & heatmap) →',
          }),
          h('a', { href: '/keeper/insights', text: 'Archive insights →' }),
        ]),
      );
      lineChart(
        chartBox,
        pts,
        metric === 'visits'
          ? { aLabel: 'Visits', bLabel: '', single: true }
          : { aLabel: 'Page views', bLabel: 'Visitors' },
      );
      return;
    }

    const pageRows: BarRow[] = v.paths.map((r) => {
      const key = r.x.replace(/\/$/, '') || '/';
      const title = o.pageTitles[key];
      return title ? { label: title, hint: r.x, value: r.y } : { label: r.x, value: r.y };
    });

    host.replaceChildren(
      head(noteLine),
      groupTitle('Fixed snapshot'),
      snapshotGrid,
      groupTitle('Period report'),
      h('div', { class: 'k-range' }, [
        h('h2', {}, [icon('sliders-horizontal'), h('span', { text: 'Period' })]),
        segmented(
          'k-range',
          RANGES,
          range,
          (x) => {
            range = x;
            void load();
          },
          'Period',
        ),
        h('p', {
          text: `${num(s.visits)} visits · ${num(s.visitors)} visitors · ${num(s.pageviews)} page views`,
        }),
        h(
          'label',
          {
            class: 'k-check',
            title: 'Adds visits to preview deployments and local development (last 90 days only)',
          },
          [
            h('input', {
              type: 'checkbox',
              checked: allEnv,
              onchange: (e: Event) => {
                allEnv = (e.target as HTMLInputElement).checked;
                void load();
              },
            }),
            h('span', { text: 'Include preview & dev' }),
          ],
        ),
      ]),
      h('div', { class: 'k-metrics k-metrics--3' }, [
        kpi({
          icon: 'cursor-click',
          label: 'Visits',
          value: num(s.visits),
          now: s.visits,
          before: s.prev?.visits ?? null,
          sub: 'browser tabs',
          hint: HOW.visits,
        }),
        kpi({
          icon: 'users',
          label: 'Visitors',
          value: num(s.visitors),
          now: s.visitors,
          before: s.prev?.visitors ?? null,
          sub: 'daily sum',
          hint: HOW.visitors,
        }),
        kpi({
          icon: 'note',
          label: 'Page views',
          value: num(s.pageviews),
          now: s.pageviews,
          before: s.prev?.pageviews ?? null,
          sub: 'pages opened',
          hint: HOW.pageviews,
        }),
        kpi({
          icon: 'timer',
          label: 'Average visit',
          value: s.avgVisit === null ? '—' : duration(s.avgVisit),
          now: s.avgVisit ?? undefined,
          before: s.prev?.avgVisit ?? null,
          sub: 'visible time per visit',
          hint: HOW.avgVisit,
        }),
        kpi({
          icon: 'arrow-counter-clockwise',
          label: 'Bounce rate',
          value: bounce(s) === null ? '—' : `${bounce(s)}%`,
          now: bounce(s) ?? undefined,
          before: bounce(s.prev),
          invert: true,
          sub: 'left after one page',
          hint: HOW.bounce,
        }),
        kpi({
          icon: 'chart-bar',
          label: 'Pages per visit',
          value: pagesPer(s)?.toFixed(1) ?? '—',
          now: pagesPer(s) ?? undefined,
          before: pagesPer(s.prev),
          sub: 'average',
        }),
      ]),
      h('details', { class: 'k-glossary' }, [
        h('summary', { text: 'How these numbers are counted' }),
        h('dl', {}, [
          h('dt', { text: 'Visits' }),
          h('dd', { text: HOW.visits.replace(/^Visits:\s*/, '') }),
          h('dt', { text: 'Visitors' }),
          h('dd', { text: HOW.visitors.replace(/^Visitors:\s*/, '') }),
          h('dt', { text: 'Page views' }),
          h('dd', { text: HOW.pageviews.replace(/^Page views:\s*/, '') }),
          h('dt', { text: 'Average visit' }),
          h('dd', { text: HOW.avgVisit }),
          h('dt', { text: 'Bounce rate' }),
          h('dd', { text: HOW.bounce }),
        ]),
      ]),
      chartCard,
      groupTitle('Audience'),
      h('div', { class: 'k-grid' }, [
        statCard(
          'Devices',
          'device-mobile',
          barList(
            rows(v.devices, (x) => DEVICE[x] ?? x),
            { limit, total: sumRows(v.devices), expandable: true, tone: 'lav' },
          ),
        ),
        statCard(
          'Browsers',
          'globe',
          barList(rows(v.browsers), { limit, total: sumRows(v.browsers), expandable: true, tone: 'lav' }),
        ),
        statCard(
          'Countries',
          'map-pin',
          h('div', {}, [
            topCountry && known
              ? h('p', {
                  class: 'k-card__sub',
                  style: 'margin:-4px 0 10px',
                  text: `Top: ${regionName(topCountry.x)} (${pct(topCountry.y, known)} of known visits).`,
                })
              : null,
            oneCountry
              ? h('p', {
                  class: 'k-err',
                  style: 'margin-bottom:10px',
                  text: 'Every visit shows one country: check that Vercel passes x-vercel-ip-country to /api/hi.',
                })
              : null,
            barList(rows(v.countries, regionName), { limit, total: known, expandable: true, tone: 'lav' }),
          ]),
        ),
        statCard(
          'Languages',
          'translate',
          barList(rows(v.languages, langName), {
            limit,
            total: sumRows(v.languages),
            expandable: true,
            tone: 'lav',
          }),
        ),
        statCard(
          'Operating systems',
          'monitor',
          barList(rows(v.os), { limit, total: sumRows(v.os), expandable: true, tone: 'lav' }),
        ),
      ]),
      groupTitle('Traffic'),
      h('div', { class: 'k-grid' }, [
        statCard(
          'Where visits come from',
          'link',
          barList(
            rows(v.referrers, (x) => x || 'Direct or unknown'),
            { limit, total: sumRows(v.referrers), expandable: true, tone: 'navy' },
          ),
        ),
        statCard(
          'Top pages',
          'note',
          barList(pageRows, { limit, total: s.pageviews, expandable: true, tone: 'navy' }),
        ),
        v.weekly
          ? statCard(
              'Busiest hours and days',
              'clock',
              heatGrid(v.weekly),
              `${KEEPER_TZ_LABEL}, ${RANGES.find((x) => x[0] === range)?.[1] ?? range}`,
              'k-card--wide',
            )
          : null,
      ]),
    );
    lineChart(
      chartBox,
      pts,
      metric === 'visits'
        ? { aLabel: 'Visits', bLabel: '', single: true }
        : { aLabel: 'Page views', bLabel: 'Visitors' },
    );
  };

  async function load() {
    host.setAttribute('aria-busy', 'true');
    try {
      draw(
        await getJSON<StatsResponse>(
          `/api/admin/stats?range=${range}&unit=${unit}${o.full ? '&full=1' : ''}${allEnv ? '&env=all' : ''}`,
        ),
      );
    } catch (e) {
      host.replaceChildren(head(), stateBox((e as Error).message, { kind: 'error', retry: load }));
    } finally {
      host.removeAttribute('aria-busy');
    }
  }
  // first load: placeholders at the final size so nothing jumps
  host.replaceChildren(
    head(),
    h('div', { class: 'k-metrics k-metrics--3' }, [skeleton(88), skeleton(88), skeleton(88)]),
    skeleton(280),
  );
  void load();
}
