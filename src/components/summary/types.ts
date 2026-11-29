/** Current readings that only matter for today, shown only when notable */
export interface TodayExtras {
  pressureDrop6h: number | null;
  aqi: number | null;
  pollens: { name: string; value: number }[]; // notable only
}

/** Next daylight block, shown in the section for the day it belongs to */
export interface SummaryLight {
  day: 'today' | 'tomorrow';
  verdict: 'dark' | 'dim' | 'bright';
  brightRanges: { from: number; to: number }[];
  peakLux: number;
}
