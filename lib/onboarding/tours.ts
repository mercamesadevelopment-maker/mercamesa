import type { RoleKey } from '@/lib/auth/roles';

/**
 * Los recorridos guiados: uno de bienvenida por rol y uno por módulo del menú.
 *
 * Cada paso señala un elemento de la pantalla con `data-tour="<objetivo>"`. Sin
 * objetivo, o si el elemento no está a la vista (el menú cerrado en el celular),
 * el paso sale centrado: un recorrido nunca se rompe porque falte algo.
 *
 * Solo comprador (minorista y mayorista) y comercio. Lo visto queda en
 * `profiles.onboarding_seen`, con la `clave` de cada recorrido.
 */

export type RolRecorrido = 'comprador' | 'comercio';

export interface PasoRecorrido {
  /** El valor de `data-tour` del elemento a señalar. */
  objetivo?: string;
  titulo: string;
  texto: string;
}

export interface Recorrido {
  clave: string;
  rol: RolRecorrido;
  /** La ruta del módulo; `null` en la bienvenida, que sale en cualquier pantalla. */
  ruta: string | null;
  pasos: PasoRecorrido[];
}

export function rolDeRecorrido(role: RoleKey | string | null | undefined): RolRecorrido | null {
  if (role === 'retail' || role === 'wholesale') return 'comprador';
  if (role === 'provider') return 'comercio';
  return null;
}

const PASO_AYUDA: PasoRecorrido = {
  objetivo: 'ayuda',
  titulo: '¿Lo quieres ver otra vez?',
  texto: 'Con este botón repites la guía de la pantalla en la que estés, cuando quieras.',
};

export const RECORRIDOS: Recorrido[] = [
  // ------------------------------------------------------------- comprador
  {
    clave: 'comprador.bienvenida',
    rol: 'comprador',
    ruta: null,
    pasos: [
      {
        titulo: '¡Bienvenido a MercaMesa!',
        texto: 'Compra en las plazas de mercado de tu ciudad, a los comerciantes de siempre, y recibe en tu casa. Te mostramos lo básico en un minuto.',
      },
      {
        objetivo: 'menu',
        titulo: 'El menú',
        texto: 'Desde aquí vas a las plazas, los comercios, los productos, las promociones y tus órdenes.',
      },
      {
        objetivo: 'canasta',
        titulo: 'Tu canasta',
        texto: 'Lo que agregues queda aquí. Cuando estés listo, la abres y pagas.',
      },
      {
        objetivo: 'perfil',
        titulo: 'Tu cuenta',
        texto: 'Tus direcciones, listas de compras, saldo a favor y datos están en tu perfil.',
      },
      {
        objetivo: 'carolina',
        titulo: 'Carolina te ayuda',
        texto: 'Escríbele a Carolina desde la web: busca productos, te cuenta precios y te dice en qué va tu pedido.',
      },
      PASO_AYUDA,
    ],
  },
  {
    clave: 'comprador.plazas',
    rol: 'comprador',
    ruta: '/marketplaces',
    pasos: [
      {
        objetivo: 'buscar-productos',
        titulo: 'Busca lo que necesitas',
        texto: 'Escribe un producto y lo ves de una vez, de todos los comercios. Si te equivocas al escribir, igual te mostramos lo más parecido.',
      },
      {
        objetivo: 'ofertas',
        titulo: 'Ofertas del día',
        texto: 'Los descuentos de los comercios, por tiempo limitado.',
      },
      {
        objetivo: 'plazas',
        titulo: 'Las plazas',
        texto: 'Entra a una plaza para ver sus comercios y comprar en ellos.',
      },
    ],
  },
  {
    clave: 'comprador.comercios',
    rol: 'comprador',
    ruta: '/stores',
    pasos: [
      {
        objetivo: 'comercios-buscar',
        titulo: 'Encuentra tu comercio',
        texto: 'Busca por nombre o especialidad, y filtra por plaza, por tipo de venta o por categoría.',
      },
      {
        titulo: 'Compra en varios',
        texto: 'Puedes juntar en un pedido comercios de una misma plaza: te llega con un solo domiciliario.',
      },
    ],
  },
  {
    clave: 'comprador.productos',
    rol: 'comprador',
    ruta: '/products',
    pasos: [
      {
        objetivo: 'productos-buscar',
        titulo: 'Todos los productos',
        texto: 'Busca, pon un rango de precio y ordena como prefieras.',
      },
      {
        objetivo: 'productos-categorias',
        titulo: 'Por categoría',
        texto: 'Elige una categoría para ver solo eso: frutas, verduras, carnes…',
      },
    ],
  },
  {
    clave: 'comprador.promociones',
    rol: 'comprador',
    ruta: '/promotions',
    pasos: [
      {
        objetivo: 'promociones-buscar',
        titulo: 'Promociones',
        texto: 'Todas las ofertas vigentes de los comercios. Cada una dice hasta cuándo va y cuántas unidades puedes llevar.',
      },
    ],
  },
  {
    clave: 'comprador.ordenes',
    rol: 'comprador',
    ruta: '/orders',
    pasos: [
      {
        objetivo: 'ordenes-filtros',
        titulo: 'Tus órdenes',
        texto: 'Aquí sigues cada pedido en tiempo real. Filtra por comercio o por estado.',
      },
      {
        titulo: 'Ver el detalle',
        texto: 'Toca un pedido para ver en qué va, qué compraste y la factura. Si algo salió mal, desde ahí reportas el problema.',
      },
      {
        objetivo: 'ordenes-pqrs',
        titulo: 'Tus casos',
        texto: 'Aquí ves las PQRSF que ya radicaste y su respuesta.',
      },
    ],
  },
  {
    clave: 'comprador.pqrs',
    rol: 'comprador',
    ruta: '/pqrs',
    pasos: [
      {
        objetivo: 'pqrs-radicar',
        titulo: 'Peticiones, quejas y felicitaciones',
        texto: 'Radica un caso y te respondemos aquí y por correo. Si es de un pedido, adjunta fotos para resolverlo más rápido.',
      },
    ],
  },
  {
    clave: 'comprador.perfil',
    rol: 'comprador',
    ruta: '/profile',
    pasos: [
      {
        objetivo: 'perfil-pestanas',
        titulo: 'Tu perfil',
        texto: 'Tus direcciones de entrega, tus listas de compras para repetir el mercado, tu saldo a favor y tus favoritos.',
      },
      {
        titulo: 'Tu WhatsApp',
        texto: 'En «Mi cuenta» verificas tu teléfono para recibir los avisos del pedido y hablar con Carolina por WhatsApp.',
      },
    ],
  },

  // -------------------------------------------------------------- comercio
  {
    clave: 'comercio.bienvenida',
    rol: 'comercio',
    ruta: null,
    pasos: [
      {
        titulo: '¡Bienvenido a MercaMesa!',
        texto: 'Desde aquí recibes los pedidos de tus clientes, manejas tus productos y ves lo que vendes. Te mostramos lo básico en un minuto.',
      },
      {
        objetivo: 'menu',
        titulo: 'El menú',
        texto: 'Órdenes, productos, ventas en el local, historial, PQRSF y los datos de tu comercio.',
      },
      {
        objetivo: 'campana',
        titulo: 'Avisos',
        texto: 'La campana te avisa de cada pedido nuevo y de lo que necesita tu atención.',
      },
      {
        objetivo: 'carolina',
        titulo: 'Carolina te ayuda',
        texto: 'Escríbele a Carolina desde la web: te cambia precios y te cuenta tu inventario, tus pedidos y tus pagos.',
      },
      PASO_AYUDA,
    ],
  },
  {
    clave: 'comercio.inicio',
    rol: 'comercio',
    ruta: '/seller/dashboard',
    pasos: [
      {
        objetivo: 'selector-comercio',
        titulo: 'Tu comercio',
        texto: 'Si manejas más de un comercio, aquí cambias de uno a otro.',
      },
      {
        objetivo: 'venta-rapida',
        titulo: 'Venta rápida en local',
        texto: 'Registra lo que vendes en el puesto: descuenta el inventario y suma a tus ventas del día.',
      },
      {
        objetivo: 'metricas',
        titulo: 'Tus números',
        texto: 'Ingresos de hoy y del mes, pedidos por atender y productos activos.',
      },
    ],
  },
  {
    clave: 'comercio.ordenes',
    rol: 'comercio',
    ruta: '/seller/orders',
    pasos: [
      {
        objetivo: 'ordenes-estados',
        titulo: 'Tus pedidos',
        texto: 'Filtra por estado. Cada pedido avanza: Empacando → Listo Recogida → En Camino → Entregado.',
      },
      {
        titulo: 'Listo para recoger',
        texto: 'Cuando el pedido esté empacado, márcalo «Listo Recogida». Si nadie de la plaza lo recibe, te pedimos una foto del paquete.',
      },
    ],
  },
  {
    clave: 'comercio.productos',
    rol: 'comercio',
    ruta: '/seller/products',
    pasos: [
      {
        titulo: 'Tus productos',
        texto: 'Edita precio, inventario y mínimo como en una hoja de cálculo: escribe sobre la celda y pulsa Guardar.',
      },
      {
        objetivo: 'productos-excel',
        titulo: 'Con Excel',
        texto: 'Descarga todos tus productos, cámbialos en Excel y vuelve a subirlos. Antes de guardar ves qué cambió.',
      },
      {
        titulo: 'Historial de precios',
        texto: 'Cada cambio de precio queda guardado y puedes revertir el último.',
      },
    ],
  },
  {
    clave: 'comercio.historial',
    rol: 'comercio',
    ruta: '/seller/sales-history',
    pasos: [
      {
        objetivo: 'historial-ventas',
        titulo: 'Historial de ventas',
        texto: 'Todas tus ventas, en el local y por la app. Toca una para ver su detalle.',
      },
    ],
  },
  {
    clave: 'comercio.ventas-local',
    rol: 'comercio',
    ruta: '/seller/sales',
    pasos: [
      {
        objetivo: 'ventas-nueva',
        titulo: 'Ventas en sitio',
        texto: 'Registra una venta de mostrador: busca los productos, pon la cantidad y confirma.',
      },
    ],
  },
  {
    clave: 'comercio.ofertas',
    rol: 'comercio',
    ruta: '/seller/sales/offers',
    pasos: [
      {
        objetivo: 'ofertas-crear',
        titulo: 'Ofertas',
        texto: 'Crea un descuento con fecha de inicio y fin, y si quieres un máximo por pedido. Sale en «Ofertas del día».',
      },
    ],
  },
  {
    clave: 'comercio.ajustes',
    rol: 'comercio',
    ruta: '/seller/settings',
    pasos: [
      {
        objetivo: 'ajustes-pestanas',
        titulo: 'Mi comercio',
        texto: 'Los datos de tu comercio, el horario y los festivos, tus domicilios, la cuenta donde te pagamos y tus documentos.',
      },
    ],
  },
  {
    clave: 'comercio.pqrs',
    rol: 'comercio',
    ruta: '/seller/pqrs',
    pasos: [
      {
        objetivo: 'pqrs-radicar',
        titulo: 'PQRSF',
        texto: 'Los casos que abren tus clientes sobre tus pedidos, y los tuyos con MercaMesa. Respóndelos desde aquí.',
      },
    ],
  },
];

const CLAVES = new Set(RECORRIDOS.map((r) => r.clave));

export function claveValida(clave: unknown): clave is string {
  return typeof clave === 'string' && CLAVES.has(clave);
}

function sinBarraFinal(ruta: string): string {
  return ruta.length > 1 ? ruta.replace(/\/+$/, '') : ruta;
}

export function bienvenidaDe(rol: RolRecorrido): Recorrido {
  return RECORRIDOS.find((r) => r.rol === rol && r.ruta === null)!;
}

/** El recorrido del módulo de esa pantalla (la ruta exacta), o null. */
export function recorridoDeRuta(ruta: string, rol: RolRecorrido): Recorrido | null {
  const limpia = sinBarraFinal(ruta);
  return RECORRIDOS.find((r) => r.rol === rol && r.ruta === limpia) ?? null;
}

/** El que toca mostrar al entrar a esa pantalla: primero la bienvenida, luego el del módulo. */
export function recorridoPendiente(ruta: string, rol: RolRecorrido, vistos: readonly string[]): Recorrido | null {
  const bienvenida = bienvenidaDe(rol);
  if (!vistos.includes(bienvenida.clave)) return bienvenida;
  const modulo = recorridoDeRuta(ruta, rol);
  return modulo && !vistos.includes(modulo.clave) ? modulo : null;
}

/** El que repite el botón «?»: el del módulo, o la bienvenida si la pantalla no tiene. */
export function recorridoParaRepetir(ruta: string, rol: RolRecorrido): Recorrido {
  return recorridoDeRuta(ruta, rol) ?? bienvenidaDe(rol);
}

/** Agrega una clave a lo visto, sin repetir. */
export function marcarVisto(vistos: readonly string[], clave: string): string[] {
  return vistos.includes(clave) ? [...vistos] : [...vistos, clave];
}
