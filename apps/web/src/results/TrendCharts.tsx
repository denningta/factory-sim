import { useEffect, useMemo, useRef } from 'react';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import type { RunSession } from '../simulation/runSession';
import { Legend } from '../ui/Legend';
import { themes } from '../ui/tokens';
import { useThemeStore } from '../ui/themeStore';
import { buildCharts, readout, type ChartInput, type ChartModel } from './chartModel';
import styles from './TrendCharts.module.css';

export interface TrendChartsProps {
  session: RunSession;
  /** Seconds. */
  warmUp: number;
  /** Seconds. */
  runLength: number;
  products: { id: string; name: string; color: string }[];
  stations: { id: string; name: string }[];
  bottleneckId: string | null;
}

/** Charts redraw from the session on a timer, never from React state: at most this often while playing. */
const REFRESH_MS = 250;
const PLOT_HEIGHT = 170;
/** The rolling figures look back one twentieth of the run: smooth enough to trend, short enough to show a change. */
const WINDOW_PARTS = 20;

const LEGEND_LABEL: Record<ChartModel['id'], string> = {
  wip: 'WIP legend',
  throughput: 'Throughput legend',
  utilization: 'Station working legend',
};

/** Stacked areas are drawn largest first so each product's band stays visible on top of the totals. */
const drawOrder = (m: ChartModel) => (m.stacked ? [...m.data].reverse() : m.data);
const toData = (m: ChartModel) => [m.x, ...drawOrder(m)] as uPlot.AlignedData;

/** Wireframe 4's bottom row: WIP, throughput and per-station working over the run. */
export function TrendCharts(props: TrendChartsProps) {
  const { session, warmUp, runLength, products, stations, bottleneckId } = props;
  const mode = useThemeStore((s) => s.mode);
  const theme = themes[mode];
  const plotEls = useRef<(HTMLDivElement | null)[]>([]);
  const readoutEls = useRef<(HTMLParagraphElement | null)[]>([]);
  const rootEl = useRef<HTMLElement>(null);

  const input = (colors: ChartInput['colors']): ChartInput => ({
    samples: session.history(),
    warmUp,
    products,
    stations,
    bottleneckId,
    colors,
    window: runLength / WINDOW_PARTS,
  });
  // The legend only needs names and colours, which don't depend on the samples.
  const structure = useMemo(
    () =>
      buildCharts({
        samples: [],
        warmUp,
        products,
        stations,
        bottleneckId,
        colors: { stations: theme.scene.techs, bottleneck: theme.color.accent },
        window: runLength / WINDOW_PARTS,
      }),
    [warmUp, runLength, products, stations, bottleneckId, theme],
  );

  useEffect(() => {
    const root = rootEl.current;
    if (!root) return;
    const css = getComputedStyle(document.documentElement);
    const token = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    const text = token('--color-muted', theme.color.muted);
    const grid = token('--color-border', theme.color.border);
    const family = token('--font-family', theme.font.family);
    const font = `${theme.font.size.xs}px ${family}`;
    const colors = {
      stations: theme.scene.techs,
      bottleneck: token('--color-accent', theme.color.accent),
    };
    const end = (warmUp + runLength) / 3600;
    const dpr = globalThis.devicePixelRatio || 1;

    let models = buildCharts(input(colors));
    const showReadout = (i: number, at: number | null | undefined) => {
      const el = readoutEls.current[i];
      const m = models[i];
      if (!el || !m || m.x.length === 0) return;
      el.textContent = readout(m, at ?? m.x.length - 1);
    };

    const plots = models.map((m, i) => {
      const axis = (label: string, size: number): uPlot.Axis => ({
        stroke: text,
        font,
        label,
        labelFont: font,
        labelSize: 14,
        size,
        grid: { stroke: grid, width: 1 },
        ticks: { stroke: grid, width: 1, size: 4 },
      });
      const opts: uPlot.Options = {
        width: plotEls.current[i]?.clientWidth || 320,
        height: PLOT_HEIGHT,
        padding: [6, 8, 0, 0],
        legend: { show: false },
        cursor: { drag: { x: false, y: false }, points: { size: 8 } },
        scales: {
          x: { time: false, range: [0, end] },
          y: {
            range: m.id === 'utilization' ? [0, 100] : (_u, _lo, hi) => [0, Math.max(hi, 1) * 1.1],
          },
        },
        axes: [axis('Simulated time (h)', 34), axis(m.unit, 48)],
        series: [
          {},
          ...(m.stacked ? [...m.series].reverse() : m.series).map((s): uPlot.Series => ({
            label: s.name,
            stroke: s.color,
            width: m.stacked ? 1 : s.width,
            fill: m.stacked ? s.color : undefined,
            points: { show: false },
            spanGaps: false,
          })),
        ],
        hooks: {
          // Under the series and grid: the warm-up is shaded and its figures left out.
          drawClear: [
            (u) => {
              if (m.warmUp <= 0) return;
              const { left, top, width, height } = u.bbox;
              const x2 = Math.min(u.valToPos(m.warmUp, 'x', true), left + width);
              const ctx = u.ctx;
              ctx.save();
              ctx.globalAlpha = 0.14;
              ctx.fillStyle = text;
              ctx.fillRect(left, top, x2 - left, height);
              ctx.globalAlpha = 1;
              if (x2 - left > 64 * dpr) {
                ctx.font = `${theme.font.size.xs * dpr}px ${family}`;
                ctx.textBaseline = 'top';
                ctx.fillText('Warm-up', left + 6 * dpr, top + 4 * dpr);
              }
              ctx.restore();
            },
          ],
          setCursor: [(u) => showReadout(i, u.cursor.idx)],
        },
      };
      const el = plotEls.current[i]!;
      const plot = new uPlot(opts, toData(m), el);
      showReadout(i, null);
      return plot;
    });

    const update = () => {
      models = buildCharts(input(colors));
      models.forEach((m, i) => {
        plots[i]!.setData(toData(m));
        showReadout(i, null);
      });
    };
    const timer = setInterval(() => session.playing && update(), REFRESH_MS);
    // Play, pause, reset and the end of the run: show the state at once.
    const unsubscribe = session.subscribe(update);
    const resize =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() =>
            plots.forEach((p, i) => {
              const w = plotEls.current[i]?.clientWidth;
              if (w) p.setSize({ width: w, height: PLOT_HEIGHT });
            }),
          );
    plotEls.current.forEach((el) => el && resize?.observe(el));
    return () => {
      clearInterval(timer);
      unsubscribe();
      resize?.disconnect();
      plots.forEach((p) => p.destroy());
    };
  }, [session, warmUp, runLength, products, stations, bottleneckId, theme]);

  return (
    <section ref={rootEl} aria-label="Trends" className={styles.row}>
      {structure.map((m, i) => (
        <figure key={m.id} aria-label={m.title} className={styles.panel}>
          <figcaption className={styles.caption}>
            <h3 className={styles.title}>{m.title}</h3>
            <span className={styles.unit}>{m.unit}</span>
          </figcaption>
          <Legend
            label={LEGEND_LABEL[m.id]}
            items={m.series.map((s) => ({ key: s.id, label: s.name, color: s.color }))}
          />
          <div
            ref={(el) => {
              plotEls.current[i] = el;
            }}
            className={styles.plot}
          />
          <p
            ref={(el) => {
              readoutEls.current[i] = el;
            }}
            className={styles.readout}
          />
        </figure>
      ))}
    </section>
  );
}
