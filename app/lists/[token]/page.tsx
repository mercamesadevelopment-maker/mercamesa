import type { Metadata } from 'next';
import { SharedListView } from '@/features/shopping-lists/components/SharedListView';

export const metadata: Metadata = { title: 'Lista de compras · MercaMesa' };

/**
 * Una lista de compras compartida por link. Sin sesión, el proxy manda al
 * inicio con `?redirect=` y se vuelve acá después de iniciarla.
 */
export default async function SharedListPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <SharedListView token={token} />;
}
