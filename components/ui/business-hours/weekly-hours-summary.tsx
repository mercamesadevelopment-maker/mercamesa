import React from 'react';
import { cn } from '@/lib/utils/cn';
import type { BusinessHours, HolidayHours } from './business-hours-editor';
import { holidayHoursLabel, summarizeWeeklyHours } from './summarize-hours';

/**
 * El horario de la semana en pocas líneas: siete días iguales son una sola
 * («Todos los días · 08:00 – 18:00»), y solo se separa lo que cambia. Con
 * horario de festivos, una línea más al final.
 */
export function WeeklyHoursSummary({
  hours,
  holidayHours,
  className,
}: {
  hours: BusinessHours;
  holidayHours?: HolidayHours;
  className?: string;
}) {
  return (
    <ul className={cn('space-y-1 text-sm', className)}>
      {summarizeWeeklyHours(hours).map((group) => (
        <li key={group.days} className="flex flex-wrap gap-x-2">
          <span className="font-semibold text-mm-g">{group.days}</span>
          <span className={cn('text-mm-txs', group.isClosed && 'text-mm-txw italic')}>{group.hours}</span>
        </li>
      ))}
      {holidayHours && (
        <li className="flex flex-wrap gap-x-2">
          <span className="font-semibold text-mm-g">Festivos</span>
          <span className={cn('text-mm-txs', holidayHours.is_closed && 'text-mm-txw italic')}>
            {holidayHoursLabel(holidayHours)}
          </span>
        </li>
      )}
    </ul>
  );
}
