import type { Metadata } from 'next';
import { PausePage } from '@/features/platform/components/PausePage';

export const metadata: Metadata = {
  title: 'MercaMesa en pausa',
  robots: { index: false },
};

/** La pantalla de la plataforma en pausa. El proxy manda acá a todos menos al superadmin. */
export default function Page() {
  return <PausePage />;
}
