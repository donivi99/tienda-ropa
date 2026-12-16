# TiendaRopa

E-commerce full-stack de ropa. Roles: usuario (comprar) y admin (CRUD productos, pedidos, usuarios).

## Stack

React 19, TypeScript, Tailwind CSS 4, Vite, React Router 7, Express, Firebase Auth + Firestore.
Pagos: Stripe y PayPal.

## Workspaces

npm workspaces en la raíz:

- `frontend/` — UI (dev: puerto 3001)
- `backend/` — API Express (dev: puerto 3000)

## Commands

Ejecutar desde la raíz del repo:

- `npm install` — instala frontend y backend
- `npm run dev` — ambos en paralelo
- `npm run build` — build de producción
- `npm test` — tests frontend + backend
- `npm run seed:admin` / `npm run seed:products` — solo si se pide explícitamente

## Branches

- `main` — producción
- `develop` — integración
- Trabajo en `feature/*` (u otras ramas) desde `develop`

## Critical rules

- Nunca commitear `.env`, `frontend/.env`, `backend/.env` ni `serviceAccountKey.json`
- Frontend: solo `import.meta.env.VITE_*`; no hardcodear secretos
- Precios, stock y roles se validan en el backend; el cliente no es de confianza
- JWT de sesión en `localStorage` (riesgo XSS): CSP estricta; no usar `dangerouslySetInnerHTML` con datos de usuario

## Nested instructions

- Frontend: `frontend/AGENTS.md`
- Backend: `backend/AGENTS.md`
