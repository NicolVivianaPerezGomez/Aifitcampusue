# Mini guía PWA — Pausas Activas

## ¿Qué es?
La PWA permite usar Pausas Activas como una app instalable (PC/móvil), con caché, actualizaciones y algo de uso sin internet, sin rehacer el sistema.

## Piezas principales
| Pieza | Función |
|---|---|
| **Manifest** (`public/manifest.webmanifest`) | Nombre, iconos, colores, modo `standalone` |
| **Service Worker** (`ngsw-worker.js`) | Caché de la app y detección de nuevas versiones |
| **Build de producción** | La PWA solo se activa con `ng build`, no con `ng serve` |

## Cómo probarla en local
```powershell
cd frontend
npm run build
npm run start:pwa
```
Abre: `http://localhost:8080`

- Desarrollo diario: `npm start` → puerto **4200** (sin Service Worker).
- Prueba PWA: **8080** (con Service Worker).

## Login Microsoft
El backend redirige al frontend con `FRONTEND_URL` en `backend/.env`.  
Debe coincidir con la URL que abras (ej. `http://127.0.0.1:8080` o `http://localhost:4200`).

## Qué puede hacer el usuario
1. **Instalar** → botón “Instalar app” en el menú (o menú del navegador).
2. **Actualizar** → banner “Nueva versión disponible”.
3. **Sin conexión** → abre la interfaz y datos guardados; las pausas hechas offline se sincronizan al volver internet.
4. **Online** → todo normal contra el API (`localhost:4000`).

## Qué NO hace (por decisión actual)
- No envía notificaciones **push** del navegador (se eliminó esa función).
- No cachea videos ni datos privados del API en el Service Worker.

## Archivos clave
```text
frontend/
  public/manifest.webmanifest
  public/icons/
  ngsw-config.json
  src/app/core/services/pwa-install.service.ts
  src/app/core/services/pwa-update.service.ts
  src/app/core/offline/
  src/app/shared/components/pwa-banners/

docs/
  pwa-https-deploy.md   ← producción con HTTPS
```

## Producción
Publicar el contenido de `dist/Pausas-activas-frontend/browser` bajo **HTTPS**.  
Detalle: `docs/pwa-https-deploy.md`.
