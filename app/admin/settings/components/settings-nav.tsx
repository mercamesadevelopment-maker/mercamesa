'use client';

import { cn } from '@/lib/utils/cn';
import { Select } from '@/components/ui/form-fields';
import type { SettingsGroup, TabKey } from '../config/tabs';

interface SettingsNavProps {
  groups: SettingsGroup[];
  active: TabKey;
  onChange: (key: TabKey) => void;
}

/**
 * El menú de Parametrización: los grupos en una columna desde `lg`; por debajo,
 * un selector con los mismos grupos, para no ocupar media pantalla con botones.
 */
export function SettingsNav({ groups, active, onChange }: SettingsNavProps) {
  return (
    <>
      <div className="lg:hidden">
        <Select
          aria-label="Sección de Parametrización"
          value={active}
          onChange={(e) => onChange(e.target.value as TabKey)}
          className="w-full font-bold text-mm-g"
        >
          {groups.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.tabs.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </div>

      <nav aria-label="Parametrización" className="hidden lg:block">
        <div className="space-y-6">
          {groups.map((g) => (
            <div key={g.label}>
              <p className="mb-2 px-3 font-mono text-[10px] uppercase tracking-widest text-mm-txw">{g.label}</p>
              <ul className="space-y-0.5">
                {g.tabs.map((t) => {
                  const Icon = t.icon;
                  const activa = t.key === active;
                  return (
                    <li key={t.key}>
                      <button
                        type="button"
                        onClick={() => onChange(t.key)}
                        aria-current={activa ? 'page' : undefined}
                        className={cn(
                          'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm transition-colors',
                          activa ? 'bg-mm-g font-bold text-white' : 'text-mm-txs hover:bg-mm-gbg/60 hover:text-mm-g'
                        )}
                      >
                        <Icon className={cn('h-4 w-4 shrink-0', activa ? 'text-white' : 'text-mm-txw')} />
                        <span className="truncate">{t.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </nav>
    </>
  );
}
