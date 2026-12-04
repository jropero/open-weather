import { Cloud, CloudMoon, CloudSun, Moon, Sun } from 'lucide-react';

// Sky icon per hour class (RainStripHour.sky), shared by the rain strip and the sun card
export const SKY_ICON = {
  sun: { Icon: Sun, cls: 'text-amber-300' },
  partly: { Icon: CloudSun, cls: 'text-amber-300' },
  cloud: { Icon: Cloud, cls: 'text-slate-200 opacity-70' },
  moon: { Icon: Moon, cls: 'text-indigo-200' },
  moon_partly: { Icon: CloudMoon, cls: 'text-indigo-200' },
};
