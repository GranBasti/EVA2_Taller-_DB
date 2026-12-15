# PISYS Web (EVA3) — portal de empleo y panel de reclutamiento

Frontend en **React 18 + Vite + Bootstrap 5** que consume por HTTP la API de `pisys-backend` (JWT con roles).

## Puesta en marcha (demo local)

1. Backend en `http://localhost:3000` (ver el README de `pisys-backend`). Con `PUBLIC_URL=http://localhost:5173` y `CORS_ORIGIN=http://localhost:5173` en su `.env`, para que los enlaces de pruebas apunten a esta app.
2. En esta carpeta:
   ```bash
   npm install
   npm run dev        # http://localhost:5173
   ```
   En desarrollo Vite reenvía `/api` al backend (cambia el destino con `VITE_PROXY`). Si la API vive en otro dominio, define `VITE_API_URL` antes de `npm run build`.
3. Ingreso del equipo: `/login` (usuarios `admin@pisys.test`, `lider@pisys.test`, `analista@pisys.test`). Portal público: `/portal`.

## Pruebas y cobertura

```bash
npm test             # Vitest + React Testing Library (jsdom), API simulada con fetch
npm run coverage     # el umbral de 85 % de líneas está en vite.config.js; falla si no se alcanza
```

Las pruebas viven junto al código en carpetas `__tests__` (lib, hooks, componentes, contexto e integración de páginas con la app completa).

## Producción

`npm run build` genera `dist/`. Sírvelo con **fallback a `index.html`** (la app usa rutas del navegador: `/panel`, `/prueba/<token>`…). Ejemplo con nginx: `try_files $uri /index.html;`.

## Qué hay

| Zona | Rutas | Quién |
|---|---|---|
| Público | `/portal`, `/portal/ofertas/:id` (postular con CV), `/prueba/:token` (prueba psicolaboral) | cualquiera |
| Panel | `/panel` (contadores, gráficos, alertas, próximas entrevistas) | todos los roles internos |
| Reclutamiento | `/ofertas`, `/solicitudes`, `/candidatos` (formulario en página aparte), `/postulaciones` | analista y admin (el evaluador ve solicitudes y postulaciones) |
| Evaluación | `/entrevistas` (calendario), `/evaluaciones`, `/pruebas` (pruebas e informes de IA) | según rol |
| Administración | `/usuarios` | solo administrador |

El menú oculta lo que cada rol no puede usar, pero la protección real es la del backend (403).

La IA aparece siempre como apoyo: cada informe queda **pendiente** hasta que una persona lo acepta o rechaza con un comentario.

## Límites conocidos

- Los selectores de la interfaz (responsables, ofertas) cargan hasta 50 elementos, el máximo de página del backend.
- Fuentes desde Google Fonts: sin internet se usan las del sistema.
- El token JWT se guarda en `sessionStorage` (se pierde al cerrar la pestaña, a propósito).
