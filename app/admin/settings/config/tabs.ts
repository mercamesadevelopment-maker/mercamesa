import type React from 'react';
import {
  FolderTree, Scale, LayoutGrid, FileCheck, Store, Users, IdCard, Percent, Gavel, LifeBuoy, Power, MapPinned,
  ListChecks,
} from 'lucide-react';

/** Las pestañas de Parametrización. Las claves son las de `?tab=`: no se cambian. */
export type TabKey =
  | 'categories'
  | 'units'
  | 'store_categories'
  | 'store_groups'
  | 'documents'
  | 'identification'
  | 'order_rules'
  | 'pricing'
  | 'address_change'
  | 'pqrs'
  | 'modules'
  | 'legal'
  | 'platform';

export interface SettingsTab {
  key: TabKey;
  label: string;
  icon: React.ElementType;
  description: string;
  soloSuperadmin?: boolean;
}

export interface SettingsGroup {
  label: string;
  tabs: SettingsTab[];
}

export const SETTINGS_GROUPS: SettingsGroup[] = [
  {
    label: 'Catálogo',
    tabs: [
      {
        key: 'categories',
        label: 'Categorías del producto',
        icon: FolderTree,
        description: 'Catálogo de categorías y subcategorías de productos.',
      },
      {
        key: 'units',
        label: 'Unidades de medida',
        icon: Scale,
        description: 'Unidades estándar para comercializar los productos.',
      },
      {
        key: 'store_categories',
        label: 'Categorías de comercio',
        icon: Store,
        description: 'El tipo de negocio de cada comercio (frutería, carnicería, etc.).',
      },
    ],
  },
  {
    label: 'Comercios',
    tabs: [
      {
        key: 'store_groups',
        label: 'Grupos de comercios',
        icon: Users,
        description: 'Comercios de un mismo dueño que comparten los productos del catálogo marcados como exclusivos de su grupo.',
      },
      {
        key: 'documents',
        label: 'Tipos de documento',
        icon: FileCheck,
        description: 'Documentos que se piden para verificar un comercio.',
      },
      {
        key: 'identification',
        label: 'Persona e identificación',
        icon: IdCard,
        description:
          'Tipos de persona y qué identificación admite cada uno (Natural → CC, Jurídica → NIT, Establecimiento de comercio → NIT o RUT).',
      },
    ],
  },
  {
    label: 'Pedidos y cobros',
    tabs: [
      {
        key: 'order_rules',
        label: 'Reglas del pedido',
        icon: ListChecks,
        description: 'El valor mínimo de un pedido y cuántos comercios de una misma plaza caben en él.',
      },
      {
        key: 'pricing',
        label: 'Tarifas y comisiones',
        icon: Percent,
        description:
          'Gastos administrativos y operativos que se le cobran al comprador, y con qué productos de Siigo se facturan (Productos de terceros y Domicilio). El domicilio se cotiza en vivo con el operador logístico.',
      },
      {
        key: 'address_change',
        label: 'Cambio de dirección',
        icon: MapPinned,
        description:
          'Cuántos minutos tiene el comprador, después de pagar, para cambiar la dirección de entrega. Se cierra antes si ya hay un domiciliario asignado.',
      },
      {
        key: 'pqrs',
        label: 'PQRSF',
        icon: LifeBuoy,
        description:
          'Cuánto tiempo tiene el comprador para reclamar por un producto y cuánto el comercio para responder antes de que el caso pase a MercaMesa.',
      },
    ],
  },
  {
    label: 'Plataforma',
    tabs: [
      {
        key: 'modules',
        label: 'Módulos del sistema',
        icon: LayoutGrid,
        description: 'Rutas y módulos disponibles en la plataforma.',
      },
      {
        key: 'legal',
        label: 'Términos y datos',
        icon: Gavel,
        description:
          'Los PDF de los términos y condiciones y de la política de tratamiento de datos. Al publicar una versión nueva se les avisa a todos los usuarios activos y se les vuelve a pedir que la acepten.',
      },
      {
        key: 'platform',
        label: 'Estado de la plataforma',
        icon: Power,
        description:
          'Apagar la plataforma ante mejoras, fraude, un ataque o vacaciones. Mientras está en pausa solo entra el superadmin; los demás ven una pantalla con el mensaje que se deje aquí.',
        soloSuperadmin: true,
      },
    ],
  },
];

/** Claves viejas de `?tab=` que siguen abriendo su pestaña. */
const ALIASES: Partial<Record<string, TabKey>> = { order_min_price: 'order_rules' };

/** La pestaña que pide la URL, si existe; las del superadmin solo si `esSuperadmin`. */
export function tabFromUrl(tab: string | null, esSuperadmin: boolean): TabKey | null {
  if (!tab) return null;
  const key = ALIASES[tab] ?? tab;
  const encontrada = SETTINGS_GROUPS.flatMap((g) => g.tabs).find((t) => t.key === key);
  if (!encontrada || (encontrada.soloSuperadmin && !esSuperadmin)) return null;
  return encontrada.key;
}

/** Los grupos que ve quien entra: sin las pestañas del superadmin si no lo es. */
export function visibleGroups(esSuperadmin: boolean): SettingsGroup[] {
  return SETTINGS_GROUPS.map((g) => ({ ...g, tabs: g.tabs.filter((t) => !t.soloSuperadmin || esSuperadmin) })).filter(
    (g) => g.tabs.length > 0
  );
}
