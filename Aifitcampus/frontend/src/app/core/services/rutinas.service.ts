import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ConnectionService } from '../offline/services/connection.service';
import { OfflineStorageService } from '../offline/services/offline-storage.service';
import { SyncService } from '../offline/services/sync.service';

/** Tipo de rutina (GET /api/routine-types) */
export interface TipoRutina {
  id: number;
  name: string;
  description: string | null;
  isActive: boolean;
}

/** Ejercicio dentro de una rutina */
export interface EjercicioDeRutina {
  exerciseId: number;
  orderIndex: number;
  sets: number | null;
  reps: number | null;
  restSeconds: number | null;
  exercise: {
    id: number;
    name: string;
    description: string | null;
    durationSeconds: number | null;
    resourceType: string | null;
    resourceUrl: string | null;
    category: { id: number; name: string } | null;
  } | null;
}

/** Rutina tal como la devuelve el backend (GET /api/routines) */
export interface Rutina {
  id: number;
  name: string;
  description: string | null;
  totalDurationSeconds: number | null;
  isActive: boolean;
  routineTypeId: number | null;
  routineType: TipoRutina | null;
  exercises: EjercicioDeRutina[];
  createdAt?: string | null;
  updatedAt?: string | null;
}

/** Datos para crear o editar una rutina */
export interface RutinaInput {
  name: string;
  description?: string;
  routineTypeId: number;
  exercises: { exerciseId: number; orderIndex: number; sets?: number; reps?: number; restSeconds?: number }[];
  isActive?: boolean;
}

/**
 * Rutinas y tipos de rutina para el administrador.
 * Endpoints: /api/routines y /api/routine-types
 */
@Injectable({ providedIn: 'root' })
export class RutinasService {
  private readonly http = inject(HttpClient);
  private readonly connection = inject(ConnectionService);
  private readonly offlineStorage = inject(OfflineStorageService);
  private readonly sync = inject(SyncService);
  private readonly url = `${environment.apiUrl}/routines`;
  private readonly urlTipos = `${environment.apiUrl}/routine-types`;
  private readonly cacheKeyRutinas = 'catalog:routines';

  async listar(): Promise<Rutina[]> {
    try {
      const rutinas = await firstValueFrom(this.http.get<Rutina[]>(this.url));
      await this.offlineStorage.guardarCache(this.cacheKeyRutinas, rutinas);
      return rutinas;
    } catch (error) {
      if (!this.connection.enLinea()) {
        const cached = await this.offlineStorage.leerCache<Rutina[]>(this.cacheKeyRutinas);
        if (cached) return cached.data;
      }
      throw error;
    }
  }

  /**
   * Rutina vigente para el colaborador: la activa más reciente.
   * El backend ordena las rutinas por nombre, así que tomar "la primera
   * activa" mostraría siempre la misma rutina sin importar cuál creó o
   * editó el administrador al final. Se elige por `updatedAt` (o `createdAt`)
   * más reciente, con el id mayor como desempate, y se devuelve tal cual
   * está guardada, sin agregarle ejercicios del catálogo.
   */
  async obtenerRutinaActiva(): Promise<Rutina | null> {
    const rutinas = await this.listar();
    const activas = rutinas.filter((r) => r.isActive);
    if (activas.length === 0) return null;
    const fecha = (r: Rutina): string => r.updatedAt ?? r.createdAt ?? '';
    return activas.reduce((mejor, r) =>
      fecha(r) > fecha(mejor) || (fecha(r) === fecha(mejor) && r.id > mejor.id) ? r : mejor,
    );
  }

  /**
   * Registra que el usuario realizó la rutina. El backend crea el
   * routine_log y, además, la entrada de auditoría.
   * `resultado.completed` indica si el reproductor terminó todos los
   * ejercicios por timer (true) o si el usuario omitió/finalizó antes (false).
   */
  async ejecutar(
    id: number,
    durationSeconds: number,
    resultado?: { completed?: boolean; completionPercentage?: number },
  ): Promise<void> {
    const payload = { durationSeconds, ...resultado };

    if (!this.connection.enLinea()) {
      const opId =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `offline-${Date.now()}-${id}`;
      await this.offlineStorage.encolar({
        id: opId,
        type: 'ROUTINE_EXECUTE',
        payload: { routineId: id, ...payload },
        createdAt: new Date().toISOString(),
        attempts: 0,
      });
      await this.sync.refrescarContador();
      return;
    }

    try {
      await firstValueFrom(this.http.post(`${this.url}/${id}/execute`, payload));
    } catch {
      const opId =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `retry-${Date.now()}-${id}`;
      await this.offlineStorage.encolar({
        id: opId,
        type: 'ROUTINE_EXECUTE',
        payload: { routineId: id, ...payload },
        createdAt: new Date().toISOString(),
        attempts: 0,
      });
      await this.sync.refrescarContador();
    }
  }

  obtener(id: number): Promise<Rutina> {
    return firstValueFrom(this.http.get<Rutina>(`${this.url}/${id}`));
  }

  crear(datos: RutinaInput): Promise<Rutina> {
    return firstValueFrom(this.http.post<Rutina>(this.url, datos));
  }

  editar(id: number, datos: Partial<RutinaInput>): Promise<Rutina> {
    return firstValueFrom(this.http.patch<Rutina>(`${this.url}/${id}`, datos));
  }

  /**
   * Inactiva la rutina. Si se realizó en los últimos 7 días, el backend pide
   * confirmación: se le pregunta al administrador y se reintenta con confirm=true.
   */
  async inactivar(id: number, confirmar: (mensaje: string) => boolean): Promise<boolean> {
    try {
      await firstValueFrom(this.http.delete(`${this.url}/${id}`));
      return true;
    } catch (error) {
      const mensaje = (error as HttpErrorResponse).error?.message as string | undefined;
      if (error instanceof HttpErrorResponse && error.status === 409 && mensaje?.includes('confirm')) {
        if (!confirmar(mensaje.replace(' Confirme la inactivación con ?confirm=true', ' ¿Deseas inactivarla de todos modos?'))) {
          return false;
        }
        await firstValueFrom(this.http.delete(`${this.url}/${id}`, { params: { confirm: 'true' } }));
        return true;
      }
      throw error;
    }
  }

  /** Reactiva una rutina inactiva. */
  async activar(id: number): Promise<void> {
    await firstValueFrom(this.http.patch(`${this.url}/${id}`, { isActive: true }));
  }

  listarTipos(): Promise<TipoRutina[]> {
    return firstValueFrom(this.http.get<TipoRutina[]>(this.urlTipos));
  }

  /** Busca el tipo por nombre (sin importar mayúsculas); si no existe lo crea, y si está inactivo lo reactiva. */
  async obtenerIdTipo(nombre: string): Promise<number> {
    const tipos = await this.listarTipos();
    const existente = tipos.find((t) => t.name.toLowerCase() === nombre.trim().toLowerCase());
    if (existente) {
      if (!existente.isActive) {
        await firstValueFrom(this.http.patch(`${this.urlTipos}/${existente.id}`, { isActive: true }));
      }
      return existente.id;
    }
    const nuevo = await firstValueFrom(this.http.post<TipoRutina>(this.urlTipos, { name: nombre.trim() }));
    return nuevo.id;
  }
}

/** Formatea segundos como "3 min 10 s". */
export function formatearTiempo(segundos: number | null): string {
  const total = Math.max(0, segundos ?? 0);
  const min = Math.floor(total / 60);
  const s = total % 60;
  if (min === 0) return `${s} s`;
  return s === 0 ? `${min} min` : `${min} min ${s} s`;
}
