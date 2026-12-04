import { NextResponse } from 'next/server';
import { createClient } from '../../../../../lib/supabase/server';
import { getSupabaseImageUrl, PRESET_COVER_DETAIL, PRESET_LOGO } from '../../../../../lib/supabase/supabase-image';
import { withFlatCategories } from '@/lib/stores/category-links';
import { toPublicStore } from '@/lib/stores/public-store';
import { normalizeStoreSlug } from '@/lib/stores/store-slug';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const supabase = await createClient();

    const SELECT = `
        *,
        marketplaces ( name ),
        store_category_links ( store_categories ( id, name ) )
      `;
    const buscar = (valor: string) => supabase.from('stores').select(SELECT).eq('slug', valor).maybeSingle();

    // Primero tal cual llega. Si no está, normalizado: los enlaces viejos de un
    // identificador que se guardó con mayúsculas o espacios («La-Kelly») siguen
    // llevando al comercio después de normalizarlo.
    let { data: store, error: storeError } = await buscar(slug);
    const normalizado = normalizeStoreSlug(decodeURIComponent(slug));
    if (!store && !storeError && normalizado && normalizado !== slug) {
      ({ data: store, error: storeError } = await buscar(normalizado));
    }

    if (storeError) {
      console.error('stores/detail: no se pudo leer el comercio', storeError);
      return NextResponse.json({ error: 'No se pudo cargar el comercio.' }, { status: 500 });
    }
    // Sin el mensaje de la base: antes salía tal cual («Cannot coerce the result
    // to a single JSON object»).
    if (!store) {
      return NextResponse.json({ error: 'No encontramos este comercio.' }, { status: 404 });
    }

    // Usar transformaciones de Supabase (síncrono, cacheable)
    const coverSignedUrl = store.cover_image_url
      ? getSupabaseImageUrl('stores', store.cover_image_url, PRESET_COVER_DETAIL)
      : null;

    const logoSignedUrl = store.logo_url
      ? getSupabaseImageUrl('stores', store.logo_url, PRESET_LOGO)
      : null;

    return NextResponse.json({
      // Es la ficha pública: nunca lleva el correo de contacto ni la dirección
      // de recogida, sea quien sea el que la pide.
      data: toPublicStore({ ...withFlatCategories(store), coverSignedUrl, logoSignedUrl })
    }, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

