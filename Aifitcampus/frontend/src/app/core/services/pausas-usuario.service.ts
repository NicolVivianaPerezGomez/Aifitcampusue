import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom, BehaviorSubject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { HttpClient } from '@angular/common/http';
import { ResumenMisPausas, HistorialPausa } from '../interfaces/mis-pausas';
import { AuthService } from './auth.service';
import { ConnectionService } from '../offline/services/connection.service';
import { OfflineStorageService } from '../offline/services/offline-storage.service';

/** Rutina log tal como la devuelve el backend (GET /api/routines/history/me) */
interface RoutineLogApi {
  id: number;
  routineId: number;
  routineName: string | null;
  startedAt: string;
  endedAt: string | null;
  completionPercentage: number | null;
  status: string | null;
  durationSeconds: number | null;
}

/**
 * Historial y métricas personales del colaborador (Mis pausas).
 * Los datos vienen del backend: GET /api/routines/history/me
 */
@Injectable({ providedIn: 'root' })
export class PausasUsuarioService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly connection = inject(ConnectionService);
  private readonly offlineStorage = inject(OfflineStorageService);
  private readonly url = `${environment.apiUrl}/routines/history/me`;
  private readonly cacheKey = 'user:mis-pausas';

  readonly cargando = signal(false);
  /** Fecha ISO de la última sincronización exitosa (consulta offline nivel 2). */
  readonly ultimaActualizacion = signal<string | null>(null);
  private readonly resumenSubject = new BehaviorSubject<ResumenMisPausas | null>(null);
  readonly resumen$ = this.resumenSubject.asObservable();

  async obtenerResumen(): Promise<ResumenMisPausas> {
    this.cargando.set(true);
    try {
      const logs = await firstValueFrom(this.http.get<RoutineLogApi[]>(this.url));
      const resumen = this.calcularResumen(logs);
      const updatedAt = new Date().toISOString();
      await this.offlineStorage.guardarCache(this.cacheKey, resumen);
      this.ultimaActualizacion.set(updatedAt);
      this.resumenSubject.next(resumen);
      return resumen;
    } catch {
      const cached = await this.offlineStorage.leerCache<ResumenMisPausas>(this.cacheKey);
      if (cached && (!this.connection.enLinea() || cached.data)) {
        this.ultimaActualizacion.set(cached.updatedAt);
        this.resumenSubject.next(cached.data);
        return cached.data;
      }
      const vacio = this.resumenVacio();
      this.resumenSubject.next(vacio);
      return vacio;
    } finally {
      this.cargando.set(false);
    }
  }

  /** Notifica que una rutina se completó y refresca los datos. */
  async notificarRutinaCompletada(): Promise<void> {
    await this.obtenerResumen();
  }

  private calcularResumen(logs: RoutineLogApi[]): ResumenMisPausas {
    const completadas = logs.filter((l) => this.esCompletada(l));
    const totalSegundos = completadas.reduce((acc, l) => acc + (l.durationSeconds ?? 0), 0);
    const haceSieteDias = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const sesionesSemana = logs.filter(
      (l) => new Date(l.startedAt).getTime() >= haceSieteDias,
    ).length;
    const ahora = new Date();
    const diasActivosMes = new Set(
      logs
        .map((l) => new Date(l.startedAt))
        .filter((f) => f.getFullYear() === ahora.getFullYear() && f.getMonth() === ahora.getMonth())
        .map((f) => this.claveDia(f)),
    ).size;

    const historial: HistorialPausa[] = logs.map((l, i) => ({
      id: String(l.id),
      fecha: this.formatearFecha(l.startedAt),
      ejercicio: l.routineName ?? 'Rutina',
      duracionSegundos: l.durationSeconds ?? 0,
      porcentaje: l.completionPercentage ?? 0,
      animo: this.animoDesdeEstado(l.status),
      completada: this.esCompletada(l),
    }));

    return {
      rachaDias: this.calcularRacha(completadas),
      cumplimiento: logs.length > 0 ? Math.round((completadas.length / logs.length) * 100) : 0,
      pausasCompletadas: completadas.length,
      pausasProgramadas: logs.length,
      sesionesSemana,
      minutosInvertidos: Math.round(totalSegundos / 60),
      diasActivosMes,
      tasaFinalizacion: logs.length > 0 ? Math.round((completadas.length / logs.length) * 100) : 0,
      historial,
    };
  }

  private resumenVacio(): ResumenMisPausas {
    return {
      rachaDias: 0,
      cumplimiento: 0,
      pausasCompletadas: 0,
      pausasProgramadas: 0,
      sesionesSemana: 0,
      minutosInvertidos: 0,
      diasActivosMes: 0,
      tasaFinalizacion: 0,
      historial: [],
    };
  }

  private formatearFecha(iso: string): string {
    const fecha = new Date(iso);
    const hoy = new Date();
    const ayer = new Date(hoy);
    ayer.setDate(hoy.getDate() - 1);

    const esHoy = fecha.toDateString() === hoy.toDateString();
    const esAyer = fecha.toDateString() === ayer.toDateString();

    const hora = fecha.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
    if (esHoy) return `Hoy · ${hora}`;
    if (esAyer) return `Ayer · ${hora}`;

    const dias = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    return `${dias[fecha.getDay()]} · ${hora}`;
  }

  /**
   * El backend guarda `completada`/`abandonada` (ROUTINE_LOG_STATUS).
   * Se acepta también el término en inglés por registros antiguos.
   * Cualquier otro estado (abandonada, omitida, parcial) cuenta como omitida.
   */
  private esCompletada(log: RoutineLogApi): boolean {
    const estado = log.status?.trim().toLowerCase();
    if (estado === 'completada' || estado === 'completed') return true;
    return !estado && (log.completionPercentage ?? 0) >= 100;
  }

  private animoDesdeEstado(status: string | null): string {
    switch (status?.trim().toLowerCase()) {
      case 'completada':
      case 'completed': return 'Bien';
      case 'abandonada':
      case 'abandoned':
      case 'partial': return 'Normal';
      default: return 'Cansado';
    }
  }

  private claveDia(fecha: Date): string {
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');
    return `${fecha.getFullYear()}-${mes}-${dia}`;
  }

  private calcularRacha(logs: RoutineLogApi[]): number {
    if (logs.length === 0) return 0;
    const dias = new Set(logs.map((l) => this.claveDia(new Date(l.startedAt))));
    let racha = 0;
    const hoy = new Date();
    for (let i = 0; i < 365; i++) {
      const fecha = new Date(hoy);
      fecha.setDate(hoy.getDate() - i);
      const clave = this.claveDia(fecha);
      if (dias.has(clave)) racha++;
      else if (i > 0) break;
    }
    return racha;
  }
}
