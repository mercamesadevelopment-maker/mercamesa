# Integración con Pibox (Picap)

Pibox es la API logística de Picap: MercaMesa la usa para cotizar el domicilio en la canasta y para pedir un mensajero en moto que lleve cada pedido de la tienda al comprador. La documentación del proveedor está en `docs/picap.MD` y `docs/webhooksPicap.MD` (carpeta local, fuera de git).

## Recorrido de un pedido

1. **Canasta: cotizar.** `POST /api/checkout/quote` arma la misma reserva que se haría al despachar (`loadQuoteContext` → `buildBookingPayload`) y la manda a `POST /bookings/eta`. No crea nada ni contacta a nadie.
2. **Tienda: «Listo Recogida».** Al cambiar el estado a `at_collection`, el navegador llama `POST /api/pibox/bookings` (`features/orders/services/update-order-status.service.ts`). La ruta:
   - exige que quien llama sea de la tienda o admin;
   - **exige el pago aprobado**: no hay contraentrega;
   - no crea una segunda reserva si ya hay una vigente;
   - crea la reserva (`POST /bookings`) y guarda la respuesta en `pibox_bookings`.

   Si algo falla, el estado igual cambia y el motivo queda en el historial del pedido.
3. **Pibox avisa: webhook.** `POST /api/pibox/webhook` recibe los eventos 0 (pedido) y 1 (paquete), autenticados con el encabezado `x-pibox-secret`. Con cada evento:
   - actualiza la reserva y, si corresponde, el estado del pedido;
   - descarta los avisos de la reserva atrasados (`last_event_at`), por la hora del aviso: `event_created_at`
     (`bookingEventTime`). Su `created_at` es la hora en que se creó la reserva, igual en todos;
   - el aviso del paquete no trae la hora del cambio (`created_at` es cuándo se creó el paquete): solo se acepta si
     su estado avanza (`isForwardPackageStatus`);
   - el estado del pedido solo avanza, nunca retrocede.

   Hasta diciembre de 2026 se ordenaba por `created_at`, y después del primer aviso del paquete se descartaban todos los
   de la reserva (MM-2026-001111): el pedido solo avanzaba con el cron.
4. **Red de seguridad: cron.** `pibox_sync` corre cada 10 minutos (`POST /api/pibox/sync`, con `CRON_SECRET`). Vuelve a consultar en Pibox las reservas vigentes y aplica la misma traducción de estados. Existe porque Pibox no promete reintentar un webhook que falle.
5. **Pantallas.** El comprador, la tienda y el admin ven el domicilio en el detalle del pedido (`DeliveryTracking`). Leen `GET /api/pibox/bookings`, que recorta los campos según quién pregunta, y vuelven a consultar cada 30 s mientras el mensajero está en camino.

## Pedidos de varias tiendas: un mensajero para el pedido entero

En un pedido de varias tiendas de una plaza (`orders.fulfillment = 'consolidated'`) ninguna tienda pide su propio mensajero: las partes se juntan en la bahía y sale **uno solo**. Su reserva es del pedido (`pibox_bookings.order_id`) y no de una tienda (`store_order_id`); la base exige una de las dos, nunca ambas.

- **Cuándo se pide** lo decide `readyForCourier` (`lib/orders/consolidation.ts`), según lo que la plaza tenía al crear el pedido: con logística, cuando ella recibió todas las partes; con patinador y sin logística, cuando él marca «Entregado en bahía»; sin ninguno, cuando la última tienda marca «Listo Recogida». El que lo pide es `requestCourierIfReady` (`lib/orders/consolidated-order.ts`).
- **Origen**: la dirección de la plaza (la bahía). **Indicación del paquete**: de qué tiendas es y cómo va empacada cada parte, con las notas del tendero (`packingNotesForCourier`).
- **Lo que avisa Pibox** se aplica a todas las partes que siguen en el pedido (`applyStatusToOwner`); una parte cancelada no viaja.
- **Pantallas**: cada parte muestra la reserva del pedido. El patinador y logística la ven como la tienda, con el código de recogida.

Para simularlo en local, `pnpm local:pibox` acepta el código del pedido o de cualquiera de sus partes.

## Cómo se traduce el estado

| Pibox | Pedido en MercaMesa | Se ve |
|---|---|---|
| 0 Buscando conductor, 109 Programado | sigue en Listo Recogida | «Buscando conductor» |
| 1 Conductor en camino, 5 Recogiendo | sigue en Listo Recogida | conductor, placa, «Llamar», «Seguir en el mapa» |
| 6 Paquete a bordo, 7 Entregando, paquete 1 Recogido | Despachado | igual, paso «En camino» |
| 4 Finalizado, paquete 2 Entregado | Entregado | «Pedido entregado» |
| paquete 4 No recibido, 5 Devuelto | Devuelto | — |
| 101 Sin conductor, 102 Cancelado | **sigue en Listo Recogida** | aviso; la tienda ve «Solicitar otro domiciliario» |
| 100 Canceló el conductor | sigue en Listo Recogida | «Buscando otro conductor»: Pibox relanza solo, sobre la misma reserva (ver abajo) |

**Con mensajero de Picap vigente, «En camino» y «Entregado» solo los ponen estos avisos.** El comercio no puede
marcarlos, ni desde el panel ni por Carolina; el admin sí, para destrabar (`courierOwnsStep`,
`lib/orders/status-transitions.ts`). En MM-2026-001111 dos comercios marcaron «Entregado» con el mensajero en camino, y
el comprador dejó de ver el código de entrega.

Cancelar el mensajero (`PATCH /api/pibox/bookings/{id}`) cancela solo el domicilio, nunca la compra. Una reserva sin conductor o cancelada queda en `is_active = false`, y por eso se puede pedir otra.

Los estados de Pibox son más finos que los del pedido: el detalle completo queda en las notas del historial (`buildBookingStatusNote`).

## Relanzamientos: cómo funciona de verdad

Visto en la primera prueba real (MM-2026-001091-1, 14 oct. 2026), donde dos conductores aceptaron y cancelaron antes de que un tercero lo tomara:

- **Picap no cierra la reserva ni abre otra.** La original sigue siendo la principal: `GET /bookings/{id}` la devuelve aunque se le pida cualquier id de la cadena.
- **El aviso de cancelación** (estado 100) trae un `relaunched_to_id`, y los avisos siguientes llegan con ese id nuevo, que es interno de Picap.
- **En MercaMesa hay una sola fila por pedido.** Los ids de relanzamiento se guardan en `alias_booking_ids` de la reserva principal, y un aviso con cualquiera de ellos se aplica sobre la principal. La base no admite dos reservas activas para el mismo pedido (índice único parcial).

Antes se creaba una fila nueva y vacía por cada relanzamiento. El pedido quedaba con dos activas y la pantalla mostraba la vacía, sin costo ni código.

### Avisos que llegan antes de tiempo

- **El aviso de una reserva nueva llega antes de que la terminemos de guardar**: en producción, ~0,6 s antes.
- **Antes de dar un aviso por desconocido**, el webhook reintenta dos veces (0,8 s y 1,5 s).
- **Si sigue sin aparecer**, le pregunta a Picap con `GET /bookings/{id}` a qué reserva principal pertenece (`resolveBooking` en `services/sync.service.ts`).

### Bitácora

- **Cada aviso queda en `pibox_booking_events`**, también los atrasados y los que no se pudieron asociar (con `store_order_id` en null). Es la historia completa del domicilio; la reserva solo guarda el último estado.
- **Con ella se arma la línea de tiempo** («Álvaro aceptó · Álvaro canceló · Mateo aceptó»), con `toDeliveryTimeline` en `delivery-view.ts`. La ven la tienda y el admin; el comprador ve solo el estado actual.

## Quién ve qué

`GET /api/pibox/bookings` acepta `store_order_id`, para la tienda y el admin, o `order_id` + `store_id`, para el comprador. Nunca devuelve `raw`.

| | Comprador | Tienda | Admin |
|---|---|---|---|
| Estado, conductor, teléfono, placa, enlace de seguimiento | sí | sí | sí |
| Costo del domicilio | no | sí | sí |
| Código de recogida (`pickup_validation_code`) | no | sí | sí |
| Código de entrega (`validation_code`) | sí | no | sí |
| Línea de tiempo del domicilio (`timeline`) | no | sí | sí |
| Historial de reservas del pedido | no | no | sí |

La tabla `pibox_bookings` solo la puede leer el comprador del pedido, la tienda o un admin (política RLS). Las escrituras las hace únicamente el servidor, con la llave de servicio.

## Variables de entorno

| Variable | Para qué |
|---|---|
| `PIBOX_ENABLED` | Interruptor general. En `false`, las rutas responden 503 y no se pide nada. |
| `PIBOX_API_TOKEN` | Token de la cuenta. Viaja como `?t=` en la URL, no en un encabezado. |
| `PIBOX_API_URL` | Depende del ambiente (ver abajo). Por defecto, el de pruebas. |
| `PIBOX_SERVICE_TYPE_ID` | Por defecto, mensajería en moto (`5c71b03a58b9ba10fa6393cf`). |
| `PIBOX_DEFAULT_PACKAGE_SIZE_CD` | Tamaño del paquete (0 a 3). Por defecto 2, mediano. |
| `PIBOX_WEBHOOK_SECRET` | Lo que Pibox reenvía en `x-pibox-secret`. Sin él, el webhook rechaza todo. |
| `PIBOX_DRY_RUN` | Solo local o staging: se cotiza de verdad, la reserva se simula (`SIMULADO-…`). |

### Dos ambientes de Picap

Cada token funciona solo en su dominio. En el otro responde 422, «No estás autorizado para hacer eso».

| Ambiente | `PIBOX_API_URL` | Dónde se usa |
|---|---|---|
| Pruebas | `https://turing.thetrancon.com/api/third` | Local (`.env.local`, fijo a propósito) y la vista previa de Vercel (staging) |
| Producción | `https://integrations.picapdb.co/api/third` | Vercel Production y `.env` (scripts como `pnpm pibox:hooks`) |

`docs/picap.MD` solo documenta el de pruebas. El de producción lo dio Picap el 14 de octubre de 2026. Hasta ese día, producción usaba por error el ambiente de pruebas: los pedidos anteriores se cotizaron con esas tarifas, más bajas.

## Webhooks

La cuenta de Picap no tiene pantalla para administrarlos; solo existen por API:

```
pnpm pibox:hooks list
pnpm pibox:hooks register https://<dominio de producción>
pnpm pibox:hooks sync https://<dominio de producción>   # borra y recrea
```

Hay que registrar los dos eventos, 0 y 1, con la URL de producción y el secreto. El 2 (pre-paquetes) no se usa.

## Probar en local, sin mensajero real

Con `PIBOX_DRY_RUN=true` y un `PIBOX_WEBHOOK_SECRET` propio en `.env.local`:

1. Crea un pedido y págalo: `pnpm local:pay <código del pedido>`.
2. Como tendero, márcalo «Listo Recogida». Se crea una reserva `SIMULADO-…`.
3. Avanza el domicilio con eventos de ejemplo, con la forma exacta de la documentación:

```
pnpm local:pibox MM-2026-001090-1 buscando
pnpm local:pibox MM-2026-001090-1 asignado        # conductor, placa, enlace y códigos de ejemplo
pnpm local:pibox MM-2026-001090-1 recogido        # → Despachado
pnpm local:pibox MM-2026-001090-1 entregado       # → Entregado
pnpm local:pibox MM-2026-001090-1 sin-conductor   # → aviso y «Solicitar otro domiciliario»
pnpm local:pibox MM-2026-001090-1 relanzado       # canceló el conductor; avisos con el id nuevo y otro conductor
pnpm local:pibox MM-2026-001090-1 atrasado        # evento viejo: no debe cambiar nada
```

El script se niega a correr contra una base que no sea la local y no toca reservas reales.

## Diferencias entre la documentación y la API real

- **Dinero**: en las peticiones va `{ sub_units, currency }`; en las respuestas llega `{ subunits, iso }`. Siempre en centavos (`toSubUnits` y `fromSubUnits`).
- **`/bookings/eta`** responde además `flat_rate_amount`, que no está documentado.
- **Tiempo estimado:** `estimate_arrival` de `/bookings/eta` (milisegundos) es el único tiempo que da Pibox; crear la reserva no lo trae. Se usa en la canasta y, al pedir el mensajero, se cotiza con el mismo payload y se guarda en `pibox_bookings.estimated_trip_minutes` (`estimateTripMinutes`). `picked_up_at` marca la primera vez que la reserva pasa a «con el paquete»; con los dos sale la hora aproximada de llegada (`lib/pibox/eta.ts`, `deliveryEtaText`). Se muestra siempre como aproximado: la documentación no dice qué cuenta. En modo simulado la cotización es real, así que el tiempo también sale en local.
- **El teléfono de ejemplo** de la documentación (`30112345678`) no es un celular colombiano válido. Nosotros partimos el número guardado en formato internacional (E.164) en indicativo y número.
- **`city_code`** solo cubre Bogotá, Medellín, Barranquilla, Cali, Bucaramanga y Guatemala. Por eso las direcciones se marcan en el mapa: sin coordenadas, una entrega en Sabaneta o Envigado no se puede despachar, y se rechaza antes de pagar.

## Cambio de dirección de un pedido pagado

Pibox no edita una reserva: la API solo crea, consulta y cancela. Cuando el comprador cambia la dirección
(`lib/orders/address-change.ts`) y hay una reserva buscando conductor, se cancela (el id relanzado, si lo hay) y se
pide otra con el camino de siempre (`requestDeliveryForStoreOrder` o `requestCourierIfReady`). La compra no se cancela.
Con un conductor asignado (en camino, recogiendo o con el paquete) no se permite: cancelarlo lo dejaría sin viaje y
cambiaría los códigos. Antes de cancelar se consulta la reserva en vivo (`getBooking`), porque lo guardado puede ir
atrasado.

## Por confirmar con Picap

- **Cancelar con conductor asignado**: si cobran la cancelación de una reserva que ya aceptó un conductor o que ya
  llegó al sitio. Hoy no pasa (el cambio de dirección no lo permite), pero sirve saberlo.
- **`validation_code` del paquete**: la documentación no explica para qué es. Lo tratamos como el código que el comprador le da al mensajero al recibir, y por eso solo lo ven el comprador y el admin.
- **Reintentos de los webhooks 0 y 1**: la documentación solo dice que el evento 2 no se reintenta. Asumimos que ninguno se reintenta, y para eso está el cron.
- **Orden de llegada de los eventos**: no está garantizado; se descartan los atrasados con `last_event_at`, por `event_created_at`.
- **`indications` del paquete**: hoy va «Pedido Mercamesa» o la nota del pedido. Las indicaciones del comprador viajan en `secondary_address` de la parada, junto con el barrio.

## Lo que no se puede probar sin un mensajero real

- Que Pibox asigne conductor y mande los webhooks a la URL de producción.
- El enlace de seguimiento y los códigos reales (en local son de ejemplo).
- La cancelación por `PATCH` contra Pibox (en local se simula).

La primera prueba en producción conviene hacerla con un pedido propio y pequeño, después de confirmar con `pnpm pibox:hooks list` que los dos webhooks apuntan a producción.
