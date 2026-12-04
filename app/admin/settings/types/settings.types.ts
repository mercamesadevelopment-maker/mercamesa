import { Database } from '@/types/database_generated';

/**
 * `product_count` y `child_count` los calcula el listado para poder decir si una
 * categoría se puede borrar **antes** de que alguien lo intente. Son de solo
 * lectura: no viajan en los payloads de guardado.
 */
export type CategoryRow = Database['public']['Tables']['categories']['Row'] & {
  parent?: { name: string } | null;
  product_count?: number;
  child_count?: number;
};

export type CategoryInsert = Omit<Database['public']['Tables']['categories']['Insert'], 'id' | 'created_at'>;
export type CategoryUpdate = Partial<CategoryInsert>;

/** Los `*_count` los calcula el listado para saber si la fila se puede borrar. */
export type MeasurementUnitRow = Database['public']['Tables']['measurement_units']['Row'] & {
  catalog_product_count?: number;
  store_product_count?: number;
};
export type MeasurementUnitInsert = Omit<Database['public']['Tables']['measurement_units']['Insert'], 'id'>;
export type MeasurementUnitUpdate = Partial<MeasurementUnitInsert>;

export type ModuleRow = Database['public']['Tables']['modules']['Row'] & {
  parent?: { label: string } | null;
  child_count?: number;
  /**
   * Los roles con la acción `read` sobre este módulo: los que lo ven en el menú
   * y los únicos que `proxy.ts` deja entrar a su ruta.
   */
  read_roles?: { id: string; name: string; label: string }[];
};
/** Los módulos se crean y se borran por código; desde la pantalla solo se edita
 *  lo visible. `key` y `path` tampoco: el código depende de ellos. */
export type ModuleUpdate = Partial<
  Pick<Database['public']['Tables']['modules']['Insert'], 'label' | 'description' | 'icon' | 'parent_id' | 'sort_order' | 'is_active'>
>;

/** Un rol, tal como se ofrece en las casillas de «Quién lo ve». */
export type RoleOption = { id: string; name: string; label: string };

export type DocumentTypeRow = Database['public']['Tables']['document_types']['Row'] & {
  store_document_count?: number;
};
export type DocumentTypeInsert = Omit<Database['public']['Tables']['document_types']['Insert'], 'id' | 'created_at'>;
export type DocumentTypeUpdate = Partial<DocumentTypeInsert>;

export type StoreCategoryRow = Database['public']['Tables']['store_categories']['Row'] & {
  store_count?: number;
};
export type StoreCategoryInsert = Omit<Database['public']['Tables']['store_categories']['Insert'], 'id' | 'created_at'>;
export type StoreCategoryUpdate = Partial<StoreCategoryInsert>;

/** Un ajuste del mínimo de compra: las filas de `pricing_settings_history` con `change_type = 'order_min_price'`. */
export type OrderMinPriceHistoryRow = {
  id: string;
  min_price: number;
  /** Peso mínimo en kg; `null` es «sin peso mínimo». */
  min_weight_kg: number | null;
  notes: string | null;
  changed_by: string | null;
  created_at: string;
  profiles?: { full_name: string } | null;
};
export type OrderMinPriceHistoryInsert = Pick<OrderMinPriceHistoryRow, 'min_price' | 'min_weight_kg' | 'notes'>;

export type PricingSettingsRow = Database['public']['Tables']['pricing_settings_history']['Row'] & {
  profiles?: { full_name: string } | null;
};
export type PricingSettingsInsert = Omit<
  Database['public']['Tables']['pricing_settings_history']['Insert'],
  'id' | 'created_at' | 'changed_by' | 'order_min_price' | 'order_min_weight_kg' | 'change_type'
>;

/** Resultado de crear/verificar en Siigo los productos de servicio. */
export interface EnsureSiigoProductResult {
  code: string;
  name: string;
  status: 'created' | 'already_exists' | 'error';
  error?: string;
}

// El slug lo genera el servidor a partir del nombre, así que no entra en el formulario.
export type PersonTypeRow = Database['public']['Tables']['person_types']['Row'];
export type PersonTypeInsert = Omit<
  Database['public']['Tables']['person_types']['Insert'],
  'id' | 'created_at' | 'updated_at' | 'slug'
>;
export type PersonTypeUpdate = Partial<PersonTypeInsert>;

/** `person_type_ids` es la tabla puente aplanada: a qué personas aplica. */
export type IdentificationTypeRow = Database['public']['Tables']['identification_types']['Row'] & {
  person_type_ids?: string[];
};
export type IdentificationTypeInsert = Omit<
  Database['public']['Tables']['identification_types']['Insert'],
  'id' | 'created_at' | 'updated_at' | 'slug'
> & { person_type_ids?: string[] };
export type IdentificationTypeUpdate = Partial<IdentificationTypeInsert>;
