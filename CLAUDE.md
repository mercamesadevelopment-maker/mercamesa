# CLAUDE.md

Guía para trabajar en este repo (MercaMesa: Next.js App Router + Supabase).
La arquitectura modular por feature y sus convenciones de nombres están en
[AGENTS.md](./AGENTS.md) — léelo también, esto lo complementa.

**Terminología:** en todo lo que ve la gente se dice **comercio** y **comerciante**, nunca «tienda» ni «tendero».
El código, la base y el MCP de Meteor siguen con `store`, `tienda` y `tendero` en nombres, claves y valores; eso no
se renombra. Un texto nuevo de pantalla, correo, notificación o mensaje de Carolina va con la palabra nueva.

---

## Stack

- Next.js App Router (React 19, Server Components + Server Actions)
- TypeScript, TailwindCSS
- Supabase (Postgres + Auth + Storage) vía `@supabase/ssr` y `@supabase/supabase-js`
- Gestor de paquetes: **pnpm** (no usar npm/yarn)

---

## Integración con Supabase

Todo el acceso a Supabase pasa por `lib/supabase/`. **No instanciar `createClient` de
`@supabase/supabase-js` o `@supabase/ssr` directamente en una página, componente o ruta** —
usar siempre uno de estos helpers, según el contexto:

| Helper | Archivo | Cuándo usarlo |
|---|---|---|
| `createSupabaseBrowserClient()` | `lib/supabase/client.ts` | Componentes cliente (`"use client"`). Usa la anon key, respeta RLS. |
| `createClient()` | `lib/supabase/server.ts` | Server Components, Server Actions, Route Handlers con sesión de cookies. Respeta RLS del usuario logueado. |
| `createSupabaseServiceClient()` | `lib/supabase/service.ts` | **Solo** en Server Actions/Route Handlers de confianza que deban saltarse RLS (service role key). Nunca exponer al cliente ni importar desde código que corra en el browser. |
| `getAuthenticatedClient(request)` / `createClientWithToken(token)` | `lib/supabase/auth-helpers.ts` | Route Handlers de `app/api/**` que reciben tanto `Authorization: Bearer` como cookies. Devuelve `{ supabase, user, error }` ya autenticado. |
| `verifyPermission(supabase, userId, moduleKey, actionName)` | `lib/supabase/auth-helpers.ts` | Chequeo de RBAC (roles/permisos) contra las tablas `profiles`/`roles`/`role_permissions` antes de una acción sensible. |
| `fetchAllRows(buildQuery)` | `lib/supabase/fetch-all.ts` | Cualquier `select` que pueda superar 1000 filas (tope silencioso de PostgREST). **Obligatorio** para catálogos/listados grandes — no reinventar paginación con `.range()` a mano. |
| `getStoragePublicUrl(bucket, path)` | `lib/supabase/utils.ts` | Construir la URL pública de un archivo en Storage. |
| `getSupabaseImageUrl(bucket, path, variant)` | `lib/supabase/supabase-image.ts` | URL de imágenes con variantes WebP pre-generadas (`thumb`/`card`/`logo`/`cover`). No usar Storage Image Transformations (`/render/image/public/`, se factura por imagen origen). |
| `uploadImageDirect(bucket, path, file)` | `lib/supabase/client-upload.ts` | Subida directa desde el browser. |

Notas importantes:

- Las URLs/keys nunca se leen de `process.env` sueltas fuera de `lib/env.ts` — usar
  `getPublicSupabaseUrl()`, `getPublicSupabaseAnonKey()`, `getServiceRoleKey()`, etc. Si
  falta una env var, esas funciones lanzan un error explícito en vez de fallar en silencio.
- `server.ts` y `service.ts` desactivan la Data Cache de `fetch` (`cache: 'no-store'`)
  porque el `fetch` parcheado de Next.js corrompe descargas binarias de Storage
  (re-serialización con pérdida). Si agregas un nuevo cliente Supabase server-side,
  replica ese `global.fetch`.
- `proxy.ts` (equivalente al middleware) refresca la sesión con cookies y protege rutas
  por prefijo (`/admin`, `/seller`, `/runner`) contra `role_family`. Las rutas de
  `app/api/**` no redirigen ahí — cada `route.ts` maneja su propio 401.
- Tipos de la base de datos: `types/database_generated.ts` (**no editar a mano**). Tras
  cada migración se regeneran desde la base local con `pnpm gen:types:local`;
  `pnpm gen:types` los saca de producción.
- Migraciones y funciones SQL viven en `supabase/migrations` y `supabase/functions`.
  `supabase/migrations_legacy` es solo historia y no se ejecuta (ver "Entornos y base de
  datos local").

---

## Entornos y base de datos local

Hay tres entornos, y **se desarrolla contra el local**:

| Entorno | Base de datos | Cómo la usa la app |
|---|---|---|
| Local | Supabase en Docker (`supabase start`) | `.env.local`, que Next.js lee por encima de `.env` |
| Staging | Proyecto `llfjupjvxucdjwezfpeq` (us-west-1), con copia de prod. Recibe lo que se fusiona en `development` | Variables de **Preview** de Vercel (todas las vistas previas, no solo `development`); `.env.staging` para los scripts |
| Producción | Proyecto `zaqvcpehhmkiyjdbcufj` | `.env` y las variables de Vercel |

Para trabajar contra producción desde la máquina local hay que renombrar `.env.local`. No
es el modo normal: una migración o un dato de prueba ahí lo ve el sitio publicado.

### Levantar la base local

```
pnpm db:start          # levanta Supabase en Docker
pnpm db:reset          # borra la base local y la reconstruye: migraciones + datos
pnpm db:sync-storage   # copia las imágenes públicas de producción al Storage local
pnpm db:stop
```

Puertos (los 54xxx, 55xxx y 56xxx son de otros proyectos): API `57321`, Postgres `57322`,
Studio `57323`, correo de pruebas `57324`. Configuración en `supabase/config.toml`.

`pnpm db:reset` carga, en orden, los archivos de `supabase/seed/`:

1. `pre.sql`: quita validaciones que los datos viejos de producción no cumplen.
2. `prod_data.sql`: copia de los datos de producción. **No está en git** (datos
   personales y contraseñas cifradas). Se trae o se actualiza con `pnpm db:pull-data`;
   las cuentas entran con las mismas contraseñas que en producción. No trae roles,
   módulos ni permisos: esos salen de las migraciones.
3. `post.sql`: vuelve a poner las validaciones, apaga las tareas programadas que
   llaman hacia afuera y activa todos los módulos. Lo comparte con staging.
4. `local.sql`: secretos de Vault de mentira.

Un `db:reset` también vacía el Storage local; `pnpm db:sync-storage` lo vuelve a llenar
desde `supabase/.storage-cache` sin bajar nada de nuevo.

### Migraciones

El ciclo de un cambio de esquema:

1. `supabase migration new <nombre>`: crea el archivo en `supabase/migrations`.
2. `pnpm db:reset`: lo prueba sobre una base limpia con datos reales.
3. `pnpm gen:types:local`: regenera `types/database_generated.ts`. Usa la CLI 2.117.0, la misma
   del CI: otra versión formatea distinto y el CI falla aunque no haya cambios.
4. PR con la migración, los tipos y el código que la usa.
5. `supabase db push` a staging y después a producción.

Reglas:

- **Ninguna migración llega a staging o producción sin haber pasado por `pnpm db:reset`
  en local.**
- El esquema no se cambia desde el panel de Supabase ni con SQL suelto: todo cambio es
  un archivo en `supabase/migrations`.
- `20261001190000_base.sql` es el esquema completo de producción a esa fecha y
  reemplaza a todas las migraciones anteriores; `20261001190001_datos_de_referencia.sql`
  trae los roles, acciones, módulos y permisos de ese momento. No se editan: lo nuevo va
  en archivos nuevos.
- **Las migraciones corren antes de cargar los datos.** En una base recién creada solo
  existen los roles, acciones, módulos y permisos; el resto de tablas está vacío. Una
  migración puede apoyarse en esos cuatro (repartir permisos a un rol, por ejemplo), pero
  no en que haya tiendas, usuarios o parámetros.
- Los secretos (Vault, llaves) nunca van en una migración. Cada entorno crea los suyos.
- Los módulos nuevos se crean con `is_active = false` y se activan desde
  Parametrización cuando el código ya está desplegado.
- Un módulo puede ser solo de permisos, sin pantalla (`master-catalog`: el permiso de escritura del
  catálogo). Se deja sin `path`: el menú no pinta un módulo sin ruta (`lib/navigation/module-route.ts`).

### Integración continua y despliegue de migraciones

- **CI (`.github/workflows/ci.yml`)**, en cada PR hacia `main` o `development`: levanta una
  base vacía, aplica todas las migraciones, regenera los tipos y falla si
  `types/database_generated.ts` no coincide, si `tsc` no compila o si falla alguna
  prueba (ver «Pruebas» abajo). Si falla por los tipos: `pnpm db:reset`,
  `pnpm gen:types:local` y subir el archivo.
- **Supabase está conectado al repositorio** (directorio de trabajo `.`, ramas de vista
  previa apagadas). Con «Deploy to production» encendido, al fusionar a `main` Supabase
  aplica en producción las migraciones de `supabase/migrations` que no estén en su
  registro. Por eso una migración solo se fusiona cuando ya pasó por local y por el CI.

### Pruebas

| Tipo | Comando | Dónde viven | Qué cubren |
|---|---|---|---|
| Unitarias (Vitest) | `pnpm test` (`pnpm test:watch` mientras se trabaja) | `*.test.ts` junto al archivo | Lógica pura de `lib/` y `features/**/utils`: sin base, sin red |
| Base de datos (pgTAP) | `pnpm test:db`, con la base local arriba | `supabase/tests/*.test.sql` | Lo que solo vive en SQL: políticas RLS y de Storage, triggers, funciones de las tareas programadas |

- Cada prueba de base de datos incluye `supabase/tests/_helpers/fixtures.inc`, que crea
  una plaza, dos tiendas y cuatro usuarios con ids fijos, y `pg_temp.como(<id>)` para
  actuar como uno de ellos. Todo corre en una transacción con `rollback`: no deja nada
  en la base, ni en local ni en el CI (que no tiene la copia de producción).
- **Regla: cada bug que se arregla entra con una prueba que lo reproduce.** Es lo que
  evita que vuelva (regresión).

### Qué está simulado en local

Local no debe tocar servicios reales. `.env.local` lo deja así:

| Servicio | En local | Cómo |
|---|---|---|
| Pibox | La cotización es real; la reserva se simula y no sale ningún mensajero. El recorrido del mensajero se simula con `pnpm local:pibox <código> <paso>` | `PIBOX_DRY_RUN=true` y un `PIBOX_WEBHOOK_SECRET` propio. Las reservas simuladas tienen id `SIMULADO-…`. Detalle en `lib/pibox/README.md` |
| Correo | No sale: queda en la consola del servidor, incluido el código de ingreso de un administrador | `EMAIL_DRY_RUN=true` |
| Siigo | No se envía nada; las colas de facturas y notas crédito se llenan y esperan | Sin credenciales |
| ZonaPagos | No hay pasarela: un pedido se paga con saldo a favor o con `pnpm local:pay <código del pedido>` | `scripts/local-pay.ts`, que se niega a correr contra otra base que no sea la local |
| Tareas programadas | Solo corren las que son SQL puro (vencer pedidos, escalar PQRS). Las demás se llaman a mano con `CRON_SECRET` | `supabase/seed/post.sql` |

`PIBOX_DRY_RUN` y `EMAIL_DRY_RUN` nunca se encienden en producción.

Los scripts `pnpm siigo`, `pnpm pibox:hooks` y `pnpm backfill:images` leen `.env`: operan
sobre **producción**, no sobre local.

### No va a git

`.env.local`, `supabase/seed/prod_data.sql` y `supabase/.storage-cache`.

---

## Staging, ramas y despliegue

### Flujo de ramas

```
rama de trabajo ──PR──▶ development ──(fusión)──▶ STAGING ──PR──▶ main ──(fusión)──▶ PRODUCCIÓN
```

- Las ramas nuevas salen de `development`, no de `main`.
- `main` solo recibe PRs desde `development`, salvo un arreglo urgente (`hotfix/*`), que
  después se fusiona también en `development` para que no se pierda.
- Ninguna de las dos admite push directo; el CI tiene que estar en verde para fusionar.
- **El push lo hace el usuario.** Al terminar un cambio: rama salida de `development` y
  commit, sin push. En el chat va siempre el comando exacto, por ejemplo
  `git push -u origin feat/planilla-ordenar-columnas`. El usuario lo corre, abre el PR a
  `development` y después lleva `development` a `main`.

### Qué pasa al fusionar

| Al fusionar en | Base de datos | Funciones de borde | Aplicación |
|---|---|---|---|
| `development` | `.github/workflows/deploy-staging.yml` corre `supabase db push` contra staging | El mismo workflow las despliega en staging | Vercel publica la vista previa de `development` |
| `main` | La integración de Supabase con GitHub aplica las migraciones en producción | **A mano**, con autorización | Vercel publica producción |

El proyecto de staging **no** se conecta a la integración de GitHub de Supabase: esa
integración aplica lo que llega a `main`, y conectada a staging le aplicaría lo de
producción.

### Secretos de GitHub (Settings → Environments → `staging`)

| Secreto | Qué es |
|---|---|
| `STAGING_DB_URL` | La cadena del **Session pooler** de staging (puerto 5432), con la contraseña codificada. No la conexión directa: es solo IPv6 y GitHub Actions no la alcanza |
| `STAGING_PROJECT_REF` | `llfjupjvxucdjwezfpeq` |
| `SUPABASE_ACCESS_TOKEN` | Token personal de la cuenta **dueña del proyecto de staging** (que no es la misma de la CLI de esta máquina) |

El workflow se detiene si cualquiera de los tres apunta a producción.

### Variables de Vercel

Cada variable vive en **un** entorno: ninguna se comparte entre Production y Preview.

- **Production**: los valores reales (Supabase de producción, Siigo, Resend, Pibox, Mapbox,
  `CRON_SECRET`).
- **Preview** (todas las vistas previas: `development` y cada PR): Supabase de staging,
  `PIBOX_DRY_RUN=true`, `CRON_SECRET` y `PIBOX_WEBHOOK_SECRET` propios, y Pibox, Mapbox y
  Resend con los mismos valores de producción (Pibox solo cotiza). **No llevan** Siigo ni
  ZonaPagos.
- `METEOR_MCP_TOKEN`: el token con el que Meteor llama a `/api/mcp` y consulta los avisos del pedido
  para WhatsApp (`/api/meteor/avisos`, tabla `whatsapp_events`) (48 caracteres o más,
  distinto por entorno). Sin ella el MCP responde 503. Por ahora solo en Preview.
- `METEOR_WHATSAPP_BUYERS_NUMBER` y `METEOR_WHATSAPP_SELLERS_NUMBER`: las dos líneas de WhatsApp de
  Meteor (compradores y tenderos), a las que el usuario manda el código que verifica su teléfono
  (`lib/phone/verification.ts`): +57 312 635 5225 y +57 313 744 5344. Sin la que le toca,
  verificar responde 503.
- `METEOR_MEDIA_HOSTS`: los dominios del almacenamiento de medios de Meteor, separados por coma, desde
  los que el MCP descarga las fotos de un caso (`lib/mcp/media.ts`: solo https; una redirección se sigue
  a mano, hasta dos saltos, y cada destino tiene que estar en la lista). Su enlace permanente
  (`api.met.meteor.com.co`) redirige a una URL firmada de su Supabase (`cxabyznqncjjnxaerssj.supabase.co`):
  van los dos. Sin ella no se acepta ninguna foto por el chat.

- `NEXT_PUBLIC_MET_CHAT_TOKEN_COMPRADORES` y `NEXT_PUBLIC_MET_CHAT_TOKEN_COMERCIOS` (tokens públicos de los chats de
  Carolina, `wgt_live_…`) y `MET_CHAT_SECRETO_COMPRADORES` y `MET_CHAT_SECRETO_COMERCIOS` (sus secretos, solo servidor).
  Sin el token o el secreto, ese chat no se carga. Meteor solo habilita mercamesa.com, www y staging: en local el script
  carga pero el widget responde «dominio no permitido».
- `NEXT_PUBLIC_META_PIXEL_ID`: el píxel de Meta (Facebook e Instagram), solo dígitos. **Solo en
  Production**: sin ella, Preview y local no cargan el píxel ni le mandan visitas de prueba a Meta. Lo carga
  `features/analytics/components/MetaPixel.tsx` en `app/layout.tsx`, y cuenta una visita también al cambiar de
  pantalla sin recargar.

Al agregar una variable nueva, se crea dos veces —una por entorno— con el valor que
corresponda. Hasta octubre de 2026 las de Supabase y Resend estaban compartidas y cada
vista previa escribía en la base de producción; no volver a marcar las dos casillas.

La CLI de Vercel de esta máquina tiene la sesión de otro cliente. La de MercaMesa está en
una configuración aparte: `vercel <comando> --global-config "$HOME\.vercel-mercamesa"`.
Las variables marcadas «sensitive» con prefijo `NEXT_PUBLIC_` no se pueden editar desde el
panel (pide pasarlas a «Config»); se cambian por la API de Vercel.

### Datos de staging

Staging es una **copia completa de producción**: datos personales reales, y las cuentas
entran con su contraseña de producción. Por eso Pibox está simulado, las tareas
programadas que llaman hacia afuera están apagadas (`supabase/seed/post.sql`) y a terceros
(Meteor) no se les dan llaves de la base de staging.

**El correo sí sale desde staging, a cualquier destinatario** (decisión de octubre de 2026,
para probar invitaciones y códigos de ingreso). Como los correos de la base son reales, una
prueba en staging puede escribirle a un cliente: probar con cuentas propias, no con pedidos
o PQRS de clientes copiados de producción.

```
pnpm db:pull-data              # copia reciente de producción
pnpm staging:refresh           # muestra qué va a hacer
pnpm staging:refresh --si      # BORRA staging y lo recarga (esquema, datos, Vault)
pnpm staging:sync-storage      # imágenes, desde la caché de supabase/.storage-cache
```

Leen `.env.staging` (fuera de git; plantilla en `.env.staging.example`) y se niegan a
correr si alguna URL apunta a producción.

### Pendiente en staging

- `call_edge_cron` tiene escrita la URL de producción; hay que leerla de Vault antes de
  encender ahí la sonda de pagos.
- Cómo se paga en staging: comercio de pruebas de ZonaPagos, si existe; si no, habilitar
  ahí el simulador de `pnpm local:pay`.
- Las pruebas de punta a punta (Playwright) contra staging.

---

## Componentes compartidos (`components/ui`)

`components/ui/` es la librería de UI compartida entre features. Antes de crear un
componente nuevo, **revisa si ya existe algo reutilizable ahí**. Para mezclar clases de
Tailwind está `cn()` en `lib/utils/cn.ts`: úsalo en vez de concatenar strings.

Inventario actual:

- `button.tsx` — `Button` (variantes, tamaños y `loading`, que también lo deshabilita).
- `badge.tsx` — `Badge`, la etiqueta de estado.
- `form-fields.tsx` — `Input`, `Select` y `Textarea` con la misma etiqueta y el mismo
  borde, para que un formulario que los mezcla no se vea a dos aguas.
- `step-bar.tsx` — `StepBar`, los pasos numerados de un formulario largo.
- `skeleton.tsx` — `Skeleton` (bloque gris con la forma de lo que va a llegar; pulsa solo sin «reducir movimiento») y
  `SkeletonRegion` (anuncia la carga a lectores de pantalla). Cada tarjeta tiene su esqueleto al lado, con sus mismas
  medidas (`StoreCardSkeleton`, `ProductCardSkeleton`, `OfferCardSkeleton`), y la tabla, `table/components/TableSkeleton.tsx`.
  Se usan en vez de un texto «Cargando…».
- `modal/` — `Modal` genérico (portal + animación + bloqueo de scroll).
- `confirm-modal/` — `ConfirmModal`, diálogo de confirmación sobre `Modal`.
- `tour/` — `Tour`, recorrido guiado: oscurece la pantalla, deja a la vista el `[data-tour="…"]` de cada paso
  (`hooks/useTourTarget.ts`) y lo explica en una burbuja. Sin objetivo, o si no se ve, el paso sale centrado. No sabe de
  roles ni rutas: lo usa `features/onboarding` (ver «Recorridos guiados»).
- `table/` — tabla reutilizable, ya dividida en `components/Table.tsx`, `hooks/useTable.ts`
  y `types/index.ts`. Es la referencia a seguir para cualquier componente de UI con algo
  de lógica propia.
- `editable-grid/` — `EditableGrid`, tabla que se edita como una hoja de cálculo: escribir
  sobre la celda, flechas/Tab/Enter/Escape (`hooks/useGridNavigation.ts`), pegar desde
  Excel, celdas cambiadas y con error resaltadas. No valida, no guarda ni ordena: lo hace quien la usa.
  Ordenar por columna: `sortable` en la columna y `sortKey`/`sortOrder`/`onSort`, como `Table`; en el
  navegador con `sortRows()`/`nextSort()` de `lib/utils/sort-rows.ts`, o en el servidor si la tabla
  pagina allá (catálogo maestro, `MASTER_SORT_FIELDS`). Se ordena por lo guardado, no por lo que se
  está escribiendo.
  Para editar filas que ya existen, `hooks/useGridDrafts.ts` pone lo común (borradores, qué cambió,
  errores, pegar respetando el orden de las columnas, guardar en lote, aviso al salir) y
  `components/GridSaveBar.tsx` la barra de Guardar/Descartar y `components/GridPager.tsx` la paginación
  (filas por página); las reglas van en `lib/`. Ejemplos:
  - categorías (`lib/categories/batch.ts`);
  - precios de tienda: `PriceGrid` de `features/store-products/`, que usan el tendero y Inventarios
    consolidados (`lib/store-products/price-grid.ts`, `PATCH /api/store-products/batch`, deja cada
    cambio de stock en la bitácora). En Inventarios también se edita la categoría, que es del
    catálogo maestro: se guarda aparte por `PATCH /api/products/batch` (`splitCategoryChanges`);
  - catálogo maestro (`lib/catalog/master-grid.ts`, `PATCH /api/products/batch`).
  Lo pegado se lee con `lib/utils/pasted-cells.ts`.
  Un archivo importado entra igual que lo pegado, con `applyCells` de `useGridDrafts`: queda como cambio
  sin guardar y se guarda con el mismo «Guardar». Ejemplo: «Exportar / Importar Excel» de los productos
  del tendero (`lib/store-products/price-workbook.ts` arma y lee el archivo; `price-import.ts` decide qué
  cambió). El borrador guarda los números ya normalizados («2.125»): se leen tal cual, no otra vez con
  `parseNumber`, que tomaría ese punto como de miles.
- `shell/` — layout de shell (sidebar, permisos), dividido igual en `components/` y
  `hooks/usePermissions.ts`. El `Sidebar` es responsive: a partir de `lg` (1024px) es el
  riel colapsable de siempre (`collapsed`/`w-20`/`w-64`); por debajo de `lg` se ignora
  `collapsed` y pasa a ser un drawer a todo el ancho que se despliega desde abajo del
  Topbar (`mobileOpen`/`onMobileClose`), con backdrop y cierre automático al navegar.
- `business-hours/` — editor de horarios de tienda.
- `image-viewer/` — `ImageViewer`, una foto en grande a pantalla completa con zoom al tocarla
  (`hooks/useImageZoom.ts`). Lo usa la tarjeta del producto.
- `product-thumb.tsx` — `ProductThumb`, la miniatura de un producto en un renglón (pedido, lista de compras), con
  reserva si no hay foto o no carga. La foto de un producto de pedido sale de `orderItemImageUrl()`
  (`lib/orders/item-image.ts`) y su cantidad con unidad, de `orderItemQtyLabel()`.
- `map-picker/` — selector de ubicación en mapa (Leaflet).
- `quantity-stepper/` — stepper de cantidad.
- `category-scroller.tsx`, `searchable-select.tsx` — componentes de un solo archivo,
  sin estado/lógica compleja propia.
- `brand-logo.tsx` — `BrandLogo` (símbolo + «MercaMesa») y `BrandSymbol`. Es el
  único logo: no usar imágenes sueltas del logo.
- `stamp.tsx` — sellos de la marca: descuento (arcilla), ahorro (lima), tinta.
- `floating.tsx` — producto flotando en bucle (ver «Marca» abajo).

Convención para agregar uno nuevo:

- Componente simple y autocontenido (sin hook propio) → un solo archivo
  `components/ui/mi-componente.tsx`.
- Componente con lógica, tipos o subcomponentes propios → carpeta
  `components/ui/mi-componente/` con `components/`, `hooks/`, `types/` según haga falta
  (sigue el patrón de `table/` y `shell/`, no el de un archivo gigante).
- Si el componente es específico de una sola feature (no se reutiliza en otra parte de
  la app), **no va en `components/ui`** — va en `app/<feature>/components/`.

### Responsividad

- `useMediaQuery(query)` (`features/layout/hooks/use-media-query.ts`) — hook
  compartido para condicionar lógica en **JS** al viewport (SSR-safe: devuelve `false`
  hasta hidratar). Úsalo en vez de escribir `window.innerWidth`/`matchMedia` a mano o
  crear otro hook de breakpoint. Para estilos puros, usa las utilidades responsive de
  Tailwind (`sm:`/`md:`/`lg:`) directamente en el JSX — el hook es solo para decisiones
  que no se pueden expresar en CSS (p. ej. qué handler dispara un botón según el tamaño
  de pantalla).
- Breakpoint oficial desktop/móvil para el shell de navegación: **`lg` (1024px)**
  (`useMediaQuery('(min-width: 1024px)')`), igual al que ya usa `Topbar` para ocultar
  texto secundario.
- Patrón de panel off-canvas (drawer): overlay `fixed inset-0 z-40 bg-black/40` +
  panel con `translate-y`/`translate-x` + `transition-all duration-300`, que se cierra
  al tocar el backdrop o al navegar. Es el patrón de `Sidebar` (ver arriba) — replícalo
  para cualquier otro menú/panel off-canvas en vez de inventar una variante nueva.

---

## Invitaciones

El correo de una invitación (comercio, dueño de un comercio nuevo, patinador, logística, administrador) lleva un enlace de
MercaMesa: `invitationUrl(origin, invitations.token)` → `/accept-invite?invitacion=<token>`
(`lib/auth/invite-link.ts`). Vale lo que `invitations.expires_at` (7 días) y un reenvío conserva el mismo enlace.

- La página muestra `InvitationGate`: a qué la invitaron y «Aceptar invitación». Recién ahí
  `POST /api/auth/invitations/[token]` (`lib/auth/open-invitation.ts`) genera el enlace de Supabase con
  `generateInviteLink` y la lleva a él. Vuelve con la sesión al formulario de siempre.
- **El enlace de Supabase no va en el correo:** vence a la hora y cada llamada anula el anterior. Así era hasta diciembre
  de 2026, y los comerciantes veían «Enlace inválido o expirado» al abrir un correo de hacía horas o uno anterior a un
  reenvío.
- A un correo que ya tiene perfil no se le genera enlace de acceso: se le pide entrar con su contraseña
  (`invitationLinkState`, `lib/auth/invitation-link-rules.ts`).

## Identificación de la tienda

`stores.identification_type_id`, `document_number` y `document_dv`: NIT, cédula u otro tipo de
`identification_types`. Opcional; la editan el admin (`StoreModal`) y el tendero (perfil de la tienda),
con `StoreIdentificationFields` de `features/stores`. Las reglas están en `lib/stores/store-identification.ts`:
con NIT o RUT el DV se escribe y se comprueba, no se calcula. No es pública (`lib/stores/public-store.ts`).

## Horario de festivos

`stores.holiday_hours`: un horario para todos los festivos de Colombia.
- `null` es igual que el día de la semana.
- Si no, `{ is_closed, open_time, close_time }`, validado con `isValidHolidayHours`.

La app calcula sola cuáles días son festivo (`lib/stores/colombian-holidays.ts`: Ley Emiliani y Pascua). No se
cargan a mano.

`openStatus(hours, now, holidayHours)` (`lib/stores/business-hours.ts`) lo usa. Por eso respetan el festivo:
- el encabezado de la tienda;
- su tarjeta;
- `consultar_cobertura` del MCP.

Lo editan, con `WeeklyHoursEditor`:
- el admin, en `StoreModal`;
- el tendero, en Ajustes → Horario.

Las plazas usan el mismo editor sin festivos.

## Domiciliario propio del comercio

Un comercio puede entregar con su propio domiciliario (`stores.own_delivery`). En ese caso MercaMesa no pide Pibox y
el domiciliario no tiene cuenta en la plataforma. Lo configuran el admin (`StoreModal`) y el comerciante (Ajustes →
Domicilios), con `StoreOwnDeliveryFields` de `features/stores`.

- **Valor:** `own_delivery_fee` es fijo y 0 es gratis.
- **Quién lo cobra** (`own_delivery_collection`):
  - `mercamesa`: va en el total y se le dispersa completo en la liquidación. MercaMesa no cobra comisión sobre él.
  - `outside`: el comprador lo paga al recibir y no entra al total.
- **Nunca multicomercio:** `pickup_group` pasa a `propio:<id>`.
- **Cobertura:** solo su ciudad, la suya o la de su plaza (`deliveryCityOf`).
- **El pedido copia** `delivery_mode = 'store'`, `store_delivery_fee` y `store_delivery_collection`, así que cambiar
  el comercio no afecta los pedidos en curso. `delivery_fee` queda en 0: es solo el de Pibox.
- **Reglas:** en `lib/delivery/own-delivery.ts`, con pruebas.
- **Cotización:** `quoteOrderDelivery` (`lib/pricing/delivery-quote.ts`) la usan la canasta, `createOrder` y la
  cobertura del MCP.
- **Estados:** «Preparando» → «En camino» → «Entregado», sin «Listo Recogida» (`checkTransition(..., mode)`).
  `requestDeliveryForStoreOrder` rechaza estos pedidos.
- **Factura:** «Domicilio» lleva solo lo de MercaMesa. El domicilio del comercio cobrado con el pedido va como línea
  de terceros: «Domicilio del comercio», con el código de «Productos de terceros».
- **Liquidación:** `payoutDeliveryAmount`.

## Pedido mínimo

Hay dos:

- **Por producto:** el mayor entre `store_products.min_order_qty` y `wholesale_min_qty` (`productMinQty`), en la unidad
  del producto. Un comercio mayorista vende «desde 20 kg» de cada cosa. 1 o menos es sin mínimo, y un decimal sube al
  entero siguiente (`minQtyOf`). El comerciante lo pone en «Mín. mayorista» de su tabla, que es la columna que ve, o en
  «Cantidad mínima por pedido» (Mis productos, la columna «Pedido mínimo» del Excel). El admin, en el catálogo.
- **Del pedido completo:** el valor de MercaMesa, `order_min_price` de `pricing_settings_history` (Parametrización →
  Pedido Mínimo), sobre el subtotal de todos los productos. **No se pide si el pedido trae algún producto con mínimo
  propio** (`exemptFromOrderMinimum`): ese comercio vende por cantidad.

Detalles:

- **Reglas:** `lib/orders/product-minimum.ts`, puras y con pruebas.
- **Quién decide:** `assertMinimumPurchase`, al crear el pedido y también por el MCP. Responde `below_product_minimum`
  o `below_minimum`. La venta de mostrador no tiene mínimos.
- **La vitrina** expone `min_order_qty` y `wholesale_min_qty` en `vitrina_productos`; `toStorefrontItem` ya entrega el
  mínimo combinado en `min_order_qty`.
- **Al agregar:** la tarjeta y la página del producto lo agregan con su mínimo (`initialQty`) y el contador no baja de
  ahí. Si las existencias no alcanzan el mínimo, no se puede agregar.
- **La canasta** avisa en la línea y bloquea «Continuar».
- **Listas de compras:** suben la cantidad al mínimo.
- **MCP:** responde `cantidad_minima`.

**Máximo de comercios por pedido:** `order_store_limit_history` (Parametrización → Reglas del pedido, de 1 a 50; la
fila más reciente manda), con `loadMaxStoresPerOrder` (`lib/orders/store-limit-settings.ts`). Lo aplica
`buildOrderDraft`; la canasta lo lee una vez por sesión (`useCartState().maxStores`) para avisar antes, y Carolina lo
recibe en `reglas_de_compra`.

El mínimo por comercio en valor y peso (`stores.min_order_price`, `min_order_weight_kg` y `order_min_weight_kg`) duró una
versión. El cliente quería «20 kg de cada producto», no un total por comercio. Esas columnas ya no se usan y se borran
en una migración aparte.

## Cambio de dirección de un pedido pagado

El comprador puede cambiar la dirección de entrega de un pedido ya pagado: «Cambiar» junto a «Entrega en», en la
tarjeta de Mis órdenes y en «Ver detalles» (`ChangeAddressLink` y `ChangeAddressModal`, `features/orders`).

- **Ventana:** los minutos de Parametrización → Cambio de dirección (`address_change_settings_history`, 5 por defecto, de
  1 a 30), desde `orders.paid_at`. Se cierra antes si la reserva de Pibox tiene conductor **ahora** (en camino,
  recogiendo o con el paquete); una relanzada que vuelve a buscar sí deja. Reglas puras en
  `lib/orders/address-change-rules.ts`.
- **Pibox no edita reservas:** si hay una buscando conductor se cancela y se pide otra a la dirección nueva. La compra no
  se cancela.
- **Plata** (`order_address_changes`, `lib/orders/address-change.ts`):
  - más caro: queda `pendiente_pago` y se paga la diferencia por ZonaPagos (`zonapagos-inicio` con `cambioId`;
    `payments.address_change_id`). Hasta que se aprueba, el pedido sigue con la dirección de antes. El trigger del pago
    lo pasa a `por_aplicar` y le encola su factura aparte (`siigo_address_change_invoices`, una línea «Domicilio»);
  - más barato: se aplica ya y lo que sobra va a saldo (`order_refunds.origin = 'address_change'`, con su nota crédito);
  - si al aplicarlo ya hay conductor, o hubo un cambio más nuevo, queda `rechazado` y lo pagado vuelve como saldo.
- **Quién aplica:** la página del estado del pago (`?cambio=`) y, de respaldo, `/api/pibox/sync`, que también vence los
  que no se pagaron en 30 minutos. `resolver_cambio_de_direccion` resuelve en la base con bloqueo; solo quien lo resolvió
  toca Pibox.
- `orders.delivery_fee` y `total` no cambian: lo cobrado aparte va en `address_change_fee` y Contabilidad lo cuenta en
  `moneyFlow`. Con domiciliario propio del comercio la tarifa es fija: solo se comprueba la ciudad.
- En local: `pnpm local:pay <código>` sobre un pedido pagado paga el cambio pendiente.

## Saldo a favor y pasarela

El saldo se aparta al crear el pedido (`reserve_order_credit`, `least(saldo, total)`) y queda en
`orders.credit_applied`. ZonaPagos cobra `total - credit_applied`, leído del pedido y nunca del navegador:
`supabase/functions/_shared/zonapagos-cobro.ts` arma el cobro de `zonapagos-inicio` y de `zonapagos-pago-token`, y lo
prueba `lib/payments/zonapagos-cobro.test.ts`. La canasta muestra lo mismo con `creditPreview`
(`lib/pricing/credit-preview.ts`).

Un reintento con el mismo carrito reutiliza el pedido pendiente que ya tiene el saldo apartado
(`reusableMatchesCredit`, `lib/orders/create-order.ts`): en ese momento el saldo disponible es 0 porque está en ese
pedido. Mirar el disponible creaba otro pedido sin saldo y la pasarela cobraba el total. Por lo mismo la canasta manda
`use_credit` tal como lo marcó el comprador (`creditRequested`), sin mirar el saldo que ve: cuánto se aplica lo decide
el servidor.

**La canasta no se vacía al ir a ZonaPagos:** si el comprador vuelve porque le faltó algo, la encuentra como la dejó.
Con la misma canasta, volver a confirmar cae en el mismo pedido (`findReusableOrderId`). Lo comprado sale cuando el
pago se aprueba, por cualquier vía (página de estado, sonda, pago con token), con el trigger
`vaciar_canasta_al_aprobar`: borra los renglones activos del comprador con productos de ese pedido. Mientras haya un
pedido por pagar, la canasta avisa que no pague dos veces.

## Cancelar un pedido o una línea

El comercio (cualquier persona de su equipo), el admin y el superadmin, desde el detalle del pedido, mientras la parte
siga en el local y pagada (`CANCELABLE_PART_STATUSES`, `lib/orders/cancel-part-rules.ts`):

- **Una línea, o parte de su cantidad** («No lo tengo»): `POST /api/store-orders/[id]/cancel-item`
  (`lib/orders/cancel-order-item.ts`).
  - Al comprador se le abona como saldo lo que pagó por eso, con su parte de comisiones; ni domicilio ni mensajes,
    porque el pedido sí sale.
  - La devolución es `origin = 'item_cancel'` y `liable = 'store'`: el `store_charges` resta en la dispersión lo que el
    comercio no entregó, porque la parte se le paga por su subtotal.
  - `order_items.cancelled_quantity` guarda lo cancelado, para que nadie lo empaque; lo ven el comercio, el comprador y
    el MCP (`cantidad_cancelada`).
  - Aviso a Meteor: `producto_cancelado`.
  - Si era lo último que quedaba de la parte, se cancela la parte entera (abajo).
- **La parte entera, o el pedido si es de un solo comercio**: `POST /api/store-orders/[id]/cancel`
  (`lib/orders/cancel-store-part.ts`).
  - Las líneas entran con lo que les queda.
  - Si ya no sale nada, se devuelve todo lo que falte del pedido, con domicilio, y el pedido queda cancelado.
  - Los descuentos de las líneas canceladas antes se anulan: esa parte ya no se paga.
  - Si hay domiciliario de Pibox sin el paquete, se cancela antes (`decideCourierOnCancel`); con el paquete, no deja.
- **Siempre:** toda devolución encola su nota crédito. Si antes ya se devolvió algo, la de «pedido completo» va como
  parcial y cuadrada con lo que faltaba (`refund-to-credit-note.ts`).

**El comprador y MercaMesa** cancelan por `cancelOrder` (`lib/orders/cancel-order.ts`): el comprador desde «⋯ Más» de su
tarjeta en Mis pedidos (`POST /api/orders/[id]/cancel`, `BuyerCancelOrderModal`) o con Carolina (`cancelar_pedido` del
MCP, que decide el alcance con `planBuyerCancel`: código del pedido, entero; de una parte, solo ese comercio), el admin y el superadmin desde el
detalle (`POST /api/admin/orders/[id]/cancel`, con motivo). Qué se puede lo deciden `buyerCancelOptions`,
`canCancelUnpaid`, `canCancelPaidPart` y `canCancelWholeOrder` (`cancel-part-rules.ts`).

- **Sin pagar:** siempre el pedido entero, con `cancelar_pedido_sin_pagar` (`orders.cancelled_at/by` y `cancel_reason`).
  No deja con un pago `processing` en curso. El saldo apartado vuelve solo (`fn_order_credit_guard`), y si el pago se
  aprueba después, las partes vuelven a `confirmed`, como en uno vencido. El comercio no cancela un pedido sin pagar.
- **Pagado:** el comprador, mientras la parte siga en «Confirmado» o «Pagado» (`BUYER_CANCELABLE_PART_STATUSES`); el
  admin, como el comercio. Pasa por `cancelStorePart` con `by`: lo del comprador queda como `origin = 'buyer_cancel'`
  (`estado_pago`: `cancelado_por_comprador`). Lo pagado va a saldo a favor, no a la tarjeta, y se le dice antes.
- El equipo del comercio recibe aviso en la campana cuando cancela el comprador o MercaMesa (`storeCancelNotice`).
- **Quién y por qué** quedan en la parte (`store_orders.cancelled_at/by`, `cancel_actor` y `cancel_reason`, el motivo
  limpio; «Por WhatsApp» va solo en la nota del historial con `via`) y, si se cancela todo de una vez, en el pedido
  (`orders.cancel_actor`). Lo lee el aviso `parte_estado` de Meteor (`cancelacion`).
- **Una cancelación, un aviso:** al cancelar todo el pedido de una vez, las partes dejan su historial con
  `aviso_del_pedido` y no avisan solas; sale uno del pedido (`store_order_id` nulo): `cancelar_pedido_sin_pagar` en la
  base, o `recordWholeOrderCancelAviso` al final de `cancelOrder`.

**Pedido sin pagar:** se puede pagar 24 horas desde que se creó (`public.payable_until`), aunque el comprador salga de la
pasarela; `expire_unpaid_orders` lo vence después, pero no con un pago `processing` abierto. Mientras tanto,
«Modificar pedido» (`useEditUnpaidOrder`, `POST /api/orders/[id]/edit`, `lib/orders/edit-unpaid-order.ts`) lo cancela y
pone sus productos en la canasta, reemplazando lo que hubiera, con la lectura de «Recomprar». No le avisa a Meteor: `cancelOrder` con `silent`, que llega a `cancelar_pedido_sin_pagar` como `p_avisar = false`. Lo decide `canEditUnpaid`:
sin pagar, sin partes avanzadas y sin pago en curso (un intento rechazado no cuenta). Con un pago en curso, la tarjeta lo
dice y no se modifica ni se cancela.

## Eliminar la cuenta

El comprador (minorista o mayorista) elimina su cuenta en Perfil → Mi Cuenta, con contraseña y un código al correo
(`DeleteAccountModal`, `POST /api/profile/account-deletion`). Comerciantes y equipo siguen por PQRS. Se suprime con
`anonymizeAccount`: pedidos y facturas se conservan.

- **Bloquea:** un pedido sin terminar o una solicitud ya abierta (`lib/accounts/self-deletion-rules.ts`).
- **Con saldo a favor no se suprime nunca**, por ningún camino: `anonymizeAccount` responde `tiene_saldo`. Al comprador
  no se le pide cuenta bancaria; el dinero se le devuelve por fuera.
  - **El comprador:** queda una solicitud `pendiente_pago` en `account_deletion_requests` (con su contacto copiado) y la
    cuenta inactiva (`user_deactivations`) para que no gaste el saldo. Contabilidad recibe aviso en la campana.
  - **Contabilidad → Devoluciones:** «Registrar devolución» con la referencia del pago. `registrar_devolucion_de_saldo`
    descuenta el saldo entero (`buyer_credit_movements.kind = 'withdrawal'`) y después se suprime la cuenta
    (`lib/accounts/deletion-requests.ts`). «Cancelar» reactiva la cuenta con su saldo.
  - **Superadmin** (Usuarios → «Suprimir datos»): con saldo pide la referencia y hace lo mismo en un paso.
  - **Cierre por inactividad:** con saldo no cierra; abre la solicitud con `origin = 'inactividad'`.
- La solicitud se conserva después de la supresión como constancia contable.

## Listas de compras

`shopping_lists` y `shopping_list_items`: listas del comprador. Cada renglón es un producto de una tienda
(`store_products`) con su cantidad, como la canasta. Se llenan desde las tarjetas de producto y de oferta
(`AddToListButton`) o desde un pedido («Guardar como lista»). Se editan en Perfil → Mis listas.

- La lógica está en `lib/shopping-lists/`: `rules.ts` (pura, con pruebas) y `shopping-lists.ts` (consultas).
  Los renglones salen con el precio de hoy por `loadStorefrontByIds`, la misma consulta de la vitrina.
- **Pasar a la canasta**: `planCartFromList` decide qué entra con las reglas de la canasta (un solo punto de
  recogida, máximo de tiendas, existencias, máximo de la oferta). El producto se arma con `toCartProduct`
  (`features/products/utils/cart-product.ts`), el mismo de la tarjeta.
- **Compartir**: `share_token` (null es «no compartida»). `/lists/<token>` la muestra en solo lectura a
  cualquier usuario con sesión, que puede guardarse una copia o pasarla a su canasta. Las políticas solo dejan
  al dueño; la compartida la lee el servidor con la llave de servicio, después de buscar el token. Del dueño
  solo sale el primer nombre.

## Página del producto

`/products/[id]` (el id de `store_products`) muestra lo que la tarjeta no alcanza: la descripción del
catálogo, la foto con zoom, la tienda, «Comprar ahora» (lo agrega y abre la canasta) y sugeridos de la
misma tienda y de otras. Lee con `loadProductDetail` (`lib/store-products/product-detail.ts`), que pasa
por la misma consulta de la vitrina: lo que la vitrina no muestra da 404. La tarjeta y la página
comparten el precio y el agregar a la canasta (`useProductCart`, `lib/offers/display-price.ts`). El
enlace para compartir apunta a esta página; `?product=<id>` en la tienda sigue sirviendo para los viejos.

## Dispersiones: regenerar el archivo

Una liquidación aprobada puede volver a generar su `.txt` («Regenerar archivo» en Contabilidad →
Dispersiones; `lib/payouts/regenerate-file.ts`). Es para cuando el banco rechazó el archivo, o no se
subió, por un dato malo de la cuenta de una tienda: la tienda registra la cuenta corregida, se verifica,
y el archivo sale con la cuenta verificada vigente de cada tienda (`payout_items.bank_account_id` pasa a
ella). Mismos pedidos y montos, mismo nombre; queda `file_regenerated_at/by`. Si el banco ya pagó alguna
línea, no se usa: pagaría dos veces. Con alguna orden ya marcada como pagada, no deja (`blocksRegeneration`).

## Dispersiones: marcar como pagado

En el detalle de una dispersión aprobada, cada orden se marca como pagada cuando el banco la pagó: unas o «todas»
(`POST /api/admin/payouts/[id]/paid`, `lib/payouts/mark-paid.ts`). Lo hace la función SQL `marcar_dispersion_pagada`:
`payout_items.paid_at/by` y `paid_batch` (un clic). Los descuentos del comercio se marcan con su primera orden, porque el
banco le paga una línea. Cada clic avisa al equipo del comercio en la campana y por Meteor (`pago_al_comercio`).

- Lo ven el admin, el superadmin y el comercio (`PayoutStatusCard` en `OrderDetailModal`, por
  `GET /api/store-orders/[id]/payout`); el comprador no.
- «Pagado» en la liquidación del comercio (`store-statement.ts`, `liquidacion_del_tendero`) es `paid_at`; lo aprobado sin
  marcar es «en proceso». Las dispersiones aprobadas antes de esto quedaron pagadas en su fecha de aprobación.

## Contabilidad → Pagos: detalle de un pago

Un clic en una fila abre `PaymentDetailModal` (`GET /api/admin/accounting/payments/[orderId]`,
`lib/accounting/payment-detail.ts`): el desglose del cobro, cada comercio con su historial, devoluciones y dispersión, el
saldo a favor ligado al pedido, y «a dónde fue la plata» (`moneyFlow`, `payment-detail-rules.ts`, con los pedidos reales
de producción en sus pruebas). Separa lo **cobrado sin destino** (partes canceladas sin devolución: hay que devolverlo) de
lo que **asume MercaMesa** (devoluciones de algo que igual se le paga al comercio o a Pibox). Un pedido sin pago aprobado
no reparte nada.

## Dispersiones: pago de prueba

Antes de pagarle pedidos a una cuenta, se le envía un pago pequeño (`payout_settings_history.test_amount`, $1 por defecto,
en Parámetros) para comprobar que recibe.

- **Validada** es una cuenta con alguna línea de dispersión pagada (`paid_at`), de prueba o normal
  (`lib/payouts/payment-test-rules.ts`). Una corregida es una fila nueva: necesita su propia prueba.
- Mientras no lo esté, sus pedidos quedan retenidos con `sin_prueba_de_pago` (`calcularElegibilidad`).
- «Dispersión de prueba» arma un borrador `payouts.kind = 'test'` con una línea `is_test` por cuenta pendiente
  (`build-test-payout.ts`). Se aprueba y se sube como cualquiera, con el concepto «Prueba de cuenta MercaMesa».
- Cada línea se marca **pagada** (valida la cuenta; campana, sin Meteor) o **«No llegó»** (`marcar_prueba_fallida`, y
  `requestBankAccountCorrection` le pide al comercio corregirla). Una sola prueba viva por cuenta
  (`payout_items_prueba_activa`).

## Dispersiones: revisar una cuenta ya verificada

En Contabilidad → Dispersiones → Cuentas bancarias, una cuenta verificada tiene dos acciones
(`lib/payouts/bank-account-review.ts`):

- **Corregir dato:** se corrige contra el certificado bancario, con una nota obligatoria. La función SQL
  `corregir_cuenta_bancaria` crea una fila nueva:
  - verificada por quien corrige y con la autorización que aceptó el comercio;
  - con `corrected_from` (de qué cuenta sale) y `correction_note`.

  La anterior deja de ser vigente, y los `payout_items` de borradores pasan a la nueva. No se edita en sitio, porque lo
  ya pagado tiene que seguir apuntando a la cuenta a la que se pagó.
- **Pedir corrección:** la cuenta pasa a `rejected` con el motivo, y los pagos se detienen. Si un borrador la incluye,
  aprobarlo se rechaza (`lib/payouts/approval-check.ts`).

En los dos casos el equipo del comercio recibe un aviso en la campana y un correo, que lleva a
`sellerBankAccountPath(storeId)`. Las validaciones de la cuenta son las mismas para el comerciante y para el admin:
`parseBankAccountInput`, en `lib/payouts/bank-account-rules.ts`.

## Pausa de la plataforma

El superadmin puede apagar MercaMesa en Parametrización → Estado de la plataforma: mejoras, fraude, ciberataque,
vacaciones u otro, con un mensaje para la gente y una fecha estimada de regreso (no reabre sola).

- **Estado:** `platform_pause_history`, append-only y sin políticas; la fila más reciente manda. Lo público sale de
  `estado_de_la_plataforma()` (sin la nota interna ni quién la apagó), que puede llamar cualquiera.
- **Quién entra:** solo `superadmin` (`canBypassPause`). Los demás:
  - páginas: van a `/pausa`;
  - API: `503` con `code: 'platform_paused'`;
  - ingreso: `login` y `verify-login-code` los rechazan con el mismo mensaje.
- **Dónde se aplica:**
  - `proxy.ts`, con el estado en memoria 10 s (`loadPlatformStatus`, `lib/platform/`);
  - `createOrder`;
  - el trigger `frenar_pedido_en_pausa` en `orders`, que frena cualquier camino;
  - el MCP: `pauseAwareServer` envuelve `registerTool` y toda herramienta responde `PLATAFORMA_EN_PAUSA`.
- **Siguen funcionando** (`apiAllowedDuringPause`, en `lib/platform/pause-rules.ts`): el ingreso y la salida, ZonaPagos,
  el webhook de Pibox, las tareas programadas, los avisos de Meteor y `/api/platform/status`. **Un webhook nuevo se agrega
  ahí**, o en pausa responde 503.
- **Pestañas abiertas:** `PlatformPauseWatcher`, en el shell, consulta el estado cada minuto: saca a quien no es superadmin
  y al superadmin le muestra una franja roja. `/pausa` vuelve sola al inicio cuando se reactiva.
- Fraude y ciberataque no se nombran en la pantalla pública (`pauseTitle`). Ante un ataque, la pausa no reemplaza rotar
  llaves ni revisar accesos.

## Historial de precios

Cada cambio del precio o del precio mayorista de un producto de tienda queda en `store_product_price_changes`:
quién, cuándo, lo anterior, lo nuevo y desde dónde (`panel`, `tabla`, `whatsapp`, `reversion` o `sistema`). Lo
escribe el disparador `registrar_cambio_de_precio`, así que queda por cualquier camino.

- El actor es `auth.uid()` o, si se escribe con la llave de servicio (el MCP), la columna de paso
  `store_products.price_changed_by`. El origen va en `price_change_origin`. El disparador vacía las dos.
- Quien escriba un precio por un camino nuevo llena las dos columnas. Si no las llena, el cambio queda como
  «sistema».
- La tabla no tiene políticas: se lee y se revierte por el servidor (`lib/store-products/price-history.ts`), después
  de `canManageStore`, que deja pasar al tendero de esa tienda, al admin y al superadmin.
- Revertir pasa por `savePriceBatch`, con sus validaciones, y queda como un cambio nuevo con `reverts_id`. Solo se
  revierte el último cambio de cada campo, y mientras lo guardado siga siendo lo que ese cambio dejó
  (`puedeRevertir`, `price-history-rules.ts`).
- Se ve en `PriceHistoryModal`, de `features/store-products`, desde «Mis productos» y desde Inventarios consolidados.

El tablero del tendero le recuerda tener precios e inventario al día justo después de iniciar sesión, una vez al día
en hora de Colombia y por navegador:

- `LoginModal` deja la marca en `sessionStorage`;
- la regla está en `lib/sellers/stock-reminder.ts`;
- lo muestra `useStockReminder`, en `app/seller/dashboard`.

## Dispersiones: beneficiarios con llave Bre-B

BBVA solo paga a una llave Bre-B inscrita como beneficiario. La inscripción va con otro archivo,
«Crear o eliminar beneficiario con llave» (`lib/payouts/bbva-beneficiary-file.ts`: 92 caracteres con `;`, sin
ejemplo del banco: las suposiciones están en el archivo), desde Contabilidad → Dispersiones → «Beneficiarios
Bre-B» (`lib/payouts/beneficiaries.ts`).

- `store_bank_accounts.bank_beneficiary_status`: `por_inscribir` (al verificar la llave) → `enviada` (al generar
  el archivo) → `inscrita` (el admin confirma lo que respondió el banco; si lo rechazó, vuelve a `por_inscribir`).
  Si la tienda deja de usar una llave enviada o inscrita, queda `por_retirar` y el siguiente archivo la da de baja.
  Una llave verificada de antes, sin estado, cuenta como por inscribir (`estadoInscripcion`, `lib/payouts/breb-key.ts`).
- Ese estado solo lo cambia el servidor (llave de servicio) y el disparador `guard_store_bank_account`: si el
  tendero pudiera, se marcaría inscrito y se saltaría el banco.
- La dispersión deja fuera a la tienda con llave sin inscribir (`llave_sin_inscribir` en `build-draft.ts`).
- Una llave nueva es de celular o de cédula, solo números (`validarLlave`, en `parseBankAccountInput`); se guarda
  `breb_key_type`. En las de antes, y en la corrección del admin, el tipo se deduce (`tipoDeLlave`) y la que no encaja
  no se puede inscribir: el comercio registra otra.
- **Con el pago de prueba:** primero la llave se inscribe y después recibe su prueba (`listaParaPrueba`). Si su prueba
  falla porque no estaba inscrita, no se le pide al comercio corregir la cuenta (`markTestFailed`).
- **Corrección de MercaMesa** (`corregir_cuenta_bancaria`): con la misma llave, la nueva hereda la inscripción y la
  anterior no se da de baja; con otra llave, la nueva queda por inscribir y la anterior por retirar.

## Productos exclusivos de un grupo de tiendas

Un producto del catálogo con `owner_group_id` es de ese grupo. Solo las tiendas del grupo lo pueden
vender (`lib/catalog/visibility.ts`), y **la base se lo asigna solo a cada una**: sin publicar, con
precio 0 y stock 0 (`asignar_productos_de_grupo` y sus triggers en `catalog_products` y `stores`). La
tienda le pone precio y lo publica.

Nada se publica con precio 0: lo impide el `check` `store_products_publicado_con_precio`, y la
aplicación lo dice antes con `publishesWithoutPrice()` de `lib/store-products/price-grid.ts`.

## Pedidos de varias tiendas, patinador y logística

Un comprador puede juntar en un pedido tiendas de una misma plaza que despachan desde
ella (`stores.pickup_group`). Ese pedido (`orders.fulfillment = 'consolidated'`) tiene una
parte por tienda y sale con **un solo mensajero** desde la bahía de la plaza.

Cada plaza decide cómo se junta (Plazas → detalle → «Pedidos de varias tiendas»):

| Plaza | Lleva cada parte | La recibe | Se pide el mensajero cuando… |
|---|---|---|---|
| patinador + logística | patinador | logística | logística recibió todas |
| solo logística | el tendero | logística | logística recibió todas |
| solo patinador | patinador | domiciliario | el patinador marca «Entregado en bahía» |
| ninguno | el tendero | domiciliario | la última tienda marca «Listo Recogida» |

- Las reglas están en `lib/orders/consolidation.ts` (puras, con pruebas). El pedido **copia** la
  configuración de la plaza al crearse: cambiarla no afecta a los que están en curso.
- **Regresar una parte a un estado anterior** (corrección manual) va por `POST /api/store-orders/[id]/revert`
  (`lib/orders/revert-store-order.ts`). Si vuelve a antes de «Listo Recogida» y hay un mensajero pedido
  (el de la parte o el del pedido entero), primero lo cancela en Pibox, usando el id relanzado si lo hay
  (`decideCourierOnRevert`, `lib/orders/revert-courier.ts`). Si el conductor ya tiene el paquete, no deja
  regresar. `revert_store_order_status` solo la ejecuta el servidor (`p_actor`). Antes se llamaba desde el
  navegador y en MM-2026-001100 llegaron conductores a una tienda cerrada.
- **Patinador** (rol `runner`, `/runner`) y **logística** (rol `logistics`, solo
  `/admin/orders`, donde ve la bahía de su plaza) son por plaza: `marketplace_staff`, que
  no tiene políticas y solo lee el servidor (`lib/marketplace-staff/`). Los invita el admin
  desde la plaza (`invitation_type = 'marketplace_member'`).
- Logística solo tiene `read`, `receive` y `dispatch` sobre las órdenes: no el `update`
  general. Sus rutas (`app/api/logistics`) exigen esos permisos y que el pedido sea de su
  plaza.
- La **comisión del patinador** (porcentaje de los productos o valor fijo) es informativa:
  no se cobra ni entra a dispersiones.
- El tendero deja **notas de empaque** por parte (`store_orders.packing_notes`); las leen
  el patinador, logística y el domiciliario, en la indicación del paquete de Pibox.
- `orders` y `store_orders` **no tienen RLS**: todo lo del equipo de la plaza pasa por el
  servidor con el cliente de servicio, después de comprobar quién pregunta.
- **Recepción en la bahía** (`lib/logistics/reception-rules.ts`, `bay-reception.ts`): logística ve
  los productos de cada parte y la recibe con al menos una foto (bucket privado `logistica`,
  tabla `store_order_bay_photos`), una observación y la marca de mal estado, que avisa al
  tendero y a los admins sin bloquear el pedido. En un pedido de una sola tienda es «Registrar
  recepción» y el despacho no la espera. Se completa mientras la parte siga en la plaza. La ven
  el tendero de esa parte y el admin en el detalle del pedido; el comprador no.
- **Evidencia del tendero** (`lib/orders/store-evidence-rules.ts`, `store-evidence.ts`): cuando la parte no la
  recibe logística —la plaza no tiene logística, el pedido de varias tiendas no la usa o la tienda despacha
  desde su dirección—, «Listo Recogida» exige al menos una foto del tendero (`StoreEvidenceModal`; lo valida
  `POST /api/store-orders/[id]/status`). Mismo bucket y tabla que las de la bahía, con `source = 'store'`, y
  no cuenta como servicio de logística. El admin puede marcarlo sin foto; Carolina (MCP) todavía no pide fotos.
- **Servicios de logística** (Contabilidad → Logística): un pedido que salió de la bahía y en el
  que logística recibió alguna parte o lo despachó (`orders.logistics_dispatched_at`) cuenta
  uno, el día en que salió en hora de Colombia (`logistics_services_by_day`).
- Las fotos privadas (PQRS, bahía) usan `lib/storage/private-photos.ts`: subida firmada a
  `tmp/<usuario>/` y después a su carpeta. En la interfaz, `PhotoPicker` y `PhotoGrid` de
  `components/ui`.

## Chat de Carolina dentro de MercaMesa

Dos widgets de Meteor: el de compradores (minorista y mayorista) y el de comercios; los demás roles no tienen
(`widgetDelRol`, `lib/meteor-chat/widget.ts`). `CarolinaChat` (`features/meteor-chat`) se monta con el menú
(`features/layout/components/Sidebar.tsx`) y le da al widget `getToken`, que pide a `GET /api/chat-carolina/[widget]`
un JWT HS256 de 10 minutos firmado con el secreto del widget (`lib/meteor-chat/token.ts`). Si la sesión con la que se
cargó se cierra, la página se recarga entera.

**A la vista:** `CarolinaCallout` (tarjeta `CarolinaCard`) en Plazas y en el tablero del comercio, solo si el chat cargó
para ese rol (`useCarolinaChat`). La primera vez del día en hora de Colombia, por usuario y navegador, abre el chat sola
(`lib/meteor-chat/auto-open.ts`), salvo que haya un recorrido guiado pendiente. **En celular (≤ 480 px) no se abre
sola**: ahí ocupa toda la pantalla; quedan la tarjeta y la burbuja.

**Celular:** el widget de Meteor escribe el alto del iframe como estilo en línea y eso le ganaba a su propio CSS de
pantalla completa: el panel quedaba bajito y pegado arriba. `ajustarPanelMovil` (`features/meteor-chat/utils`) le
agrega a su shadow DOM una regla `!important` solo para ≤ 480 px. Si Meteor lo corrige en `v1.js`, se quita.
El widget se mide sobre el ancho de la página: si una pantalla se sale del celular (una grilla `grid` sin
`grid-cols-1` que no deja encoger a sus hijos), el chat y todo lo fijo se dibujan más anchos y el navegador achica la
página. Toda grilla que en celular sea de una columna lleva `grid-cols-1`.

Meteor comprueba la firma y llama al MCP con `X-Meteor-Verified-User` (el `sub`): `lib/mcp/request-identity.ts` lo
guarda por petición (después de validar el token del MCP) y `asBuyer` identifica por ese id, sin exigir teléfono
verificado; el `telefono` que mande Carolina no se usa. Sin la cabecera, todo sigue como por WhatsApp.

## Recorridos guiados (onboarding)

Para comprador (minorista y mayorista) y comercio: una bienvenida la primera vez y un recorrido por módulo la primera
vez que entra a él. El «?» del `Topbar` (`HelpTourButton`) repite el de la pantalla; el menú del perfil, la bienvenida.

- **Catálogo:** `lib/onboarding/tours.ts` (puro, con pruebas). Claves, rol, ruta exacta y pasos. Un módulo nuevo del menú
  agrega aquí su recorrido; los textos dicen «comercio», nunca «tienda» (lo comprueba la prueba).
- **Objetivos:** cada paso señala `data-tour="<objetivo>"`. Si el elemento no está, el paso sale centrado. El menú lleva
  `data-tour="menu"` solo cuando se ve (en celular lo lleva el botón que lo abre).
- **Lo visto:** `profiles.onboarding_seen` (claves), por `POST /api/profile/onboarding` con la sesión del usuario
  (`lib/onboarding/seen.ts`). La sesión lo carga como `profile.onboardingSeen`.
- **Quién lo dispara:** `OnboardingProvider` (`features/onboarding`), en `app/app-shell.tsx`. Espera a `LegalGate`
  (`onBloqueaChange`) y 600 ms a que la página pinte. `useOnboarding().pendiente` frena la apertura sola de Carolina.
- `/seller/onboarding` (registro del comercio) no tiene recorrido: ya es un asistente.

## Buscador de productos en Plazas

`ProductQuickSearch` (`features/products`): la misma búsqueda de `/products` (`usePublicProducts`, tolerante a errores),
los primeros 8 resultados en Plazas y «Ver los N resultados», que abre `/products?q=<término>`.

## MCP de Meteor: cada cambio se publica

Meteor ve qué cambió en el MCP (`app/api/mcp`, `lib/mcp/`) y en los avisos (`app/api/meteor`,
`lib/whatsapp-events/`) en la página pública **`/mcp/cambios`**, sin cuenta. Staging muestra lo que
está en `development`; producción, lo que está en `main`.

- La fuente es `lib/mcp/changelog.ts`. Todo PR que cambie lo que recibe Meteor agrega ahí una
  versión arriba, con fecha y cada cambio (`donde`, `detalle` y `rompe` si algo deja de funcionar).
  `serverInfo.version` del servidor sale de ahí.
- **Versión:**
  - lo que rompe sube el primer número;
  - lo nuevo, el segundo;
  - una corrección, el tercero.

  Lo comprueba `lib/mcp/changelog.test.ts`.
- **El chequeo** `.github/workflows/mcp-cambios.yml` (`scripts/ci/check-mcp-changelog.sh`) falla si
  el PR toca esas carpetas sin cambiar el archivo. Si Meteor no nota nada (un refactor), la etiqueta
  `mcp-sin-cambios` lo deja pasar.
- El chequeo no ve un cambio que llega por otra carpeta. Ejemplo: una función de `lib/pricing` que usa
  `lib/mcp/views.ts`. Si tocas algo que `lib/mcp/views.ts` importa, revisa si cambia lo que sale.
- `docs/mcp-meteor.md`, fuera de git, es la guía completa que se le entrega a Meteor.
- **Herramientas que escriben** (`lib/mcp/tools/escritura.ts`, `casos.ts`): llevan `clave_idempotencia`
  y las que tocan pedidos o precios piden `confirmar: true`; sin él devuelven el resumen y no escriben.
  Usan la misma función de `lib/` que la pantalla (`createOrder`, `changeStoreOrderStatus`,
  `requestDeliveryForStoreOrder`, `savePriceBatch`, `cancelStorePart`, `createPqrs`), nunca un atajo, y
  dejan «Por WhatsApp (Carolina)» en el historial. Carolina no cobra: el pago sigue en la app.
- **Avisos por rol** (`lib/whatsapp-events/`):
  - cada aviso dice a quién va (`destinatario.rol`) y desde qué línea se escribe (`linea`);
  - los códigos de Pibox salen solo en su aviso y solo a quien le corresponde:
    - el de recogida (`codigo_recogida`) a quien entrega el paquete: la tienda o, en la bahía, logística o
      el patinador (`pickupHandlerRole`);
    - el de entrega (`domicilio_recogido`) al comprador.
  - el pago aprobado (`pedido_confirmado`) sale también como `pedido_nuevo_tienda`, una vez por persona del
    equipo de cada tienda del pedido (`toStoreNewOrderAviso`): su parte armada con `loadStoreParts`
    (`lib/orders/store-queue.ts`, la misma de `pedidos_del_tendero`), con el barrio y sin datos del comprador.
    No sale para una venta de mostrador ni para una parte cancelada o devuelta (`partesParaAvisoDeTienda`).
  - los traspasos (`traspaso_registrado`: recogida y recepción en bahía), la novedad (parte recibida en mal estado), la
    salida de bahía y la entrega registrada van a personas puntuales del pedido (`handoffTargets`); al domiciliario de
    Pibox no se le escribe. Los disparan triggers sobre `store_orders` y `orders` (`20261214100000_avisos_de_traspaso`).
  - `parte_estado` con `cancelled` lleva `cancelacion` (`quien`, `motivo`, `saldo_abonado`, `pedido_completo`), que arma
    `cancelacionView` (`rules.ts`) con lo de la parte o, en el aviso del pedido completo, con lo del pedido.
    `pedido_completo` mira las partes canceladas hasta esa cancelación, no las de después.
  - `pago_al_comercio` no es de un pedido: `whatsapp_events` lleva `payout_id` y `store_id` en vez de `order_id`.
  - Las herramientas del MCP nunca dan códigos.
- **Historial de precios:** `historial_de_precios` (`loadStorePriceHistory`) lee `store_product_price_changes` del
  comercio. Lo que Carolina cambia con `actualizar_precio` queda ahí con origen `whatsapp`.

## Marca

Caso de marca: `docs/cotizacionFase2/MercaMesa_Branding_Case.pdf`.

- **Colores**, en `app/globals.css`: `tinta` #0E3B2F, `lima` #C3F03F, `arcilla`
  #E8734A, `salvia` #4C7A5E y `hueso` #F7F5EE, con variantes `-clara` y `-oscura`.
  Los `mm-*` de antes siguen existiendo, reasignados a esta paleta; para lo nuevo
  se usan los nombres de la marca. No se escriben colores en hex en los componentes.
- **La lima no es color de texto sobre fondo claro**, porque no se lee: es fondo con
  texto en tinta, o texto sobre tinta. Para texto en arcilla, `arcilla-oscura`.
- **Tipografía**: Poppins (`font-display`/`font-sans`; 800 en titulares y precios)
  y JetBrains Mono (`font-mono`) para datos: pedido, peso, unidad, horario y
  etiquetas en mayúscula.
- **Movimiento**, por rendimiento:
  - solo `transform` y `opacity`, en CSS (`mm-rise`, `mm-lift`, `mm-float` en
    `globals.css`); nada de librerías de animación por tarjeta;
  - en bucle solo los pocos elementos destacados, con `<Floating>`, que se pausa
    fuera de pantalla. Las tarjetas de un listado entran una vez y reaccionan al
    pasar el mouse, no flotan;
  - todo se apaga con «reducir movimiento» del sistema;
  - lo que llega después de cargar reserva su espacio, para no empujar la página.

---

## Reglas obligatorias

### 1. No boilerplate

Antes de escribir código nuevo, busca si ya existe un helper/componente/hook que resuelva
lo mismo y reúsalo. En particular:

- Paginación de más de 1000 filas → `fetchAllRows`, no `.range()` manual repetido.
- Cliente Supabase → los helpers de `lib/supabase/`, no `createClient(...)` inline.
- Clases condicionales → `cn()` de `lib/utils/cn.ts`, no template strings a mano.
- Comparar o buscar texto sin tildes → `normalizeText()` de `lib/utils/text.ts`.
- Filtro por categoría («Madre > Sub», y la madre trae sus subcategorías) → `categoryFilterOptions()` y
  `categoryWithDescendants()` de `lib/categories/picker.ts`; la etiqueta «Madre › Sub», `categoryLabel()`.
- Buscar con tolerancia a errores de ortografía («bino» → vino, «aros» → arroz) → en el navegador,
  `fuzzyFilter()` / `fuzzyMatches()` de `lib/search/fuzzy.ts`; en el servidor, `applyProductSearch()` y
  `findSimilarProductIds()` de `lib/search/server.ts` (columnas `search_text` y `search_phonetic`).
  La clave fonética existe dos veces —`phoneticKey` y `public.clave_fonetica`—: si cambia una regla,
  cambian las dos, y las prueban los mismos casos (`lib/search/phonetic.cases.ts`).
- Mostrar pesos → `formatCOP()` de `lib/utils/format.ts`, no otro `toLocaleString('es-CO')`.
- Rol de la interfaz y a dónde va al entrar → `resolveRoleKey()` y `ROLE_ROUTES` de `lib/auth/roles.ts`.
- Modales/confirmaciones/tablas/selects → los componentes de `components/ui/`, no
  reimplementar un `<div>` con `position: fixed` de cero.
- URLs de imágenes/storage → `getStoragePublicUrl` / `getSupabaseImageUrl`, no construir
  la ruta `/storage/v1/object/public/...` a mano.
- Detección de viewport en JS → `useMediaQuery` (ver "Responsividad" arriba), no un hook
  nuevo ni `window.innerWidth` inline.

Si dos features necesitan la misma lógica, esa lógica sube a `lib/`, `components/ui/`,
`hooks/` o `types/` (ver "Shared global" en AGENTS.md) — no se copia y pega.

**Dirección de las dependencias:** la interfaz (`features/`, `app/`, `components/`) importa de
`lib/`, nunca al revés. `lib/` y `app/api/` no importan de `features/`, de `components/` ni de
`app/` (salvo `app/api` entre sí). Si el servidor necesita algo que hoy vive en la interfaz
(un tipo, una función pura), se mueve a `lib/`. Lo vigila `lib/architecture.test.ts`.

### 2. Single responsibility

Cada archivo/función/componente hace una sola cosa:

- `page.tsx` orquesta, no contiene fetch directo ni lógica de negocio (eso va en
  `services/`) ni estado complejo (eso va en `hooks/`).
- Un componente de UI no hace fetch de datos ni conoce reglas de negocio; recibe props
  y emite eventos.
- Un `service` no renderiza JSX ni maneja estado de React.
- Un hook no hace queries HTTP directas si ya hay un `service` para eso — las compone.
- Una ruta de `app/api` es delgada: sesión, permiso, leer la entrada y responder. La
  regla de negocio y las consultas van en `lib/<dominio>/`, con la parte pura probada
  (ejemplos: `lib/store-products/`, `lib/accounts/anonymize-account.ts`). Una ruta
  gorda se adelgaza cuando se la toca, no en un PR aparte.

### 3. No monolitos

Ningún archivo debe crecer indefinidamente mezclando responsabilidades. Si un archivo
supera unos pocos cientos de líneas o junta varias vistas/entidades, se divide siguiendo
la estructura de feature de AGENTS.md (`components/`, `hooks/`, `services/`, `types/`).

### Estado compartido

No hay un store global. Cada cosa compartida tiene su contexto, montados en
`app/providers.tsx`:

| Hook | Archivo | Qué tiene |
|---|---|---|
| `useSession()` | `features/auth/session-context.tsx` | Perfil, rol, `isLoggedIn`, `hydrated`; `signIn`, `signOut`, `updateProfile` |
| `useCart()` | `features/cart/hooks/use-cart.ts` | La canasta y las acciones que también escriben en la base. `useCartState()` es el estado crudo |
| `useNotifications()` | `features/notifications/hooks/use-notifications.ts` | Las notificaciones de la campana |
| `useCartPanel()` | `features/cart/cart-panel-context.tsx` | Si el panel de la canasta está abierto. Lo abren la barra de arriba y «Comprar ahora» de la página del producto |
| `useActiveOrders()` | `features/orders/active-orders-context.tsx` | Los pedidos en curso del comprador (`GET /api/orders/active`, `lib/orders/active-buyer-orders.ts`), con su frase de avance. Los muestran la tarjeta de la página de inicio (`ActiveOrdersSection`) y la burbuja del pedido (`ActiveOrderBubble`, en `app-shell`), que abren el detalle del comprador (`features/orders/components/buyer/`) |

Algo nuevo que varias pantallas necesiten compartir va en un contexto propio de su
feature, no en uno de estos.

---

## Prohibido (resumen de AGENTS.md)

- Lógica pesada en `page.tsx`.
- Componentes gigantes o "de todo un poco".
- Fetch repetido/duplicado en vez de reutilizar `services/`.
- Instanciar Supabase fuera de `lib/supabase/`.
- Mezclar lógica de `admin` con `seller` (o de cualquier feature con otra).
- Exponer `SUPABASE_SERVICE_ROLE_KEY` o el cliente creado con ella al lado del cliente.
