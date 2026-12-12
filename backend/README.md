# TiendaRopa — Backend

API REST en Express + TypeScript con **clean architecture** (ports & adapters). Autenticación con Firebase Auth; persistencia en Firestore vía Firebase Admin SDK.

> Guía general del proyecto (instalación, frontend, despliegue): [README.md](../README.md)

## Stack

| Pieza | Tecnología |
|------|------------|
| Runtime | Node.js |
| Framework | Express 4 |
| Lenguaje | TypeScript |
| Auth | Firebase Auth + Admin SDK |
| Base de datos | Firestore |
| Pagos | Stripe + PayPal (vía ports) |
| Tests | `node:test` + `tsx` |
| Puerto dev | 3000 |

## Clean architecture

```
HTTP / webhooks
      │
      ▼
 adapters/http  ──►  application/use-cases  ──►  domain (reglas puras)
      │                      │
      │                      ▼
      └── adapters/*  ◄── application/ports (interfaces)
```

| Capa | Ruta | Qué contiene |
|------|------|--------------|
| **Domain** | `src/domain/` | Pricing, totales/shipping, sync de stock, transiciones admin, reglas Stripe/PayPal, categorías/`productoId`, política de email admin. Sin I/O. |
| **Application** | `src/application/` | `ports/` (contratos) + `use-cases/` (órdenes, productos, auth, pagos, contacto). `_fakes/` para tests. |
| **Adapters** | `src/adapters/` | Implementaciones: Firestore, Stripe/PayPal gateways, HTTP routes/middleware, auth Firebase, caché memoria. |
| **Composition** | `composition-root.ts`, `app-root.ts` | Instancia adapters reales, crea use cases, expone routers/webhooks. |
| **Entry** | `index.ts` | Helmet, CORS, rate limit; monta routers del composition root. |
| **Scripts** | `src/scripts/` | Seeds y migraciones CLI (Firebase Admin). |
| **Tests** | `src/tests/` | Suite legible por capa (`domain/`, `application/`, `adapters/`). |

### Cómo se enchufan los adapters

| Puerto (application) | Adapter |
|----------------------|---------|
| `ProductRepository`, `OrderRepository`, `UserRepository`, … | `adapters/persistence/firestore-*.ts` + `firebase.ts` |
| `StripePaymentGateway` | `adapters/payments/stripe-gateway.ts` |
| `PayPalPaymentGateway` | `adapters/payments/paypal-gateway.ts` |
| `AuthClaimsGateway` | `adapters/auth/firebase-auth-gateway.ts` |
| `CacheStore` | `adapters/cache/memory-cache.ts` |
| HTTP | `adapters/http/routes/*` + `middleware/*` |

Los use cases solo dependen de **ports**; el composition root inyecta las implementaciones.

## Estructura

```
backend/src/
├── index.ts
├── app-root.ts
├── composition-root.ts
├── domain/
│   ├── order/           # totales, items/stock, transiciones, errores
│   ├── payment/         # payment-order + stripe-payment-rules
│   ├── product/         # product, category, producto-id
│   ├── user/            # admin-policy
│   └── pricing.ts
├── application/
│   ├── ports/           # interfaces (repos, gateways, cache)
│   └── use-cases/       # auth, orders, products, payments, contact + _fakes/
├── adapters/
│   ├── persistence/     # Firestore + Firebase Admin
│   ├── payments/        # Stripe, PayPal, external-api-retry
│   ├── http/            # routes + middleware + validation
│   ├── auth/            # Firebase token/claims gateway
│   └── cache/           # memory-cache
├── scripts/             # seedAdmin, seedProducts, migraciones, retry refunds
└── tests/
    ├── domain/
    ├── application/
    ├── adapters/
    └── _helpers/
```

## Configuración

### Credenciales Firebase Admin

1. Firebase Console → Project Settings → Service Accounts → **Generate new private key**
2. Copia `project_id`, `client_email` y `private_key` del JSON descargado a `backend/.env` (ver abajo)
3. En `private_key`, conserva los saltos de línea como `\n` dentro de comillas dobles. No guardes el JSON en el repo.

### Variables de entorno (`backend/.env`)

Copia `backend/.env.example` y rellena los valores:

```bash
PORT=3000
CORS_ORIGIN=http://localhost:3001
# CORS: orígenes en backend/src/index.ts (localhost:3001, localhost:3000, Vercel)

FIREBASE_PROJECT_ID=tu-proyecto-id
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxxxx@tu-proyecto.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"

ADMIN_SEED_EMAIL=admin@tiendaropa.com
ADMIN_SEED_PASSWORD=pon_una_contraseña_segura
ADMIN_SEED_NAME=Administrador

# Stripe (modo test) — ver sección «Stripe» más abajo
STRIPE_SECRET_KEY=sk_test_...
# STRIPE_WEBHOOK_SECRET=whsec_...   # opcional en local; obligatorio en producción

# PayPal (Sandbox) — ver sección «PayPal» más abajo
# PAYPAL_CLIENT_ID=
# PAYPAL_CLIENT_SECRET=
# PAYPAL_WEBHOOK_ID=
PAYPAL_MODE=sandbox
```

### Stripe (pagos con tarjeta)

Checkout con **Stripe Payment Element**. Los pedidos se crean en `pendiente_pago`; el stock se descuenta solo cuando el pago se confirma. Los precios se calculan en servidor (el cliente no puede manipular importes).

#### Qué clave va en cada variable

| En Stripe (Desarrolladores → Claves de API) | Prefijo | Variable | Archivo |
|---------------------------------------------|---------|----------|---------|
| **Clave publicable** | `pk_test_...` | `VITE_STRIPE_PUBLISHABLE_KEY` | `frontend/.env` (o `.env` raíz) |
| **Clave secreta** | `sk_test_...` | `STRIPE_SECRET_KEY` | `backend/.env` |
| **Clave restringida** | `rk_test_...` | — | **No usar** |
| **Secreto de webhook** | `whsec_...` | `STRIPE_WEBHOOK_SECRET` | `backend/.env` |

El `whsec_...` **no** está en la pantalla de Claves de API. Ver [¿Dónde está el webhook?](#secreto-de-webhook-whsec) más abajo.

#### Probar en local (sin instalar nada)

1. Modo **Entorno de prueba** activo en Stripe.
2. Rellena `pk_test_` y `sk_test_` en los `.env`.
3. `npm run dev` desde la raíz del monorepo.
4. Compra de prueba con tarjeta `4242 4242 4242 4242` (12/34, CVC `123`).
5. Verifica:
   - Pedido **pagado** en la web (Mi cuenta → Pedidos).
   - Pago en [dashboard.stripe.com/test/payments](https://dashboard.stripe.com/test/payments).

Sin `STRIPE_WEBHOOK_SECRET` el flujo sigue funcionando en local gracias a `POST /api/payments/stripe/confirm` tras el pago en el navegador y en la página de confirmación tras redirects 3DS.

**En producción** (`NODE_ENV=production`), si `STRIPE_SECRET_KEY` está configurada, el backend **no arranca** sin `STRIPE_WEBHOOK_SECRET`.

#### Secreto de webhook (`whsec_`)

Opcional en desarrollo; **obligatorio en producción** (el servidor falla al arrancar si falta).

| Entorno | Cómo obtenerlo |
|---------|----------------|
| **Local** | [Stripe CLI](https://stripe.com/docs/stripe-cli): `stripe listen --forward-to localhost:3000/api/payments/stripe/webhook` → copia el `whsec_...` que imprime |
| **Producción** | [Desarrolladores → Webhooks](https://dashboard.stripe.com/test/webhooks) → añadir endpoint `https://tudominio.com/api/payments/stripe/webhook` → **Signing secret** |

#### Flujo de pago

```
Checkout → POST /api/orders (pendiente_pago)
        → POST /api/payments/stripe/create-intent
        → Usuario paga (Stripe Elements)
        → POST /api/payments/stripe/confirm  y/o  webhook payment_intent.succeeded
        → pedido pagado + stock descontado
```

Tras autenticación 3DS, Stripe redirige a `/pedido-confirmado?orderId=...`. Esa página llama a `stripe/confirm` o `paypal/reconcile` según el método de pago del pedido (polling hasta estado terminal).

#### Tarjetas de prueba

| Escenario | Número | Resultado esperado |
|-----------|--------|-------------------|
| Pago simple | `4242 4242 4242 4242` | Pedido `pagado`, stock descontado |
| 3DS | `4000 0025 0000 3155` | Redirect → confirm → `pagado` |
| Webhook | `stripe listen` + pago | Mismo resultado vía webhook |
| Stock agotado (dos compras simultáneas) | Dos sesiones, stock 1 | Una `pagado`; otra reembolso automático (`reembolsado`) |
| Cancelar pedido pendiente | Cancelar en Mi cuenta o admin | PI cancelado en Stripe; no se puede pagar con `clientSecret` antiguo |

#### Seguridad

- Importes calculados en servidor desde Firestore (`resolveOrderItems`).
- Confirmación de pago vía API de Stripe o webhook con firma verificada; misma validación (`assertPaymentIntentMatchesOrder`) en ambos caminos.
- `fulfillPaidOrder` es idempotente (no descuenta stock dos veces).
- Si el stock falla tras cobrar, se emite reembolso automático en Stripe y el pedido queda en `reembolsado`.
- Al cancelar un pedido (`pendiente_pago`, `pago_fallido` o `reembolsado`), el Payment Intent se invalida en Stripe (`cancel` o `refund` si ya se cobró).
- Si el cobro llega en carrera tras la cancelación (webhook o `confirm`), se reembolsa automáticamente y el pedido pasa a `reembolsado`.
- El admin **no puede** marcar `pagado` manualmente desde `pendiente_pago`; solo avanza logística (`enviado`, `entregado`) o cancela.
- Si falla un reembolso en Stripe o PayPal, el pedido queda en `reembolso_pendiente`; reintentar con `npm run retry:refunds` (backend, ambos proveedores).

### Pagos multi-proveedor (garantías compartidas)

Stripe y PayPal comparten el mismo modelo de pedido y las mismas reglas de negocio:

- Importes y stock validados **solo en servidor** (`preparePendingOrderPayment` / `resolveOrderItems`).
- `fulfillPaidOrder` idempotente: no descuenta stock dos veces.
- Si el stock falla tras cobrar → reembolso automático (`reembolsado` o `reembolso_pendiente`).
- Cancelación libera el pago según proveedor (`releasePaymentForOrder`).
- Carrera cancelación + cobro tardío (webhook) → reembolso automático en ambos proveedores.
- Pedidos pendientes guardan `itemsAtCreation` para avisos de stock al reanudar el pago.

Reglas compartidas en dominio: `domain/payment/payment-order.ts` (pedido pendiente, webhook PayPal) y `domain/payment/stripe-payment-rules.ts`. Retry HTTP externo: `adapters/payments/external-api-retry.ts`. Casos de uso: `application/use-cases/payments/*`.

### PayPal (Checkout Orders API v2)

Segundo método de pago en paralelo a Stripe. El importe siempre sale de `order.total` en Firestore; el cliente solo aprueba la orden creada en servidor.

#### Variables

| Dónde | Variable | Archivo |
|-------|----------|---------|
| Backend | `PAYPAL_CLIENT_ID` | `backend/.env` |
| Backend | `PAYPAL_CLIENT_SECRET` | `backend/.env` |
| Backend | `PAYPAL_WEBHOOK_ID` | `backend/.env` (obligatorio en producción) |
| Backend | `PAYPAL_MODE` | `sandbox` (defecto) o `live` |
| Frontend | `VITE_PAYPAL_CLIENT_ID` | `frontend/.env` (o `.env` raíz) — solo Client ID público |

Crea una app en [PayPal Developer](https://developer.paypal.com) (Sandbox primero). Registra un webhook apuntando a `https://tudominio.com/api/payments/paypal/webhook` con evento `PAYMENT.CAPTURE.COMPLETED`.

#### Probar en local

1. Rellena credenciales Sandbox en `backend/.env` y `VITE_PAYPAL_CLIENT_ID` en `frontend/.env`.
2. Expón el backend con un túnel (p. ej. ngrok) y registra el webhook Sandbox con la URL pública.
3. `npm run dev` y en checkout elige **PayPal**.
4. Inicia sesión con una [cuenta comprador Sandbox](https://developer.paypal.com/tools/sandbox/accounts/).

Sin webhook en local, el pedido puede quedar `pagado` tras `POST /api/payments/paypal/capture` o `POST /api/payments/paypal/reconcile` desde la página de confirmación (el webhook actúa como confirmación idempotente adicional).

**En producción**, si PayPal está configurado, el backend **no arranca** sin `PAYPAL_WEBHOOK_ID`.

#### Flujo de pago

```
Checkout → POST /api/orders (pendiente_pago)
        → POST /api/payments/paypal/create-order
        → Usuario aprueba en PayPal
        → POST /api/payments/paypal/capture
        → pedido pagado + stock descontado
        → webhook PAYMENT.CAPTURE.COMPLETED (idempotente)
```

Para reanudar un pedido pendiente: `POST /api/orders/:id/prepare-payment` (sincroniza stock) y luego create-intent o create-order según el método elegido.

#### Cancelación

Pedidos `pendiente_pago` con PayPal: la orden no capturada expira sola; si ya hay captura, se intenta reembolso (`releasePayPalPaymentForOrder`). Reembolsos fallidos: `npm run retry:refunds`.

#### Seguridad y robustez

- Webhook `PAYMENT.CAPTURE.COMPLETED` verifica firma y **importe** capturado vs `order.total`.
- Si el pedido ya está `cancelado` cuando llega el webhook, se emite reembolso (igual que Stripe).
- `POST /api/payments/paypal/reconcile` permite confirmar pagos sin webhook (página `/pedido-confirmado` hace polling).
- `create-order` reutiliza `paypalOrderId` existente si la orden PayPal sigue válida y el importe coincide.
- `PayPal-Request-Id` en capture/refund para idempotencia; retry con backoff en OAuth y APIs externas.

### Arrancar solo el backend

```bash
cd backend
npm run dev      # desarrollo (tsx watch)
npm run build && npm start   # producción
```

Desde la raíz del monorepo: `npm run dev:backend`.

## Modelo de datos (Firestore)

### `users/{uid}`

Perfil de usuario: `email`, `nombre`, `role` (`user` | `admin`), `phone`, `address` (dirección española estructurada), `createdAt`, `updatedAt`.

El rol admin también se refleja en custom claims de Firebase Auth.

### `products/{id}`

| Campo | Tipo | Notas |
|-------|------|-------|
| `productoId` | string | Ej. `TR-000042`, generado automáticamente |
| `name`, `description` | string | |
| `price` | number | |
| `discountPercent` | number? | 0–100 |
| `category` | string | `camisetas` \| `pantalones` |
| `genero` | string | `mujer` \| `hombre` \| `niños` |
| `tipo` | string | `corto` \| `largo` \| `tirantes` |
| `images`, `sizes`, `colors` | array | |
| `stock` | map | `{ "M": 10, "L": 5 }` |
| `isActive` | boolean | `false` = oculto en tienda |
| `createdBy`, `createdAt`, `updatedAt` | | |

### `orders/{id}`

Pedido con `userId`, `items[]`, `itemsAtCreation[]` (baseline para avisos de stock al reanudar), `subtotal`, `shippingFee`, `total`, `shippingAddress`, `deliveryMethod`, `status` (`pendiente_pago` \| `pagado` \| `enviado` \| `entregado` \| `cancelado` \| `pago_fallido` \| `reembolsado` \| `reembolso_pendiente`), `paymentMethod` (`stripe` \| `paypal` \| null), `stripePaymentIntentId`, `paypalOrderId`, `paypalCaptureId`, `paidAt`, timestamps.

Al crear un pedido se valida stock y precios en servidor; el stock se descuenta solo al confirmar el pago.

### `counters/products`

Contador atómico para `productoId`.

### `creator_messages/{id}`

Mensajes del formulario de contacto (solo escritura vía API).

## API

Todas las rutas protegidas esperan `Authorization: Bearer <firebase_id_token>`.

### Auth — `/api/auth`

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| POST | `/check-email` | No | Comprueba si el email existe (rate limit) |
| POST | `/login` | Sí | Sincroniza perfil en Firestore |
| POST | `/register` | Sí | Completa registro (nombre) |
| GET | `/me` | Sí | Perfil actual |
| PUT | `/me` | Sí | Actualizar perfil / dirección |
| GET | `/users` | Admin | Listar usuarios |
| PUT | `/users/:uid/role` | Admin | Cambiar rol |

### Productos — `/api/products`

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| GET | `/` | No | Listado público (solo activos; query: `genero`, `tipo`, `category`) |
| GET | `/:id` | No | Detalle |
| GET | `/my-products` | Sí | Productos creados por el usuario |
| POST | `/` | Admin | Crear |
| PUT | `/:id` | Admin | Actualizar (validación parcial) |
| DELETE | `/:id` | Admin | Eliminar |
| PUT | `/:id/active` | Admin | Activar / desactivar |

Listado completo (incl. inactivos) para admin: `GET /api/admin/products`.

### Pedidos — `/api/orders`

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| POST | `/` | Sí | Crear pedido (`pendiente_pago`) |
| GET | `/` | Sí | Mis pedidos |
| GET | `/:id` | Sí | Detalle |
| POST | `/:id/prepare-payment` | Sí | Sincroniza stock/precios de pedido pendiente (sin crear sesión de pago) |
| PUT | `/:id/cancel` | Sí | Cancelar (restaura stock si ya estaba pagado; libera pago Stripe/PayPal si pendiente) |

### Pagos — `/api/payments`

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| POST | `/stripe/create-intent` | Sí | Sincroniza stock y crea Payment Intent para un pedido propio |
| POST | `/stripe/confirm` | Sí | Confirma pago consultando Stripe (tras Elements) |
| POST | `/stripe/webhook` | No* | Eventos Stripe (`payment_intent.succeeded`, etc.) |
| POST | `/paypal/create-order` | Sí | Sincroniza stock y crea orden PayPal (Orders API v2) |
| POST | `/paypal/capture` | Sí | Captura orden PayPal tras aprobación del comprador |
| POST | `/paypal/reconcile` | Sí | Reconcilia pago PayPal pendiente (confirmación / polling) |
| POST | `/paypal/webhook` | No** | Eventos PayPal (`PAYMENT.CAPTURE.COMPLETED`, etc.) |

\* El webhook Stripe valida la firma `stripe-signature` con `STRIPE_WEBHOOK_SECRET`; no usa JWT.

\** El webhook PayPal valida cabeceras de transmisión con `PAYPAL_WEBHOOK_ID`; no usa JWT.

### Admin — `/api/admin`

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/dashboard` | Estadísticas (caché ~90s) |
| GET | `/users` | Usuarios con stats (`?limit=&cursor=`) |
| GET | `/users/:uid` | Detalle usuario |
| GET | `/products` | Todos los productos |
| GET | `/orders` | Pedidos (`?limit=&cursor=`) |
| GET | `/orders/:id` | Detalle pedido |
| PUT | `/orders/:id` | Cambiar estado |
| PUT | `/products/:id/active` | Toggle activo |

### Contacto — `/api/contact`

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| POST | `/` | Sí | Enviar mensaje (rate limit) |

### Health

`GET /api/health` → `{ status: "ok" }`

## Middleware (adapters HTTP)

Ubicación: `adapters/http/middleware/`.

- **auth** — Verifica JWT de Firebase (`AuthClaimsGateway`)
- **admin** — Exige `role: admin` en token o perfil Firestore
- **validate** — Validadores de body (producto, pedido, perfil, contacto…)
- **validatePayment** — Body/cabeceras Stripe/PayPal (`orderId`, `paypalOrderId`, webhook)

## Scripts CLI

Código en `src/scripts/` (usan adapters de persistencia / `app-root`). Ejecutar desde `backend/` o con `npm run <script>` desde la raíz del monorepo.

| Script | Comando | Descripción |
|--------|---------|-------------|
| Admin inicial | `npm run seed:admin` | Crea usuario admin + documento Firestore |
| Catálogo | `npm run seed:products` | ~280 productos (`seedProductsData.ts`) vía Admin SDK |
| IDs legibles | `npm run migrate:producto-ids` | Asigna `productoId` a productos sin él |
| Categorías | `npm run migrate:categories` | `camisetas-cortas` → `camisetas`, etc. |
| Reembolsos | `npm run retry:refunds` | Reintenta `reembolso_pendiente` vía use case Stripe |
| Tests | `npm test` | Suite en `src/tests/**/*.test.ts` |
| Build | `npm run build` | `tsc` → `dist/` |

## Seguridad

- **Helmet** con CSP explícita (dominios Stripe y PayPal en checkout)
- **Rate limiting** global (100 req/15 min) + límites en `/check-email` y `/contact`
- **CORS** restringido a orígenes explícitos en `index.ts` (local + Vercel)
- **Firestore rules** (`../firestore.rules`): lectura pública solo en `products`; escrituras al cliente denegadas
- El storefront lee `products` desde el cliente; usuarios, pedidos y writes sensibles solo vía esta API

Desplegar reglas:

```bash
firebase deploy --only firestore:rules
```

## Arquitectura con el frontend

```
Frontend (3001)                    Backend (3000)
     │                                  │
     ├─ Firestore client ──read──► products (reglas públicas)
     │
     └─ api.ts ──REST──► /api/auth, /orders, /admin, ...
                              │
                              └── Admin SDK ──► Firestore (read/write)
```

## Tests

Suite con `node:test` + `tsx`, pensada para **leer las reglas de negocio** del refactor:

```bash
cd backend
npm test          # tsx --test "src/tests/**/*.test.ts"
npm run build     # tsc (excluye src/tests)
```

| Carpeta | Qué documenta |
|---------|----------------|
| `src/tests/domain/` | Pricing, totales/stock/transiciones, reglas de pago, catálogo y admin email |
| `src/tests/application/` | Flujos de pedidos, productos, auth, pagos (Stripe/PayPal), contacto |
| `src/tests/adapters/` | Validación/HTTP auth gates, fakes de pago y caché |

~36 tests con nombres descriptivos y comentarios de sección. Los fakes viven en `application/use-cases/_fakes/` (sin Firebase/Stripe reales).
