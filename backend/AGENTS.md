# Backend

API REST de TiendaRopa. Autenticación con Firebase Auth; datos en Firestore vía Admin SDK.

## Stack

- Node.js, Express 4, TypeScript
- Firebase Admin (Auth + Firestore)
- Stripe y PayPal para pagos
- Dev: puerto 3000 (`tsx watch src/index.ts`)

## Structure

```text
backend/src/
├── index.ts           # Express (Helmet, CORS, rate limit)
├── config/            # Firebase Admin
├── middleware/        # auth, admin, validate, validatePayment
├── routes/
├── services/          # lógica de negocio + Firestore
├── utils/             # pricing, payment helpers, cache, retry
├── types/
├── constants/
└── scripts/           # seeds y migraciones CLI
```

## Architecture

- Capas: `routes` → `middleware` → `services`
- Las rutas son delgadas; la lógica vive en `services/`
- Validar body/params en middleware **antes** de llamar al servicio
- Auth: `middleware/auth.ts` (`verifyIdToken`); admin: `middleware/admin.ts`
- Errores HTTP: seguir el formato estándar de respuesta/error del proyecto (revisar `index.ts` y `routes/` existentes antes de añadir endpoints)
- Tipos compartidos en `backend/src/types/`

## Integrations

- Firebase Admin solo con `FIREBASE_*` en `backend/.env` (ver `.env.example`)
- Stripe / PayPal: importes y captura se resuelven en el servidor; validar firma en webhooks y garantizar idempotencia por ID de transacción
- APIs externas: retry con backoff (`utils/externalApiRetry.ts`) cuando aplique
- Caché Firestore: `utils/cache.ts` cuando el patrón ya exista

## Critical rules

- Nunca hardcodear secretos ni commitear `backend/.env` / `serviceAccountKey.json`
- Precios, stock y permisos de rol se calculan/validan en backend; no confiar en el cliente
- Rutas admin solo tras middleware de admin
- No ejecutar `scripts/` (seeds, migraciones, retry refunds) salvo petición explícita
- Al cambiar lógica de pago o validación, actualizar o añadir tests junto al código (`*.test.ts`)
- Mantener este archivo breve: no documentar esquemas de Firestore ni listar endpoints aquí (leer `types/`, `services/` y `routes/` cuando haga falta)

## Commands

Desde la raíz del monorepo (preferido) o `npm run …` en `backend/`:

- `npm run dev:backend` / `npm run dev` — API en 3000
- `npm test` — incluye tests del backend
- `npm run build` — verificar compilación TypeScript tras cambios estructurales
- Seeds/migraciones: solo si se piden