import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { embeddedCount } from '@/lib/db/embedded-count';

export async function GET() {
  try {
    const supabase = await createClient();

    // Cuántas tiendas usan cada categoría: es lo que impide borrarla. Se cuenta
    // sobre los vínculos, que es donde viven las categorías de una tienda desde
    // que puede tener varias.
    const { data, error } = await supabase
      .from('store_categories')
      .select('*, store_category_links(count)')
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const withCounts = (data ?? []).map((row: any) => {
      const { store_category_links, ...category } = row;
      return { ...category, store_count: embeddedCount(store_category_links) };
    });

    return NextResponse.json({ data: withCounts }, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error interno del servidor';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { data: canCreate } = await supabase.rpc('has_permission', {
      module_key: 'system-settings',
      action_name: 'create',
    });

    if (!canCreate) {
      return NextResponse.json({ error: 'No tienes permisos para crear categorías de comercio' }, { status: 403 });
    }

    const body = await request.json();
    const { name, slug, description, sort_order, is_active } = body;

    if (!name || !slug) {
      return NextResponse.json({ error: 'El nombre y el slug son requeridos' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('store_categories')
      .insert({
        name,
        slug,
        description: description || null,
        sort_order: sort_order ?? 0,
        is_active: is_active ?? true,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ data }, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error interno del servidor';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
