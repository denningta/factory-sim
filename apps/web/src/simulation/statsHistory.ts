/** One point of the run's trend: what the charts need at sim time `t` (seconds). */
export interface StatsSample {
  t: number;
  /** Parts in the line right now, per product id. */
  wip: Record<string, number>;
  /** Units completed since warm-up ended (0 during warm-up). */
  completed: number;
  /** Fraction of the measured window each station spent working (0 during warm-up). */
  working: Record<string, number>;
}

export interface StatsHistory {
  push(sample: StatsSample): void;
  /** Always appended, on or off the stride (the run's last point). */
  pushFinal(sample: StatsSample): void;
  samples(): readonly StatsSample[];
}

/**
 * Keeps at most `maxPoints` samples. When full it drops every other point and doubles the
 * stride at which later pushes are kept, so the spacing stays even over the whole run.
 */
export function createStatsHistory(maxPoints = 500): StatsHistory {
  let kept: StatsSample[] = [];
  let stride = 1;
  let pushed = 0;
  let final: StatsSample | null = null;
  return {
    push(sample) {
      if (pushed++ % stride !== 0) return;
      kept.push(sample);
      if (kept.length > maxPoints) {
        kept = kept.filter((_, i) => i % 2 === 0);
        stride *= 2;
      }
    },
    pushFinal(sample) {
      final = sample;
    },
    samples() {
      const last = kept.at(-1);
      return final && (!last || final.t > last.t) ? [...kept, final] : kept;
    },
  };
}
