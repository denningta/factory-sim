import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { useSessionStore } from '../simulation/sessionStore';
import { loadTestLine } from '../simulation/testModel';
import { startThemeSync, useThemeStore } from '../ui/themeStore';
import { TrendCharts } from './TrendCharts';

const made: {
  opts: Record<string, unknown>;
  data: unknown[];
  setData: ReturnType<typeof vi.fn>;
}[] = [];
vi.mock('uplot', () => ({
  default: class {
    setData: ReturnType<typeof vi.fn>;
    constructor(opts: Record<string, unknown>, data: unknown[]) {
      this.setData = vi.fn();
      made.push({ opts, data, setData: this.setData });
    }
    setSize() {}
    destroy() {}
  },
}));

let ids = { stationId: '', productId: '' };
function start(runLength = 3600, warmUp = 0) {
  useSessionStore.getState().startRunWith({ warmUp, runLength }, 5);
  const r = useSessionStore.getState().current!.result;
  if (!r.ok) throw new Error('should run');
  return r.session;
}
const props = (session: ReturnType<typeof start>, warmUp = 0) => ({
  session,
  warmUp,
  runLength: 3600,
  products: [{ id: ids.productId, name: 'Widget', color: '#ff8800' }],
  stations: [{ id: ids.stationId, name: 'Station A' }],
  bottleneckId: ids.stationId,
});

beforeEach(() => {
  made.length = 0;
  useSessionStore.setState({ count: 0, current: null });
  ids = loadTestLine();
  useThemeStore.getState().setMode('dark');
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('UI-10 AC6: title, units and legend on each chart', () => {
  it('renders three titled charts, each with a legend naming its series', () => {
    render(<TrendCharts {...props(start())} />);
    for (const [title, legend, names] of [
      ['WIP over time', 'WIP legend', ['Widget']],
      ['Throughput over time', 'Throughput legend', ['Throughput']],
      ['Station working over time', 'Station working legend', ['Station A']],
    ] as const) {
      const region = screen.getByRole('figure', { name: new RegExp(title) });
      expect(within(region).getByText(title)).toBeTruthy();
      const items = within(within(region).getByRole('list', { name: legend })).getAllByRole(
        'listitem',
      );
      expect(items.map((i) => i.textContent)).toEqual(names);
    }
    expect(screen.getByText('units/hr')).toBeTruthy();
    expect(made).toHaveLength(3);
  });
});

describe('UI-10 AC4: live updates', () => {
  it('refreshes at most 4 times a second while playing, and shows the full history at the end', () => {
    vi.useFakeTimers();
    const s = start();
    render(<TrendCharts {...props(s)} />);
    s.play();
    act(() => {
      s.frame(120);
    });
    made.forEach((m) => m.setData.mockClear());
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    const n = made[0]!.setData.mock.calls.length;
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThanOrEqual(4);
    act(() => {
      for (let i = 0; i < 1000 && !s.done; i++) s.frame(1000);
    });
    const last = made[0]!.setData.mock.calls.at(-1)![0] as number[][];
    expect(last[0]).toHaveLength(s.history().length);
  });
});

describe('UI-10 AC5: theme', () => {
  it('takes colours from the active theme and restyles when it switches', () => {
    const stop = startThemeSync(document.documentElement);
    render(<TrendCharts {...props(start())} />);
    const axisColor = () =>
      ((made.at(-1)!.opts.axes as { stroke: string }[])[0] as { stroke: string }).stroke;
    const dark = axisColor();
    expect(dark).toBeTruthy();
    act(() => useThemeStore.getState().setMode('light'));
    expect(axisColor()).not.toBe(dark);
    stop();
  });
});
