# Frontend

UI de TiendaRopa. React + Vite; datos y pagos vía API del backend y Firebase Auth en cliente.

## Stack

- React 19, TypeScript, Vite, React Router 7
- Tailwind CSS 4
- Firebase Auth (cliente), Stripe y PayPal en checkout
- Dev: puerto 3001

## Structure

```text
frontend/src/
├── main.tsx
├── App.tsx
├── pages/
├── components/
├── context/
├── services/
├── config/
├── utils/
├── types/
└── constants/
```

## Design tokens

- Negro `#0a0a0a`, dorado `#d4af37`, crema `#f5e6c8`
- Tipografía: Fraunces (headings y body)
- Estilo: moda, alto contraste, layouts responsivos
- Detalle visual / a11y paso a paso: skills `frontend-design` y `accessibility`

## Architecture

- UI en `pages/` y `components/`; estado compartido en `context/` (`AuthContext`, `CartContext`)
- Llamadas HTTP centralizadas en `services/api.ts`
- El cliente no es fuente de verdad de precios, stock ni roles; la API valida
- Rutas protegidas: `ProtectedRoute` / `AdminRoute`
- Carrito: lógica en `CartContext` + utils de stock/talla; side effects aparte de la lógica pura

## Critical rules

- Solo `import.meta.env.VITE_*`; no hardcodear secretos ni commitear `frontend/.env`
- No confiar en precios/roles calculados solo en el cliente para cobros o permisos
- No usar `dangerouslySetInnerHTML` con datos de usuario
- Mantener tokens de diseño del proyecto; no inventar otra paleta
- Al tocar carrito, checkout o stock, respetar validaciones existentes (`CartContext`, utils)
- No documentar aquí cada página ni shapes de API; leer `pages/`, `types/` y `services/api.ts` cuando haga falta
- No listar aquí rutas de React Router; leer `App.tsx` y `constants/` cuando haga falta
- Mantener este archivo breve; el detalle vive en el código y en las skills

## Commands

Desde la raíz del monorepo (preferido) o en `frontend/`:

- `npm run dev:frontend` / `npm run dev` — UI en 3001
- `npm test` — incluye tests del frontend
- `npm run lint` — ESLint del frontend