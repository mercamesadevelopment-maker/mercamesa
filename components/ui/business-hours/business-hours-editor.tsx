import React from 'react';
import { cn } from '@/lib/utils/cn';
import { DAY_LABELS, type BusinessHourEntry, type BusinessHours, type HolidayHours } from '@/lib/stores/business-hours';

export type { BusinessHourEntry, BusinessHours, HolidayHours } from '@/lib/stores/business-hours';

export function createDefaultBusinessHours(): BusinessHours {
  return [1, 2, 3, 4, 5, 6, 7].map((day) => ({
    day,
    is_closed: day === 7,
    open_time: day === 7 ? null : '08:00',
    close_time: day === 7 ? null : '18:00',
  }));
}

const TIME_INPUT = 'px-3 py-1.5 rounded-xl border-1.5 border-mm-crd bg-white text-sm outline-none focus:border-mm-g';

type HolidayMode = 'same' | 'closed' | 'special';

const HOLIDAY_OPTIONS: { mode: HolidayMode; label: string }[] = [
  { mode: 'same', label: 'Igual que el día de la semana' },
  { mode: 'closed', label: 'Cerrado' },
  { mode: 'special', label: 'Horario especial' },
];

function holidayMode(h: HolidayHours): HolidayMode {
  if (!h) return 'same';
  return h.is_closed ? 'closed' : 'special';
}

/**
 * El horario de los festivos de Colombia: uno para todos. La app sabe cuáles
 * días son festivo (`lib/stores/colombian-holidays.ts`).
 */
function HolidayHoursRow({ value, onChange }: { value: HolidayHours; onChange: (h: HolidayHours) => void }) {
  const mode = holidayMode(value);
  const name = React.useId();
  const pick = (next: HolidayMode) => {
    if (next === 'same') onChange(null);
    else if (next === 'closed') onChange({ is_closed: true, open_time: null, close_time: null });
    else
      onChange({
        is_closed: false,
        open_time: value?.open_time || '08:00',
        close_time: value?.close_time || '13:00',
      });
  };

  return (
    <div className="flex flex-wrap items-start gap-3 px-4 py-3 bg-hueso">
      <span className="w-24 shrink-0 text-sm font-bold text-mm-g">Festivos</span>
      <div className="flex flex-col gap-2 flex-grow">
        <div className="flex flex-wrap gap-x-4 gap-y-1" role="radiogroup" aria-label="Horario de festivos">
          {HOLIDAY_OPTIONS.map((o) => (
            <label key={o.mode} className="flex items-center gap-2 text-xs text-mm-txs">
              <input
                type="radio"
                name={name}
                checked={mode === o.mode}
                onChange={() => pick(o.mode)}
                className="border-mm-crd text-mm-g focus:ring-mm-g"
              />
              {o.label}
            </label>
          ))}
        </div>
        {value && !value.is_closed && (
          <div className="flex items-center gap-2">
            <input
              type="time"
              aria-label="Abre en festivos"
              value={value.open_time ?? ''}
              onChange={(e) => onChange({ ...value, open_time: e.target.value })}
              className={TIME_INPUT}
              required
            />
            <span className="text-mm-txw text-sm">a</span>
            <input
              type="time"
              aria-label="Cierra en festivos"
              value={value.close_time ?? ''}
              onChange={(e) => onChange({ ...value, close_time: e.target.value })}
              className={TIME_INPUT}
              required
            />
          </div>
        )}
      </div>
    </div>
  );
}

export function WeeklyHoursEditor({
  value,
  onChange,
  holiday,
  onHolidayChange,
}: {
  value: BusinessHours;
  onChange: (hours: BusinessHours) => void;
  /**
   * El horario de festivos. Solo se pinta si llega `onHolidayChange`: las plazas
   * usan el mismo editor y no tienen horario de festivos.
   */
  holiday?: HolidayHours;
  onHolidayChange?: (hours: HolidayHours) => void;
}) {
  const updateDay = (day: number, patch: Partial<BusinessHourEntry>) => {
    onChange(value.map((entry) => (entry.day === day ? { ...entry, ...patch } : entry)));
  };

  return (
    <div className="space-y-1">
      <label className="text-sm font-medium text-mm-txs ml-1">Horario de atención</label>

      <div className="rounded-2xl border border-mm-crd overflow-hidden divide-y divide-mm-crd">
        {value.map((entry) => (
          <div
            key={entry.day}
            className={cn(
              'flex flex-wrap items-center gap-3 px-4 py-3 bg-white',
              entry.is_closed && 'bg-mm-gbg/40'
            )}
          >
            <span className="w-24 shrink-0 text-sm font-bold text-mm-g">
              {DAY_LABELS[entry.day]}
            </span>

            <label className="flex items-center gap-2 text-xs text-mm-txs shrink-0">
              <input
                type="checkbox"
                checked={entry.is_closed}
                onChange={(e) => {
                  const is_closed = e.target.checked;
                  updateDay(entry.day, {
                    is_closed,
                    open_time: is_closed ? null : entry.open_time || '08:00',
                    close_time: is_closed ? null : entry.close_time || '18:00',
                  });
                }}
                className="rounded border-mm-crd text-mm-g focus:ring-mm-g"
              />
              Cerrado
            </label>

            {!entry.is_closed && (
              <div className="flex items-center gap-2 flex-grow">
                <input
                  type="time"
                  value={entry.open_time ?? ''}
                  onChange={(e) => updateDay(entry.day, { open_time: e.target.value })}
                  className={TIME_INPUT}
                  required
                />
                <span className="text-mm-txw text-sm">a</span>
                <input
                  type="time"
                  value={entry.close_time ?? ''}
                  onChange={(e) => updateDay(entry.day, { close_time: e.target.value })}
                  className={TIME_INPUT}
                  required
                />
              </div>
            )}
          </div>
        ))}
        {onHolidayChange && <HolidayHoursRow value={holiday ?? null} onChange={onHolidayChange} />}
      </div>
    </div>
  );
}
