import { useState } from 'react';
import {
  CloudFog,
  CloudLightning,
  Flame,
  Gauge,
  Moon,
  Snowflake,
  Thermometer,
  ThermometerSnowflake,
  Tornado,
  Waves,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import type { WeatherData } from '../types/weather';
import { useLanguage } from '../hooks/useLanguage';
import { localizeDecimal } from '../utils/format';
import { GlassTile } from './ui/GlassTile';
import {
  formatLeadTime,
  isWindTileLevel,
  splitUrgent,
  tempTrend,
  type FrostType,
  type NightType,
  type WindAlert,
} from '../utils/heroAlerts';

// Hero alert tiles. Every tile is "icon + short word" over its value, ranked by severity; only the
// top MAX_VISIBLE are shown (2 rows on a 360 px phone), the rest sit behind a "+N more" toggle.
// Tapping a tile opens the Today & Tomorrow dialog; the title tooltip (desktop only) adds 3h/6h detail.

interface Props {
  pressureTrend: WeatherData['pressureTrend'];
  tempDelta3h: number | null;
  tempDelta6h: number | null;
  windAlert: WindAlert | null;
  nightType: NightType | null;
  frostType: FrostType | null;
  stormPotential: { level: string; label: string } | null;
  isFog: boolean;
  weatherCode: number;
  /** Opens the Today & Tomorrow dialog (tooltips don't exist on touch screens) */
  onOpenDetails?: () => void;
  /** 'urgent' renders only the severe banners, 'tiles' (default) the remaining tile grid */
  part?: 'urgent' | 'tiles';
}

interface Chip {
  key: string;
  severity: number; // higher = shown first
  cls: string;
  label: string;
  value?: string;
  title?: string;
  Icon: LucideIcon;
}

const MAX_VISIBLE = 4;

const NEUTRAL = 'bg-white/20 border-white/10';
const AMBER = 'bg-amber-500/30 border-amber-400/40';
const RED = 'bg-red-500/30 border-red-400/40';

const arrow = (n: number) => (n > 0 ? '↑' : '↓');
const abs1 = (n: number) => Math.abs(Math.round(n * 10) / 10);

// eslint-disable-next-line sonarjs/cognitive-complexity
function pressureChip(
  trend: NonNullable<WeatherData['pressureTrend']>,
  isEn: boolean,
): Chip | null {
  const use6h = Math.abs(trend.delta6h) >= 3;
  if (!use6h && Math.abs(trend.delta3h) < 2) return null;
  const d = use6h ? trend.delta6h : trend.delta3h;
  const span = use6h ? 6 : 3;
  let severity = 15;
  let cls = NEUTRAL;
  const drop = trend.delta6h <= -3;
  if (trend.delta6h <= -5) [severity, cls] = [72, RED];
  else if (drop) [severity, cls] = [58, AMBER];
  const sharpEn = ' · significant 6h drop (main migraine trigger)';
  const sharpEs = ' · caída severa en 6h (principal riesgo)';
  let sharp = '';
  if (drop) sharp = isEn ? sharpEn : sharpEs;
  return {
    key: 'pressure',
    Icon: Gauge,
    severity,
    cls,
    label: isEn ? 'Pressure' : 'Presión',
    value: `${arrow(d)}${abs1(d)} hPa ${isEn ? `past ${span}h` : `últ. ${span}h`}${drop ? ' ⚡' : ''}`,
    title: isEn
      ? `Last 3h: ${trend.delta3h} hPa · last 6h: ${trend.delta6h} hPa${sharp}`
      : `Últimas 3h: ${trend.delta3h} hPa · últimas 6h: ${trend.delta6h} hPa${sharp}`,
  };
}

// eslint-disable-next-line sonarjs/cognitive-complexity
function tempChip(d3: number | null, d6: number | null, isEn: boolean): Chip | null {
  const trend = tempTrend(d3, d6);
  if (!trend) return null;
  const { delta: d, span } = trend;
  let severity = 10;
  let cls = NEUTRAL;
  if (d >= 3) [severity, cls] = [45, RED];
  else if (d <= -3) [severity, cls] = [45, 'bg-sky-500/30 border-sky-400/40'];
  else if (d > 0) cls = AMBER;
  return {
    key: 'temp',
    severity,
    cls,
    Icon: Thermometer,
    label: 'Temp',
    value: `${arrow(d)}${abs1(d)}° ${isEn ? `next ${span}h` : `próx. ${span}h`}`,
    title: isEn
      ? `Next 3h: ${d3 ?? '—'}°C · next 6h: ${d6 ?? '—'}°C`
      : `Próximas 3h: ${d3 ?? '—'}°C · próximas 6h: ${d6 ?? '—'}°C`,
  };
}

const WIND: Record<
  Exclude<WindAlert['level'], 'breezy'>,
  { severity: number; cls: string; Icon: LucideIcon; es: string; en: string }
> = {
  storm: {
    severity: 95,
    cls: 'bg-red-600/40 border-red-400/50',
    Icon: Tornado,
    es: 'Borrasca',
    en: 'Storm',
  },
  gale: {
    severity: 80,
    cls: 'bg-orange-500/35 border-orange-400/45',
    Icon: Wind,
    es: 'Vendaval',
    en: 'Gale',
  },
  strong: { severity: 55, cls: AMBER, Icon: Wind, es: 'Viento fuerte', en: 'Strong wind' },
};

const NIGHT: Record<NightType, { severity: number; cls: string; Icon: LucideIcon }> = {
  ecuatorial: { severity: 65, cls: 'bg-purple-500/30 border-purple-400/40', Icon: Waves },
  torrida: { severity: 62, cls: RED, Icon: Flame },
  tropical: { severity: 35, cls: 'bg-amber-500/20 border-amber-400/30', Icon: Moon },
};

const FROST: Record<
  FrostType,
  { severity: number; cls: string; Icon: LucideIcon; es: string; en: string }
> = {
  ice: {
    severity: 90,
    cls: 'bg-cyan-900/40 border-cyan-400/40',
    Icon: Snowflake,
    es: 'Hielo esta noche',
    en: 'Ice tonight',
  },
  frost: {
    severity: 60,
    cls: 'bg-slate-700/40 border-slate-400/30',
    Icon: ThermometerSnowflake,
    es: 'Riesgo helada',
    en: 'Frost risk',
  },
};

const STORM: Record<string, { severity: number; cls: string }> = {
  extreme: { severity: 100, cls: 'bg-red-600/30 border-red-400/40' },
  strong: { severity: 75, cls: 'bg-orange-500/30 border-orange-400/40' },
  moderate: { severity: 50, cls: 'bg-yellow-400/20 border-yellow-400/40' },
};

// eslint-disable-next-line sonarjs/cognitive-complexity
function buildChips(p: Props, isEn: boolean, t: (k: string) => string): Chip[] {
  const chips: Chip[] = [];
  const push = (c: Chip | null) => c && chips.push(c);

  if (p.pressureTrend) push(pressureChip(p.pressureTrend, isEn));
  push(tempChip(p.tempDelta3h, p.tempDelta6h, isEn));
  if (p.windAlert && isWindTileLevel(p.windAlert.level)) {
    const w = WIND[p.windAlert.level as keyof typeof WIND];
    push({
      key: 'wind',
      Icon: w.Icon,
      severity: w.severity,
      cls: w.cls,
      label: isEn ? w.en : w.es,
      value: `${p.windAlert.gusts} km/h ${formatLeadTime(p.windAlert.minutesFromNow, isEn)}`,
    });
  }
  if (p.nightType) {
    const n = NIGHT[p.nightType];
    push({
      key: 'night',
      severity: n.severity,
      Icon: n.Icon,
      cls: n.cls,
      label: t(`label.night_${p.nightType}`),
    });
  }
  if (p.frostType) {
    const f = FROST[p.frostType];
    push({
      key: 'frost',
      Icon: f.Icon,
      severity: f.severity,
      cls: f.cls,
      label: isEn ? f.en : f.es,
    });
  }
  if (p.stormPotential) {
    const s = STORM[p.stormPotential.level] ?? {
      severity: 20,
      cls: 'bg-sky-400/20 border-sky-400/30',
    };
    push({
      key: 'storm',
      Icon: CloudLightning,
      severity: s.severity,
      cls: s.cls,
      label: isEn ? 'Storm' : 'Tormenta',
      value: p.stormPotential.label,
    });
  }
  if (p.isFog) {
    const rime = p.weatherCode === 48;
    const fog = rime ? { es: 'Niebla helada', en: 'Rime fog' } : { es: 'Niebla', en: 'Fog' };
    push({
      key: 'fog',
      severity: rime ? 48 : 40,
      cls: 'bg-zinc-500/30 border-zinc-400/40',
      Icon: CloudFog,
      label: isEn ? fog.en : fog.es,
    });
  }
  // Stable sort: equal severity keeps the order above (trends → wind → conditions). Rain lives in RainStrip.
  const lang = isEn ? 'en' : 'es';
  return chips
    .map((c) => (c.value ? { ...c, value: localizeDecimal(c.value, lang) } : c))
    .sort((a, b) => b.severity - a.severity);
}

const TILE = 'min-w-0 text-xs';
const SINGLE_TILE = 'col-span-2 justify-self-center w-fit max-w-full text-xs';

// Small round icon chip, same idea as the urgent banner's
function TileIcon({
  Icon,
  className = 'size-5',
}: Readonly<{ Icon: LucideIcon; className?: string }>) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full bg-white/20 ${className}`}
    >
      <Icon size={12} strokeWidth={2.25} />
    </span>
  );
}

function Tile({
  chip: c,
  single,
  spanBoth,
  onClick,
}: Readonly<{ chip: Chip; single: boolean; spanBoth: boolean; onClick?: () => void }>) {
  if (single)
    return (
      <GlassTile
        as="button"
        onClick={onClick}
        aria-haspopup="dialog"
        title={c.title}
        colorClass={c.cls}
        className={SINGLE_TILE}
      >
        <span className="flex items-center gap-1.5">
          <TileIcon Icon={c.Icon} />
          <span className="font-bold opacity-90">{c.label}</span>
          {c.value && <span className="font-black tabular-nums">· {c.value}</span>}
        </span>
      </GlassTile>
    );
  return (
    <GlassTile
      as="button"
      onClick={onClick}
      aria-haspopup="dialog"
      title={c.title}
      colorClass={c.cls}
      className={`${TILE} ${spanBoth ? 'col-span-2 w-[calc(50%-0.25rem)] justify-self-center' : ''}`}
    >
      <span className="flex items-center gap-1.5 font-bold">
        <TileIcon Icon={c.Icon} />
        <span className="truncate opacity-90">{c.label}</span>
      </span>
      {c.value && (
        <span className="mt-0.5 block font-black tabular-nums truncate">{c.value}</span>
      )}
    </GlassTile>
  );
}

const BANNER = 'urgent-in flex w-full max-w-sm mx-auto items-center gap-2.5 text-sm';

function UrgentBanner({ chip: c, onClick }: Readonly<{ chip: Chip; onClick?: () => void }>) {
  const tint =
    c.severity >= 85
      ? 'bg-red-600/40 border-red-300/50'
      : 'bg-orange-500/35 border-orange-300/50';
  const chipTint = c.severity >= 85 ? 'bg-red-500/50' : 'bg-orange-400/50';
  return (
    <GlassTile
      as="button"
      data-urgent
      onClick={onClick}
      aria-haspopup="dialog"
      title={c.title}
      colorClass={tint}
      className={BANNER}
    >
      <span
        aria-hidden="true"
        className={`flex size-8 shrink-0 items-center justify-center rounded-full ${chipTint}`}
      >
        <c.Icon size={18} strokeWidth={2} />
      </span>
      <span className="min-w-0 flex-1 truncate">
        <span className="font-bold">{c.label}</span>
        {c.value && <span className="font-semibold tabular-nums opacity-90"> · {c.value}</span>}
      </span>
    </GlassTile>
  );
}

function UrgentBanners({ chips, onOpen }: Readonly<{ chips: Chip[]; onOpen?: () => void }>) {
  if (!chips.length) return null;
  return (
    <div className="flex flex-col gap-2 mb-3">
      {chips.map((c) => (
        <UrgentBanner key={c.key} chip={c} onClick={onOpen} />
      ))}
    </div>
  );
}

function TileGrid({ chips, onOpen }: Readonly<{ chips: Chip[]; onOpen?: () => void }>) {
  const { t } = useLanguage();
  const [expanded, setExpanded] = useState(false);
  if (!chips.length) return null;

  // Never hide just one chip behind a toggle — show it instead
  const cap = chips.length > MAX_VISIBLE + 1 ? MAX_VISIBLE : chips.length;
  const visible = expanded ? chips : chips.slice(0, cap);
  const hidden = chips.length - cap;

  // 2-column tiles (mobile-first): icon + word on top, value below. An odd last tile spans both columns.
  // A lone tile is compact, centered and fitted to its content (label and value on one line).
  const single = visible.length === 1 && hidden === 0;
  return (
    <div className="grid grid-cols-2 gap-2 mt-3 w-full max-w-sm mx-auto">
      {visible.map((c, i) => (
        <Tile
          key={c.key}
          chip={c}
          single={single}
          spanBoth={i === visible.length - 1 && i % 2 === 0}
          onClick={onOpen}
        />
      ))}
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          aria-expanded={expanded}
          className="col-span-2 justify-self-center rounded-full py-1 px-3 text-xs font-bold text-white/80 hover:text-white hover:bg-white/10"
        >
          {expanded
            ? t('hero.chips.less')
            : t('hero.chips.more').replace('{n}', String(hidden))}
        </button>
      )}
    </div>
  );
}

export function AlertBadges(props: Readonly<Props>) {
  const { language, t } = useLanguage();
  const { urgent, rest } = splitUrgent(buildChips(props, language === 'en', t));
  if (props.part === 'urgent')
    return <UrgentBanners chips={urgent} onOpen={props.onOpenDetails} />;
  return <TileGrid chips={rest} onOpen={props.onOpenDetails} />;
}
