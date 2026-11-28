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

export function createStatsHistory(_maxPoints = 500): StatsHistory {
  throw new Error('not implemented');
}
