import type {
  SharedListView,
  ShoppingListDetail,
  ShoppingListSummary,
} from '../types/shopping-list.types';

/** Llama a `/api/shopping-lists` y lanza el mensaje del servidor si falla. */
async function call<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(`/api/shopping-lists${path}`, {
    method: init?.method ?? 'GET',
    headers: init?.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'No se pudo completar la acción.');
  return json.data as T;
}

/** El link para compartir una lista. Solo en el navegador. */
export function sharedListUrl(token: string): string {
  return `${window.location.origin}/lists/${token}`;
}

export const shoppingListsService = {
  list: () => call<ShoppingListSummary[]>(''),
  get: (id: string) => call<ShoppingListDetail>(`/${id}`),
  create: (name: string) => call<{ id: string }>('', { method: 'POST', body: { name } }),
  rename: (id: string, name: string) => call<null>(`/${id}`, { method: 'PATCH', body: { name } }),
  remove: (id: string) => call<null>(`/${id}`, { method: 'DELETE' }),
  addItem: (id: string, storeProductId: string, quantity: number) =>
    call<{ quantity: number }>(`/${id}/items`, { method: 'POST', body: { storeProductId, quantity } }),
  setItemQty: (id: string, itemId: string, quantity: number) =>
    call<null>(`/${id}/items/${itemId}`, { method: 'PATCH', body: { quantity } }),
  removeItem: (id: string, itemId: string) => call<null>(`/${id}/items/${itemId}`, { method: 'DELETE' }),
  share: (id: string) => call<{ token: string }>(`/${id}/share`, { method: 'POST' }),
  unshare: (id: string) => call<null>(`/${id}/share`, { method: 'DELETE' }),
  fromOrder: (orderId: string) => call<{ id: string; name: string }>('/from-order', { method: 'POST', body: { orderId } }),
  getShared: (token: string) => call<SharedListView>(`/shared/${token}`),
  copyShared: (token: string) => call<{ id: string; name: string }>(`/shared/${token}/copy`, { method: 'POST' }),
};
