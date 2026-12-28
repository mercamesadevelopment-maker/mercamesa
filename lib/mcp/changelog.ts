/**
 * Los cambios del MCP de Meteor y de sus avisos, tal como los lee Meteor en la
 * página pública `/mcp/cambios`. Es la única fuente: de acá salen esa página y la
 * versión que responde el servidor (`serverInfo.version` en `app/api/mcp`).
 *
 * Cada PR que cambie lo que Meteor recibe agrega una versión arriba
 * (`.github/workflows/mcp-cambios.yml` no deja fusionar sin eso). La versión:
 *
 * - Primer número: algo que ya funcionaba en Meteor deja de funcionar (un campo
 *   que se quita o se renombra, una entrada que pasa a ser obligatoria, un error
 *   nuevo donde antes había respuesta). Esos cambios van con `rompe: true`.
 * - Segundo número: algo nuevo que no rompe nada (una herramienta, un campo, un
 *   tipo de aviso).
 * - Tercer número: una corrección.
 *
 * `donde` es lo que Meteor reconoce: el nombre de la herramienta, «Avisos»,
 * «Errores» o «Todas las herramientas». No las rutas del código.
 */

export type McpChangeKind = 'nuevo' | 'cambio' | 'corregido' | 'retirado';

export interface McpChange {
  tipo: McpChangeKind;
  donde: string;
  detalle: string;
  /** Una integración que ya funcionaba deja de funcionar si no se ajusta. */
  rompe?: boolean;
}

export interface McpRelease {
  version: string;
  /** `YYYY-MM-DD`, el día en que se fusionó en `development`. */
  fecha: string;
  resumen: string;
  cambios: McpChange[];
}

export const MCP_CHANGE_KIND_LABELS: Record<McpChangeKind, string> = {
  nuevo: 'Nuevo',
  cambio: 'Cambió',
  corregido: 'Corregido',
  retirado: 'Retirado',
};

/** De la más nueva a la más vieja. */
export const MCP_RELEASES: McpRelease[] = [
  {
    version: '3.8.0',
    fecha: '2026-12-24',
    resumen:
      'El comprador puede cancelar su pedido, desde la app o con Carolina (cancelar_pedido); MercaMesa también cancela pedidos sin pagar. El aviso de cancelación dice quién canceló, por qué y cuánto se abonó. «Mis órdenes» pasa a llamarse «Mis pedidos».',
    cambios: [
      {
        tipo: 'nuevo',
        donde: 'cancelar_pedido',
        detalle:
          'El comprador del teléfono cancela su pedido, con las mismas reglas de la app. `codigo` del pedido lo cancela entero; el de una parte (MM-2026-001091-2), solo lo de ese comercio, y el resto sigue. Sin pagar, siempre entero y sin cobro. Pagado, solo mientras la parte siga en «Confirmado» o «Pagado»: desde «Empacando» en adelante, o si ya salió del comercio, responde `NO_PERMITIDO` con qué hacer. Lo pagado queda como saldo a favor, no vuelve a la tarjeta: díselo en el resumen. `motivo` es opcional. Va en dos pasos como las demás que escriben: sin `confirmar` devuelve `resumen` (`alcance`, `se_cancela`, `siguen`, `pagado`, `que_pasa`); con `confirmar: true` y la misma `clave_idempotencia` cancela y responde `abonado_como_saldo` y `pedido_cancelado_completo`. Un reintento después de cancelar responde lo mismo con `repetido: true`.',
      },
      {
        tipo: 'cambio',
        donde: 'modificar_orden',
        detalle:
          'Sigue siendo solo del comercio. A un comprador ya no le dice que el pedido vence solo o que radique un caso: lo manda a cancelar_pedido.',
      },
      {
        tipo: 'nuevo',
        donde: 'Avisos',
        detalle:
          '`parte_estado` con `cancelled` trae `cancelacion`: `quien` (`comercio`, `comprador` o `mercamesa`; `null` si la cancelación es anterior a este cambio), `motivo` (`null` si no lo dio), `saldo_abonado` (lo que se le abonó como saldo a favor por esa cancelación; 0 si no estaba pagado) y `pedido_completo` (con esa cancelación ya no quedó nada en pie). Con `quien` se sabe si al comprador hay que decirle que canceló él mismo o que fue el comercio o MercaMesa.',
      },
      {
        tipo: 'cambio',
        donde: 'Avisos',
        detalle:
          'Cuando se cancela todo un pedido de una vez (uno sin pagar, o «toda la compra» del comprador o de MercaMesa), llega un solo `parte_estado` con `cancelled`, del pedido: `parte: null` y en `cancelacion.saldo_abonado` el total abonado. Antes llegaba uno por comercio. Si se cancela un solo comercio, sigue llegando el aviso de esa parte.',
      },
      {
        tipo: 'nuevo',
        donde: 'estado_pago',
        detalle:
          'Las devoluciones traen un `reason` nuevo, `cancelado_por_comprador`: el comprador canceló su pedido pagado (o lo de un comercio) antes de que el comercio empezara a empacar. Va a saldo a favor. Lo hace en la app, desde «Mis pedidos», o con Carolina por cancelar_pedido.',
      },
      {
        tipo: 'corregido',
        donde: 'estado_pago',
        detalle:
          'La devolución de un producto que el comercio canceló porque no lo tenía venía con `reason: caso` y sin código de caso. Ahora viene con `cancelacion`.',
      },
      {
        tipo: 'cambio',
        donde: 'detalle_pedido, listar_pedidos y Avisos',
        detalle:
          'Un pedido sin pagar ya no solo se vence: también puede quedar `cancelled` porque lo canceló el comprador o MercaMesa. Si después se aprueba un pago de ese pedido, sus partes vuelven a `confirmed`, como pasa con uno vencido. Una parte pagada cancelada por el comprador sale igual que hoy, con `parte_estado` y `cancelled`.',
      },
      {
        tipo: 'cambio',
        donde: 'crear_orden',
        detalle:
          'La pantalla donde se paga se llama ahora «Mis pedidos» (antes «Mis órdenes»). `enlace_pago` no cambia. Si Carolina la nombra, que diga «Mis pedidos».',
      },
    ],
  },
  {
    version: '3.7.1',
    fecha: '2026-12-21',
    resumen: 'El máximo de comercios por pedido ya no es fijo: lo ajusta MercaMesa en Parametrización.',
    cambios: [
      {
        tipo: 'cambio',
        donde: 'reglas_de_compra y crear_orden',
        detalle:
          '`maximo_tiendas_por_pedido` es el valor vigente de Parametrización → Reglas del pedido (hoy 9, entre 1 y 50) y puede cambiar sin aviso. Léelo de `reglas_de_compra` antes de armar un pedido de varios comercios; no lo des por fijo. `crear_orden` rechaza con el mismo tope.',
      },
    ],
  },
  {
    version: '3.7.0',
    fecha: '2026-12-19',
    resumen: 'El comercio puede cancelar un producto del pedido o el pedido entero de un solo comercio; aviso `producto_cancelado`.',
    cambios: [
      {
        tipo: 'nuevo',
        donde: 'Avisos',
        detalle:
          '`producto_cancelado`, al comprador: el comercio no tenía un producto (o no todo lo pedido) y lo canceló. Trae `producto_cancelado` con `productos` (nombre, cantidad, unidad) y `saldo_abonado`; `estado_nuevo` viene vacío. El resto del pedido sigue. Si con eso no quedaba nada, sale en cambio `parte_estado` con `cancelled`.',
      },
      {
        tipo: 'nuevo',
        donde: 'pedidos_del_tendero, detalle_pedido y Avisos',
        detalle:
          'Cada producto trae `cantidad_cancelada`: lo que el comercio canceló porque no lo tenía y ya se le devolvió al comprador como saldo. Lo que se despacha es `cantidad - cantidad_cancelada`.',
      },
      {
        tipo: 'cambio',
        donde: 'modificar_orden',
        detalle:
          '`cancelar_parte` también sirve en un pedido de un solo comercio: cancela el pedido y le abona al comprador todo lo pagado, con domicilio. Si hay un domiciliario pedido sin el paquete, se cancela en Pibox; si ya lo tiene, responde NO_PERMITIDO.',
      },
    ],
  },
  {
    version: '3.6.0',
    fecha: '2026-12-18',
    resumen: 'El comprador puede cambiar la dirección de un pedido ya pagado; lo que sobra del domicilio vuelve como saldo.',
    cambios: [
      {
        tipo: 'nuevo',
        donde: 'estado_pago',
        detalle:
          'Las devoluciones traen un `reason` nuevo, `cambio_direccion`: lo que sobró del domicilio cuando el comprador cambió la dirección a una más barata, o lo que pagó por un cambio que no se pudo hacer porque ya había un domiciliario asignado. Va siempre a saldo a favor y sin `store`. El cambio se hace en la app («Cambiar» junto a «Entrega en», en Mis órdenes), dentro de los minutos que fija MercaMesa después del pago; Carolina no lo hace.',
      },
    ],
  },
  {
    version: '3.5.0',
    fecha: '2026-12-18',
    resumen: 'Chat de Carolina dentro de MercaMesa: el usuario llega identificado y verificado por X-Meteor-Verified-User.',
    cambios: [
      {
        tipo: 'nuevo',
        donde: 'Todas las herramientas',
        detalle:
          'Si la llamada trae `X-Meteor-Verified-User` (el chat web, donde MercaMesa firmó al usuario de la sesión), la persona se identifica por ese id y cuenta como verificada: no hace falta «Verificar por WhatsApp». El `telefono` que mande Carolina no se usa para identificarla; pongan el de `X-Meteor-Contact-Phone`. Sin la cabecera, todo sigue igual que por WhatsApp.',
      },
      {
        tipo: 'nuevo',
        donde: 'identificar_usuario',
        detalle: 'Trae `canal`: `chat_web` (ya verificada, nunca pedir el código) o `whatsapp`.',
      },
      {
        tipo: 'cambio',
        donde: 'verificar_telefono',
        detalle: 'En el chat web responde `verificado: true` con `canal: "chat_web"` sin comprobar ningún código.',
      },
    ],
  },
  {
    version: '3.4.2',
    fecha: '2026-12-17',
    resumen: '`domicilio_recogido`, con el código de entrega, sale aunque Pibox no reporte «Paquete a bordo».',
    cambios: [
      {
        tipo: 'corregido',
        donde: 'Avisos',
        detalle:
          '`domicilio_recogido` sale cuando la reserva de Pibox llega a «Paquete a bordo» o, si ese estado no llega, a «Entregando». Antes salía solo con «Paquete a bordo», y si Pibox lo saltaba el comprador no recibía su código de entrega. Sigue saliendo una sola vez por domicilio.',
      },
    ],
  },
  {
    version: '3.4.1',
    fecha: '2026-12-17',
    resumen: 'Con mensajero de Picap, «En Camino» y «Entregado» los pone Picap, no el comercio.',
    cambios: [
      {
        tipo: 'corregido',
        donde: 'cambiar_estado_subpedido',
        detalle:
          'Si la parte tiene mensajero de Picap vigente, pasarla a `dispatched` (En Camino) o `delivered` (Entregado) responde `NO_PERMITIDO`, ya desde el resumen sin `confirmar`. Esos pasos llegan solos con los avisos de Picap. Marcar «Entregado» antes de tiempo le escondía al comprador su código de entrega, y el mensajero no podía cerrar el domicilio. Con domiciliario propio del comercio, o sin mensajero vigente, sigue igual.',
      },
      {
        tipo: 'corregido',
        donde: 'pedidos_del_tendero',
        detalle: 'Con mensajero de Picap vigente, `siguiente` viene en `null` en «Listo Recogida» y «En Camino»: el paso lo da Picap.',
      },
      {
        tipo: 'corregido',
        donde: 'Avisos',
        detalle:
          'Los avisos que dependen del avance del domicilio (`domicilio_recogido`, `domicilio_en_camino` y la entrega) vuelven a salir a tiempo: algunos cambios de estado de Picap se descartaban como atrasados y el pedido avanzaba solo con la revisión cada 10 minutos.',
      },
    ],
  },
  {
    version: '3.4.0',
    fecha: '2026-12-17',
    resumen: 'El tiempo estimado del domicilio: antes de pedir y mientras llega.',
    cambios: [
      {
        tipo: 'nuevo',
        donde: 'consultar_cobertura',
        detalle:
          'Cada punto trae `minutos_estimados`: el recorrido aproximado del domicilio desde que el pedido sale del comercio, según Pibox (no cuenta la preparación ni buscar conductor). `null` si Pibox no lo dio o el domicilio lo lleva el comercio.',
      },
      {
        tipo: 'nuevo',
        donde: 'crear_pedido',
        detalle:
          'El resumen antes de confirmar trae `domicilio_minutos_estimados`, con el mismo significado. La tarifa no cambia.',
      },
      {
        tipo: 'nuevo',
        donde: 'detalle_pedido',
        detalle:
          '`domicilio` trae `minutos_estimados` (el recorrido que estimó Pibox al pedir el mensajero) y `llega_hacia`: la hora aproximada de llegada en ISO, solo cuando el conductor ya recogió el paquete; antes es `null`. Los pedidos con el mensajero pedido antes de esta versión vienen con los dos en `null`.',
      },
      {
        tipo: 'nuevo',
        donde: 'Avisos',
        detalle:
          '`domicilio_en_camino` y `domicilio_recogido` traen `domicilio.minutos_estimados` y `domicilio.llega_hacia`, iguales a los de detalle_pedido. Son aproximados: no se dicen como promesa.',
      },
    ],
  },
  {
    version: '3.3.0',
    fecha: '2026-12-15',
    resumen: 'Una razón nueva de lo retenido al comercio: la llave Bre-B sin inscribir en el banco.',
    cambios: [
      {
        tipo: 'nuevo',
        donde: 'liquidacion_del_tendero',
        detalle:
          '`retenido[].razon` puede ser `llave_sin_inscribir`: el comercio cobra por llave Bre-B y BBVA todavía no la inscribió como beneficiario. Sus pedidos, y su pago de prueba, esperan hasta que MercaMesa la inscriba; la `explicacion` lo dice. Una llave nueva solo puede ser de celular o de cédula, en números.',
      },
    ],
  },
  {
    version: '3.2.0',
    fecha: '2026-12-11',
    resumen: 'La liquidación del comercio puede retener pedidos porque su cuenta todavía no recibe el pago de prueba.',
    cambios: [
      {
        tipo: 'nuevo',
        donde: 'liquidacion_del_tendero',
        detalle:
          '`retenido` puede traer la razón `sin_prueba_de_pago`: antes del primer pago, MercaMesa le envía a la cuenta un pago pequeño de prueba, y hasta confirmarlo no le paga los pedidos. La `explicacion` lo dice. No hay aviso nuevo: el comercio se entera en la app.',
      },
    ],
  },
  {
    version: '3.1.0',
    fecha: '2026-12-11',
    resumen:
      'Avisos de traspaso, novedad, salida de bahía, entrega registrada y pago al comercio; historial de precios para el comerciante; «pagado» en la liquidación es lo que MercaMesa confirmó.',
    cambios: [
      {
        tipo: 'nuevo',
        donde: 'Avisos',
        detalle:
          '`traspaso_registrado` (F13): un paquete cambió de manos. `traspaso.momento` es `recogida` (el patinador lo recogió en el comercio; va al comercio y al patinador) o `recepcion_bahia` (logística lo recibió; va a quien lo llevó, patinador o comercio, y a logística). `traspaso.entrega` y `traspaso.recibe` traen `rol` y `nombre`. Línea de tenderos.',
      },
      {
        tipo: 'nuevo',
        donde: 'Avisos',
        detalle:
          '`novedad_traspaso` (F6): logística recibió la parte en mal estado. Va al comprador (línea de compradores) y al comercio, al patinador y a logística (línea de tenderos). `novedad.observacion` trae lo que anotó logística, solo para el equipo: al comprador le llega `null`.',
      },
      {
        tipo: 'nuevo',
        donde: 'Avisos',
        detalle:
          '`salida_bahia` (F14): logística le entregó el pedido al domiciliario. Va a quien lo despachó. `salida` trae `tiendas`, `conductor` y `placa`, sin códigos. Al domiciliario no se le envía: no tiene cuenta en MercaMesa.',
      },
      {
        tipo: 'nuevo',
        donde: 'Avisos',
        detalle:
          '`entrega_registrada` (F15): la parte quedó entregada. Va al equipo de su comercio, uno por parte, también en un pedido de varios comercios. Al comprador la entrega le sigue llegando como `parte_estado`.',
      },
      {
        tipo: 'nuevo',
        donde: 'Avisos',
        detalle:
          '`pago_al_comercio`: MercaMesa marcó como pagadas órdenes de una dispersión. Va al equipo del comercio, un aviso por cada vez que se marca. Trae `liquidacion` (`consecutivo`, `fecha`), `tienda`, `ordenes` y `descuentos` (`codigo`, `valor`) y `total_pagado`. No es de un pedido: no trae `pedido`. Sin datos bancarios.',
      },
      {
        tipo: 'nuevo',
        donde: 'historial_de_precios',
        detalle:
          'Los cambios de precio y precio mayorista del comercio, del más nuevo al más viejo: `producto`, `codigo`, `campo`, `antes`, `despues`, `quien`, `origen` (panel, tabla, whatsapp, reversion o sistema) y `fecha`. Con `producto` (id o código), solo ese. Por defecto los últimos 30 días.',
      },
      {
        tipo: 'cambio',
        donde: 'liquidacion_del_tendero',
        detalle:
          '`pagado` es lo que MercaMesa ya marcó como pagado por el banco, con la fecha en que lo marcó; antes era todo lo de una liquidación aprobada. Campo nuevo `en_proceso` (`pedidos`, `valor`): lo aprobado que el banco todavía no confirma.',
      },
    ],
  },
  {
    version: '3.0.1',
    fecha: '2026-12-10',
    resumen:
      'La cantidad mínima de un producto también sale del «mínimo mayorista» que el comercio pone en su tabla, y un pedido con productos de mínimo propio no pide el valor mínimo de MercaMesa.',
    cambios: [
      {
        tipo: 'corregido',
        donde: 'buscar_productos y detalle_producto',
        detalle:
          '`cantidad_minima` es el mayor entre la cantidad mínima por pedido y el mínimo mayorista del producto. Antes ignoraba el mínimo mayorista, que es donde el comercio lo escribe.',
      },
      {
        tipo: 'cambio',
        donde: 'crear_orden y reglas_de_compra',
        detalle:
          'Si el pedido tiene algún producto con `cantidad_minima`, no tiene que llegar a `minimo_de_compra`: basta con que cada producto llegue a su cantidad mínima. `regla_del_minimo` lo dice.',
      },
    ],
  },
  {
    version: '3.0.0',
    fecha: '2026-12-08',
    resumen:
      'El pedido mínimo pasa a ser por producto («se vende desde 20 kg» de cada uno). Se retira el mínimo por comercio de la 2.13.0.',
    cambios: [
      {
        tipo: 'nuevo',
        donde: 'buscar_productos y detalle_producto',
        detalle:
          'Campo `cantidad_minima`: la cantidad mínima por pedido de ese producto, en su `unidad` (por ejemplo 20 con `kg`: se vende desde 20 kg). `null` es sin mínimo. Menos de eso no entra al pedido.',
      },
      {
        tipo: 'cambio',
        donde: 'crear_orden',
        detalle:
          'Si un producto no llega a su `cantidad_minima`, responde `DATOS_INVALIDOS` y `message` dice cuál, por ejemplo «Yuca de Guarapazo se vende desde 20 kg (llevas 5 kg).». El valor mínimo de MercaMesa (`minimo_de_compra`) vuelve a medirse sobre todo el pedido, no comercio por comercio.',
      },
      {
        tipo: 'retirado',
        donde: 'reglas_de_compra',
        detalle:
          'Se retiran `peso_minimo_kg`, la entrada `tienda_ids` y `minimos_por_comercio`: los comercios ya no tienen un mínimo propio de valor ni de peso. Si se manda `tienda_ids`, se ignora. `regla_del_minimo` sigue y ahora explica el mínimo por producto.',
        rompe: true,
      },
    ],
  },
  {
    version: '2.13.0',
    fecha: '2026-12-08',
    resumen: 'Pedido mínimo por comercio, en valor y en peso.',
    cambios: [
      {
        tipo: 'nuevo',
        donde: 'reglas_de_compra',
        detalle:
          '`peso_minimo_kg`: el peso mínimo de MercaMesa (solo cuentan los productos por kg o lb), o `null`. `regla_del_minimo`: cómo se cumple, para contárselo al usuario. `minimo_de_compra` y `peso_minimo_kg` son los de MercaMesa: cada comercio puede tener los suyos.',
      },
      {
        tipo: 'nuevo',
        donde: 'reglas_de_compra',
        detalle:
          'Entrada opcional `tienda_ids` (hasta 20, los `tienda_id` de buscar_productos). Con ella responde también `minimos_por_comercio`: por cada comercio activo, `tienda_id`, `tienda`, `minimo_de_compra` (pesos) y `peso_minimo_kg`, ya resueltos (el del comercio o, si no tiene, el de MercaMesa; `null` es sin mínimo), y `origen_minimo` / `origen_peso` (`comercio` o `mercamesa`).',
      },
      {
        tipo: 'cambio',
        donde: 'crear_orden',
        detalle:
          'El pedido mínimo se cumple comercio por comercio: la parte de cada comercio tiene que alcanzar su valor y su peso mínimos (los del comercio o, si no tiene, los de MercaMesa). Antes se medía el valor sobre todo el pedido. Si a un comercio le falta, responde `DATOS_INVALIDOS` y `message` dice a qué comercio y cuánto le falta, por ejemplo «A Carnes La 70 le faltan $5.000 y 1,5 kg para su pedido mínimo ($20.000 · 2 kg).».',
      },
      {
        tipo: 'corregido',
        donde: 'crear_orden',
        detalle:
          'Repetir `crear_orden` con el mismo carrito y `usar_saldo` ya no pierde el saldo a favor: si el primer intento ya lo apartó, se reutiliza ese pedido con su saldo. Antes se creaba otro pedido sin saldo y el pago cobraba el total.',
      },
    ],
  },
  {
    version: '2.12.0',
    fecha: '2026-12-08',
    resumen: 'Pausa de la plataforma: mientras MercaMesa está apagada, Carolina tampoco opera.',
    cambios: [
      {
        tipo: 'nuevo',
        donde: 'Errores',
        detalle:
          'Código `PLATAFORMA_EN_PAUSA`. Lo devuelve cualquier herramienta mientras MercaMesa está en pausa (mejoras, vacaciones o un evento de seguridad), sin consultar ni escribir nada. `message` trae lo que se le puede decir al usuario, con el mensaje que dejó MercaMesa. Cuando la plataforma vuelve, las herramientas responden como siempre: no hay que hacer nada para reactivarlas.',
      },
      {
        tipo: 'cambio',
        donde: 'Avisos',
        detalle:
          'Siguen saliendo durante la pausa: los pagos que ya ocurrieron y los mensajeros que ya iban en camino se siguen registrando.',
      },
    ],
  },
  {
    version: '2.11.0',
    fecha: '2026-12-05',
    resumen: 'Comercios con domiciliario propio: sin Pibox, con su propio valor de domicilio y solo en su ciudad.',
    cambios: [
      {
        tipo: 'nuevo',
        donde: 'consultar_cobertura',
        detalle:
          'Cada punto trae `entrega`: `pibox` o `comercio` (lo lleva el domiciliario propio del comercio). Con `comercio`, `domicilio` es el valor que fijó el comercio y `domicilio_se_paga` dice si va `con_el_pedido` o `al_recibir` (se le paga al comercio en la puerta y no entra al total). Un comercio con domiciliario propio solo aparece si la dirección es de su ciudad.',
      },
      {
        tipo: 'nuevo',
        donde: 'detalle_pedido',
        detalle:
          'Campo `entrega` (`pibox` o `comercio`). Con `comercio`, `valores` trae `domicilio_del_comercio` y `domicilio_se_paga`; `domicilio` queda con lo de MercaMesa (gastos administrativos y operativos).',
      },
      {
        tipo: 'cambio',
        donde: 'crear_orden y cambiar_estado_subpedido',
        detalle:
          'Un pedido de un comercio con domiciliario propio no pide mensajero: pasa de `packing` a `dispatched` (sin `at_collection`) y `pide_mensajero` es `false`. Si la dirección es de otra ciudad, crear el pedido responde `DATOS_INVALIDOS` con el motivo. Ese comercio nunca va en un pedido con otros.',
      },
      {
        tipo: 'cambio',
        donde: 'liquidacion_del_tendero',
        detalle:
          'Si el comercio entrega con su propio domiciliario y el comprador pagó el domicilio con el pedido, ese domicilio entra completo en lo vendido y en la liquidación, sin comisión.',
      },
    ],
  },
  {
    version: '2.10.0',
    fecha: '2026-12-03',
    resumen: 'Las herramientas dicen comercio y comerciante en vez de tienda y tendero.',
    cambios: [
      {
        tipo: 'cambio',
        donde: 'Textos de las herramientas y respuestas',
        detalle:
          'Se dice comercio y comerciante donde antes decía tienda y tendero, en las descripciones y en los mensajes. No cambia ningún nombre de herramienta, campo ni valor (`tienda`, `tendero`, `pedidos_del_tendero`, `pedido_nuevo_tienda` siguen igual).',
      },
      {
        tipo: 'cambio',
        donde: 'consultar_cobertura: el texto del horario',
        detalle:
          'El horario de cada comercio dice «Abierto» y «Cerrado» (antes «Abierta» y «Cerrada»): «Cerrado por festivo · abre mañana a las 08:00». El campo `abierta` sigue igual.',
      },
    ],
  },
  {
    version: '2.9.0',
    fecha: '2026-12-03',
    resumen: 'Las tiendas tienen horario de festivos, y si están abiertas se calcula con él.',
    cambios: [
      {
        tipo: 'cambio',
        donde: 'consultar_cobertura',
        detalle:
          'En un festivo de Colombia, `abierta` y el texto del horario de cada tienda salen de su horario de festivos (cerrada o un horario especial), si lo tiene. El texto lo dice: «Cerrada por festivo · abre mañana a las 08:00», «Abierta · horario de festivo, cierra a las 14:00» o «abre mañana (festivo) a las 09:00». Una tienda sin horario de festivos sigue igual que antes. No cambia ningún campo.',
      },
    ],
  },
  {
    version: '2.8.0',
    fecha: '2026-12-02',
    resumen: 'La tienda se entera sola de un pedido nuevo: un aviso por persona de su equipo cuando se aprueba el pago.',
    cambios: [
      {
        tipo: 'nuevo',
        donde: 'Avisos',
        detalle:
          'Tipo `pedido_nuevo_tienda`, por la línea `tenderos` y con `destinatario.rol` `tendero`. Sale del mismo pago aprobado que `pedido_confirmado` (mismo `seq`): uno por cada persona del equipo de cada tienda del pedido con teléfono verificado y avisos encendidos, con `id` propio por persona. Trae `pedido.codigo` y `parte`: `codigo`, `tienda`, `barrio` (solo el barrio del comprador: ni nombre, ni contacto, ni dirección), `refrigerado`, `varias_tiendas`, `notas_del_comprador`, `notas_de_empaque` (casi siempre `null`: el tendero las escribe después), `productos` de esa tienda (`nombre`, `cantidad`, `unidad`, `precio_unitario`, `total`) y `total` de la parte. No sale para una parte cancelada o devuelta cuando se consulta, ni para una venta de mostrador. Sin códigos.',
      },
      {
        tipo: 'nuevo',
        donde: 'pedidos_del_tendero',
        detalle: 'Cada producto trae `precio_unitario`.',
      },
    ],
  },
  {
    version: '2.7.0',
    fecha: '2026-11-20',
    resumen: 'El tendero ve todo su inventario y cambia precios por id o por código; las fotos de un caso llegan con el enlace de Meteor.',
    cambios: [
      {
        tipo: 'nuevo',
        donde: 'inventario_del_tendero',
        detalle:
          'Los productos de la tienda del tendero, también los no publicados, sin precio o sin existencias, con `texto`, `filtro` (`todos`, `sin_publicar`, `sin_precio`, `sin_stock`) y `pagina` (20 por página). Cada uno trae `id`, `codigo`, nombre, categoría, unidad, precios, existencias, `publicado` y `falta_precio`. Los productos exclusivos de un grupo de tiendas llegan sin publicar y en $0: salen con `filtro: "sin_precio"`.',
      },
      {
        tipo: 'cambio',
        donde: 'actualizar_precio',
        detalle:
          'Cada producto va por su `id` o por su `codigo`, uno de los dos. La respuesta trae los dos. Un mismo producto dos veces responde DATOS_INVALIDOS.',
      },
      {
        tipo: 'nuevo',
        donde: 'buscar_productos y detalle_producto',
        detalle: 'Cada producto trae `codigo`, el de su tienda.',
      },
      {
        tipo: 'cambio',
        donde: 'registrar_caso y agregar_a_caso',
        detalle:
          'Las `fotos` pueden ser el enlace permanente de Meteor: se sigue su redirección (hasta dos saltos, cada uno https y de un dominio autorizado) y la foto se descarga en ese momento. El tipo (JPG, PNG o WebP) se toma del Content-Type de la respuesta, no de la URL. Dominios autorizados en staging: api.met.meteor.com.co y cxabyznqncjjnxaerssj.supabase.co.',
      },
    ],
  },
  {
    version: '2.6.1',
    fecha: '2026-11-19',
    resumen: 'Dos correcciones de seguridad en las herramientas que escriben.',
    cambios: [
      {
        tipo: 'corregido',
        donde: 'crear_orden',
        detalle:
          'Solo acepta productos publicados de tiendas activas, los mismos que muestra buscar_productos. Uno que no lo está responde DATOS_INVALIDOS con «ya no están disponibles».',
      },
      {
        tipo: 'corregido',
        donde: 'agregar_a_caso',
        detalle:
          'Un reintento con la misma clave_idempotencia solo cuenta como repetido en el mismo caso. Con el código de otro caso, la respuesta es la de siempre: NO_EXISTE si no es de la persona.',
      },
    ],
  },
  {
    version: '2.6.0',
    fecha: '2026-11-19',
    resumen:
      'Carolina escribe: crea pedidos (el pago sigue en la app), y el tendero avanza sus pedidos, cancela su parte y cambia precios y existencias. Todo pide confirmar.',
    cambios: [
      {
        tipo: 'nuevo',
        donde: 'Herramientas que escriben',
        detalle:
          'crear_orden, modificar_orden, cambiar_estado_subpedido y actualizar_precio se llaman dos veces: sin `confirmar` devuelven `resumen` sin escribir nada; con `confirmar: true` y la misma `clave_idempotencia` escriben. Hay que mostrarle el resumen a la persona y esperar su sí. Lo que hacen queda en el historial como «Por WhatsApp (Carolina)».',
      },
      {
        tipo: 'nuevo',
        donde: 'crear_orden',
        detalle:
          'Con `productos` (`id` de buscar_productos y `cantidad`), `direccion_id`, `notas` y `usar_saldo`. El resumen trae productos con su precio, `productos_de_terceros`, `domicilio`, `total` y `saldo_a_favor_disponible`. Al confirmar devuelve `pedido` (`codigo`, `total`, `pago`), `enlace_pago` (Mis órdenes, donde se paga con «Pagar») y `que_sigue`. Carolina no cobra: el pedido queda pendiente de pago, salvo que el saldo a favor lo cubra. Aplican las reglas de reglas_de_compra; si no se cumplen, `DATOS_INVALIDOS` con el motivo.',
      },
      {
        tipo: 'nuevo',
        donde: 'modificar_orden',
        detalle:
          '`accion: cancelar_parte`: la tienda cancela su parte de un pedido de varias tiendas (`parte`, `motivo`); al comprador se le abona como saldo a favor. El comprador no puede cambiar ni cancelar un pedido: responde `NO_PERMITIDO` con qué hacer (caso si ya pagó; si no, el pedido vence solo).',
      },
      {
        tipo: 'nuevo',
        donde: 'cambiar_estado_subpedido',
        detalle:
          'Avanza la parte de su tienda un paso (`estado`: confirmed, packing, at_collection, dispatched, delivered), como el botón del panel. Al pasar a at_collection pide el mensajero (`domicilio` dice qué pasó). En un pedido de varias tiendas, después de «Listo Recogida» no avanza la tienda.',
      },
      {
        tipo: 'nuevo',
        donde: 'actualizar_precio',
        detalle:
          'Hasta 50 productos de su tienda por `codigo`: `precio`, `precio_mayorista`, `minimo_mayorista`, `stock` y `publicado`, con las reglas de la tabla del panel. El resumen trae `antes` y `despues` de cada uno. El cambio de stock queda en la bitácora como «Ajuste por WhatsApp».',
      },
    ],
  },
  {
    version: '2.5.0',
    fecha: '2026-11-19',
    resumen: 'El tendero consulta por el chat sus pedidos, por urgencia, y su liquidación.',
    cambios: [
      {
        tipo: 'nuevo',
        donde: 'pedidos_del_tendero',
        detalle:
          'Las partes de pedido de la tienda de la persona, pagadas, lo más urgente primero (por preparar, empacando, listas para recoger, en camino). Cada una con `estado_texto` como en el panel del tendero, `siguiente` (el paso que sigue), `productos` de su tienda, `notas_del_comprador`, `notas_de_empaque`, `refrigerado`, `varias_tiendas`, `venta_de_mostrador` y `domicilio` (estado, conductor y placa). Del comprador solo `comprador` (primer nombre) y `barrio`. Sin códigos. `incluir_cerrados` suma las entregadas, canceladas y devueltas. Hasta 30, con `hay_mas`.',
      },
      {
        tipo: 'nuevo',
        donde: 'liquidacion_del_tendero',
        detalle:
          'Del periodo (`desde` y `hasta`, por defecto los últimos 30 días): `vendido`, `pagado` (con cada pago) y, a hoy, `proximo_pago` (`fecha_de_liquidacion`, martes o jueves; `valor`; `pedidos`; `descuentos` por devoluciones que asume la tienda) y `retenido` por razón con su `explicacion`. `retenciones` es `null`: el sistema no las calcula. A la tienda se le paga el valor de sus productos.',
      },
      {
        tipo: 'nuevo',
        donde: 'Herramientas del tendero',
        detalle:
          'Si la persona tiene varias tiendas, `tienda` (su nombre) dice cuál; sin ella responde `AMBIGUO` con la lista. Si no es de ninguna tienda, `NO_PERMITIDO`.',
      },
    ],
  },
  {
    version: '2.4.0',
    fecha: '2026-11-19',
    resumen: 'Carolina radica casos de PQRSF y les agrega mensajes y fotos, sin duplicarlos si reintenta.',
    cambios: [
      {
        tipo: 'nuevo',
        donde: 'registrar_caso',
        detalle:
          'Radica un caso a nombre de la persona (comprador, o tendero en los motivos de tienda): `motivo` (la llave; la lista con lo que pide cada uno está en la descripción de la herramienta), `descripcion`, `pedido` (la parte de una tienda, o el pedido si tiene una sola), `productos` por su nombre en el pedido (con `cantidad` opcional), `fotos` y `clave_idempotencia`. Devuelve `caso` (`codigo`, `estado`), `motivo`, `quien_atiende` y `repetido`. Si el pedido tiene varias tiendas y no se dice cuál, responde `DATOS_INVALIDOS` con las partes.',
      },
      {
        tipo: 'nuevo',
        donde: 'agregar_a_caso',
        detalle:
          'Suma un `mensaje` y, si hay, `fotos` a un caso abierto por `codigo`, con `clave_idempotencia`. Un caso resuelto no recibe más.',
      },
      {
        tipo: 'nuevo',
        donde: 'Fotos',
        detalle:
          '`fotos` son URLs https del almacenamiento de medios de Meteor, hasta 5, JPG, PNG o WebP de hasta 8 MB. Solo se aceptan los dominios que MercaMesa tenga configurados: hay que enviarnos cuáles son. Mientras no estén, una llamada con fotos responde `DATOS_INVALIDOS`.',
      },
      {
        tipo: 'nuevo',
        donde: 'Idempotencia',
        detalle:
          '`clave_idempotencia` (8 a 120 caracteres, un UUID sirve) es obligatoria en las herramientas que escriben. La misma clave de la misma persona devuelve lo que ya se creó, con `repetido: true`.',
      },
      {
        tipo: 'nuevo',
        donde: 'Errores',
        detalle:
          '`DATOS_INVALIDOS`: falta algo o no cumple una regla (el mensaje dice qué decirle a la persona). `NO_PERMITIDO`: la persona no puede hacer eso (por ejemplo, un motivo de tienda sin ser de su equipo).',
      },
    ],
  },
  {
    version: '2.3.0',
    fecha: '2026-11-19',
    resumen:
      'Nuevas consultas: el pago de un pedido, las reglas de compra, las direcciones del comprador y qué le llega a cada una. `identificar_usuario` reconoce a logística y al patinador.',
    cambios: [
      {
        tipo: 'nuevo',
        donde: 'estado_pago',
        detalle:
          'El pago de un pedido del comprador (por su código o el de una parte): `estado` (pending, processing, approved, rejected, refunded, disputed), `estado_texto`, `que_hacer` con lo que se le dice al comprador en cada caso, `total`, `saldo_a_favor_usado` y `devoluciones` (por un caso o porque una tienda canceló su parte: `total`, `como` —saldo a favor o dinero—, `estado_texto` y `consignada`). `devolucion_en_curso` es `true` si hay dinero por consignar. Sin datos financieros.',
      },
      {
        tipo: 'nuevo',
        donde: 'reglas_de_compra',
        detalle:
          'Sin teléfono: `minimo_de_compra`, `maximo_tiendas_por_pedido`, `misma_plaza` (solo se juntan tiendas que despachan desde la misma plaza), `ofertas` y, por plaza, `como_sale` un pedido de varias tiendas. `plaza` es opcional.',
      },
      {
        tipo: 'nuevo',
        donde: 'listar_direcciones',
        detalle: 'Las direcciones guardadas del comprador, con su `id`, la predeterminada primero.',
      },
      {
        tipo: 'nuevo',
        donde: 'consultar_cobertura',
        detalle:
          'Con `direccion_id` (de listar_direcciones) y opcionalmente `valor`: por cada plaza o tienda con dirección propia, sus tiendas (`abierta` ahora y `horario`) y el `domicilio` hasta esa dirección. `domicilio: null` es un punto que no se pudo cotizar en ese momento.',
      },
      {
        tipo: 'nuevo',
        donde: 'identificar_usuario',
        detalle:
          '`perfil`: comprador, tendero, logistica, patinador, administrador o contador. Logística y patinador traen `plazas` (`nombre` y `como`). `rol` sigue igual.',
      },
      {
        tipo: 'nuevo',
        donde: 'buscar_productos',
        detalle: '`maximo_por_pedido`: el tope de la oferta vigente por pedido, o `null`. También en detalle_producto.',
      },
      {
        tipo: 'nuevo',
        donde: 'Errores',
        detalle: '`SIN_COTIZACION`: Pibox no pudo cotizar ningún domicilio para esa dirección en este momento. Se puede reintentar en unos minutos.',
      },
    ],
  },
  {
    version: '2.2.0',
    fecha: '2026-11-17',
    resumen: '`buscar_productos` encuentra aunque el comprador escriba con errores de ortografía.',
    cambios: [
      {
        tipo: 'cambio',
        donde: 'buscar_productos',
        detalle:
          '`texto` ya no tiene que estar escrito igual que el producto. Encuentra lo que suena igual («bino» → vino, «hagua» → agua, «aros» → arroz: b/v, h muda, s/z/c, ll/y, rr/r) y, si con eso no hay nada, los productos que más se parecen («aguacte» → aguacate). Cada palabra del texto se busca por separado. La respuesta tiene la misma forma; si llegaron por parecido, conviene confirmarle al comprador que es lo que buscaba.',
      },
    ],
  },
  {
    version: '2.1.0',
    fecha: '2026-11-10',
    resumen:
      'Los códigos de Pibox llegan como avisos, cada uno a quien le corresponde, y cada aviso dice el rol de su destinatario.',
    cambios: [
      {
        tipo: 'nuevo',
        donde: 'Avisos · codigo_recogida',
        detalle:
          'Cuando Pibox da el código de recogida, un aviso por la línea `tenderos` para cada persona que le entrega el paquete al mensajero: el equipo de la tienda; o, si el pedido sale de la bahía de la plaza, logística o el patinador. Trae `destinatario.telefono`, `pedido.codigo`, `parte` (código y tienda; `null` en la bahía), `tiendas` y `recogida` (`codigo`, `conductor` y `placa` si ya están asignados, y `lugar`: `tienda` o `bahia`).',
      },
      {
        tipo: 'nuevo',
        donde: 'Avisos · domicilio_recogido',
        detalle:
          'Cuando el mensajero recoge y va hacia el comprador, un aviso para él por la línea `compradores`, como `domicilio_en_camino` y además `domicilio.codigo_entrega`, el código que le da al mensajero al recibir.',
      },
      {
        tipo: 'nuevo',
        donde: 'Avisos',
        detalle:
          'Todos los avisos traen `destinatario.rol`: `comprador`, `tendero`, `logistica` o `patinador`. `linea` sigue diciendo desde qué número escribir.',
      },
    ],
  },
  {
    version: '2.0.0',
    fecha: '2026-11-08',
    resumen:
      'Los valores del pedido pasan a los dos conceptos de la factura, y PQRSF suma la felicitación.',
    cambios: [
      {
        tipo: 'cambio',
        donde: 'detalle_pedido',
        detalle:
          '`valores` trae `productos_de_terceros` (lo de las tiendas) y `domicilio` (todo lo de MercaMesa: domicilio, gastos administrativos y operativos), además de `descuento`, `saldo_a_favor_usado` y `total`.',
        rompe: true,
      },
      {
        tipo: 'retirado',
        donde: 'detalle_pedido',
        detalle:
          'Salen de `valores` los campos `productos`, `comision_de_servicio`, `mensajes` y `servicio_mercamesa`. En su lugar se usan `productos_de_terceros` y `domicilio`.',
        rompe: true,
      },
      {
        tipo: 'nuevo',
        donde: 'consultar_caso',
        detalle:
          'Un caso puede tener el motivo «Felicitación». No pide respuesta de la tienda ni lleva devolución: lo cierra MercaMesa.',
      },
    ],
  },
  {
    version: '1.0.0',
    fecha: '2026-11-05',
    resumen: 'Primera entrega: las herramientas de consulta del comprador y los avisos para WhatsApp.',
    cambios: [
      {
        tipo: 'nuevo',
        donde: 'Todas las herramientas',
        detalle:
          'Conexión por Streamable HTTP con `Authorization: Bearer <token>`, un token por entorno. El usuario se identifica por el teléfono de WhatsApp.',
      },
      {
        tipo: 'nuevo',
        donde: 'verificar_telefono',
        detalle:
          'Marca como verificado el teléfono con el código que la persona genera en su perfil y envía por WhatsApp.',
      },
      {
        tipo: 'nuevo',
        donde: 'identificar_usuario',
        detalle: 'Nombre, rol y tiendas de la cuenta con ese teléfono.',
      },
      {
        tipo: 'nuevo',
        donde: 'listar_pedidos',
        detalle: 'Los pedidos del comprador, del más reciente al más antiguo, con una parte por tienda.',
      },
      {
        tipo: 'nuevo',
        donde: 'detalle_pedido',
        detalle: 'Valores, dirección, productos, historial y domicilio de cada parte del pedido.',
      },
      {
        tipo: 'nuevo',
        donde: 'consultar_caso',
        detalle: 'Los casos de PQRSF del comprador, uno por uno o en lista.',
      },
      {
        tipo: 'nuevo',
        donde: 'buscar_productos',
        detalle: 'La vitrina pública, sin teléfono: 10 productos por página con su oferta vigente.',
      },
      {
        tipo: 'nuevo',
        donde: 'detalle_producto',
        detalle: 'Un producto de `buscar_productos` por su `id`.',
      },
      {
        tipo: 'nuevo',
        donde: 'Errores',
        detalle:
          '`TELEFONO_INVALIDO`, `NO_IDENTIFICADO`, `NO_VERIFICADO`, `CODIGO_INVALIDO`, `AMBIGUO` y `NO_EXISTE`, con `isError: true`.',
      },
      {
        tipo: 'nuevo',
        donde: 'Avisos',
        detalle:
          '`/api/meteor/avisos`: la lista de cambios de los pedidos que Meteor consulta para enviar por WhatsApp.',
      },
    ],
  },
];

export const MCP_VERSION = MCP_RELEASES[0].version;
