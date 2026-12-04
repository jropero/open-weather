// Light-surface palette for the forecast charts (white cards). Tailwind 500/600 steps as hex for SVG.
export const CHART_COLORS = {
  pressure: '#f43f5e', // rose-500
  pressureText: '#e11d48', // rose-600 (text on white)
  temperature: '#f59e0b', // amber-500
  temperatureText: '#b45309', // amber-700 (text on white)
  humidity: '#8b5cf6', // violet-500
  humidityText: '#7c3aed', // violet-600
  wind: '#0284c7', // sky-600
  windText: '#0369a1', // sky-700
  rain: '#38bdf8', // sky-400
  rainText: '#0369a1', // sky-700
  grid: '#e2e8f0', // slate-200
  axis: '#64748b', // slate-500
  axisStrong: '#334155', // slate-700 (today / now labels)
  marker: '#94a3b8', // slate-400 (now / midnight lines)
  normal: '#cbd5e1', // slate-300 (1013 hPa line)
  normalText: '#64748b', // slate-500
  selection: '#f43f5e',
} as const;
