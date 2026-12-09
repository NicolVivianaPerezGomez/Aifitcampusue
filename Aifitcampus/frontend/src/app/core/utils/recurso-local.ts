/**
 * Archivos de demostración del frontend (`public/videos/*.mp4`), que Angular
 * sirve en `/videos/<archivo>` (puerto 4200 en desarrollo).
 *
 * Los videos que el admin SUBE desde el panel viven en el backend
 * (`backend/uploads/`) y se sirven en `http://localhost:4000/uploads/...`;
 * en la BD se guardan como ruta corta `/uploads/<archivo>` y aquí se
 * convierten a la URL completa del backend para poder reproducirlos.
 *
 * En la base de datos también quedaron videos viejos como
 * `http://localhost:4000/videos/...` (puerto del backend): se normalizan a
 * `/videos/...` del front. Si la URL viene vacía se busca el archivo local
 * por el nombre del ejercicio.
 */
import { environment } from '../../../environments/environment';

/** Origen del backend (apiUrl sin el `/api` final), para servir /uploads. */
export const BACKEND_BASE = environment.apiUrl.replace(/\/api\/?$/, '');

/** Archivos reales de `public/videos/` (clave: nombre en minúsculas). */
const ARCHIVO_LOCAL = new Map<string, string>([
  ['caminata.mp4', 'caminata.mp4'],
  ['cuello.mp4', 'Cuello.mp4'],
  ['estiramiento.mp4', 'estiramiento.mp4'],
  ['extensionbrazo.mp4', 'extensionbrazo.mp4'],
  ['ocular.mp4', 'ocular.mp4'],
  ['tronco.mp4', 'tronco.mp4'],
]);

const EXTENSIONES_IMAGEN = /\.(png|jpe?g|gif|webp|svg)(\?.*)?$/i;

export function esUrlImagen(url: string | null | undefined): boolean {
  return !!url && EXTENSIONES_IMAGEN.test(url);
}

function nombreCanonico(archivo: string): string {
  let limpio = archivo;
  try {
    limpio = decodeURIComponent(archivo);
  } catch {
    // Si no se puede decodificar, se usa tal cual.
  }
  return ARCHIVO_LOCAL.get(limpio.toLowerCase()) ?? limpio;
}

/** Busca el video local por nombre del ejercicio (sin importar acentos/mayúsculas). */
export function videoLocalPorNombre(nombre: string | null | undefined): string {
  const n = (nombre ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  // El orden importa: "Estiramiento de cuello" y "…de ojos" deben ganarle al genérico.
  if (n.includes('caminata')) return '/videos/caminata.mp4';
  if (n.includes('cuello')) return '/videos/Cuello.mp4';
  if (n.includes('ocular') || n.includes('ojos')) return '/videos/ocular.mp4';
  if (n.includes('tronco')) return '/videos/tronco.mp4';
  if (n.includes('extensionbrazo') || (n.includes('extension') && n.includes('brazo'))) {
    return '/videos/extensionbrazo.mp4';
  }
  if (n.includes('estiramiento')) return '/videos/estiramiento.mp4';
  return '';
}

/**
 * Convierte la URL guardada en el backend a la ruta que sirve el navegador.
 *
 * - `/uploads/x.mp4` (subido por el admin)     -> `http://localhost:4000/uploads/x.mp4`
 * - `http://localhost:4000/videos/caminata.mp4` -> `/videos/caminata.mp4`
 * - `videos/caminata.mp4`                      -> `/videos/caminata.mp4`
 * - `/videos/caminata.mp4`                     -> `/videos/caminata.mp4`
 * - Enlaces externos (http/https) y `data:`/`blob:` se respetan tal cual.
 * - Si viene vacía, se busca el archivo local por el nombre del ejercicio.
 */
export function normalizarUrlRecurso(
  url: string | null | undefined,
  nombre?: string | null,
): string {
  const limpia = (url ?? '').trim();

  if (!limpia) return videoLocalPorNombre(nombre);
  if (/^(data|blob):/i.test(limpia)) return limpia;

  const matchUploads = limpia.match(/(?:^|\/)uploads\/([^/?#]+)/i);
  if (matchUploads) {
    return `${BACKEND_BASE}/uploads/${matchUploads[1]}`;
  }

  const esLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(limpia);
  const matchVideos = limpia.match(/(?:^|\/)videos\/([^/?#]+)/i);

  if (matchVideos) {
    const archivo = nombreCanonico(matchVideos[1]);
    // Rutas locales siempre al front; absolutos solo si son de localhost
    // (ej. datos viejos) o si el archivo existe en public/videos.
    if (!limpia.startsWith('http') || esLocalhost || ARCHIVO_LOCAL.has(archivo.toLowerCase())) {
      return `/videos/${archivo}`;
    }
  }

  if (/^videos\//i.test(limpia)) {
    return `/${limpia}`;
  }

  return limpia;
}

const colaCuadros: HTMLVideoElement[] = [];
let pintandoCuadro = false;

/**
 * Pinta un fotograma en cada tarjeta de video.
 * Con varios videos, el navegador solo decodifica el primero si no se
 * adelanta el tiempo: el resto se queda en negro.
 */
export function mostrarCuadroVideo(event: Event): void {
  const video = event.target;
  if (!(video instanceof HTMLVideoElement)) return;
  if (video.dataset['cuadro'] === '1' || colaCuadros.includes(video)) return;
  colaCuadros.push(video);
  void drenarCuadros();
}

async function drenarCuadros(): Promise<void> {
  if (pintandoCuadro) return;
  const video = colaCuadros.shift();
  if (!video) return;
  pintandoCuadro = true;
  try {
    if (video.readyState < 1) {
      await new Promise<void>((resolve) => {
        const seguir = () => {
          window.clearTimeout(espera);
          resolve();
        };
        const espera = window.setTimeout(seguir, 2000);
        video.addEventListener('loadedmetadata', seguir, { once: true });
      });
    }
    const duracion = Number.isFinite(video.duration) ? video.duration : 0;
    // El primer cuadro de varios videos es negro; 0.1 s ya muestra la imagen.
    const destino = duracion > 0.15 ? 0.1 : 0;
    await new Promise<void>((resolve) => {
      let cerrado = false;
      const listo = () => {
        if (cerrado) return;
        cerrado = true;
        window.clearTimeout(timer);
        video.removeEventListener('seeked', listo);
        video.pause();
        video.dataset['cuadro'] = '1';
        resolve();
      };
      const timer = window.setTimeout(listo, 2000);
      if (video.readyState >= 2 && Math.abs(video.currentTime - destino) < 0.05) {
        listo();
        return;
      }
      video.addEventListener('seeked', listo);
      try {
        video.currentTime = destino;
      } catch {
        listo();
      }
    });
  } finally {
    pintandoCuadro = false;
    void drenarCuadros();
  }
}
