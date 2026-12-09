import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { PuntoGrafico, ResumenEstadisticas, ResumenUsuario } from '../interfaces/estadisticas';
import { AuthService } from './auth.service';
import { EstadisticasAvanzadasService, AdvancedStats } from './estadisticas-avanzadas.service';

/** Usuario tal como lo devuelve el backend (GET /api/users) */
interface UsuarioApi {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  statusId: number;
  role: { id: number; name: string } | null;
}

/** Ejercicio tal como lo devuelve el backend (GET /api/exercises) */
interface EjercicioApi {
  id: number;
  name: string;
  isActive: boolean;
}

/** Rutina log del backend (GET /api/routines/history/me) */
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
 * Entrega los indicadores de bienestar y cumplimiento.
 * Los datos vienen del backend: /api/users, /api/exercises, /api/routines/history/me
 * y /api/stats/advanced para métricas avanzadas.
 */
@Injectable({ providedIn: 'root' })
export class EstadisticasService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly statsAvanzadas = inject(EstadisticasAvanzadasService);
  private readonly urlUsuarios = `${environment.apiUrl}/users`;
  private readonly urlEjercicios = `${environment.apiUrl}/exercises`;
  private readonly urlHistorial = `${environment.apiUrl}/routines/history/me`;

  /** Devuelve el resumen que alimenta el panel del administrador. */
  async obtenerResumenAdmin(): Promise<ResumenEstadisticas> {
    const [usuarios, ejercicios, advanced] = await Promise.all([
      firstValueFrom(this.http.get<UsuarioApi[]>(this.urlUsuarios)),
      firstValueFrom(this.http.get<EjercicioApi[]>(this.urlEjercicios)),
      this.statsAvanzadas.obtener(),
    ]);

    const usuariosActivos = usuarios.filter((u) => u.statusId === 1).length;
    const ejerciciosActivos = ejercicios.filter((e) => e.isActive).length;

    return {
      usuariosActivos,
      usuariosTotales: usuarios.length,
      ejerciciosActivos,
      pausasSemana: advanced.pausasSemana,
      cumplimiento: advanced.cumplimiento,
      animoPromedio: advanced.animoPromedio,
      minutosInvertidos: advanced.minutosInvertidos,
      pausasOmitidas: advanced.pausasOmitidas,
      tasaRespuesta: advanced.tasaRespuesta,
      cumplimientoSemanal: advanced.cumplimientoSemanal.map((s) => ({
        etiqueta: this.formatearSemana(s.weekStart),
        valor: s.cumplimiento,
      })),
      animoSemanal: advanced.animoSemanal.map((s) => ({
        etiqueta: this.formatearSemana(s.weekStart),
        valor: s.animoPromedio,
      })),
      minutosSemanales: advanced.minutosSemanales.map((s) => ({
        etiqueta: this.formatearSemana(s.weekStart),
        valor: s.minutos,
      })),
      participacionFranja: this.convertirFranjaStats(advanced.participacionFranja),
      distribucionAnimo: this.convertirDistribucionAnimo(advanced.distribucionAnimo),
      usuariosDestacados: advanced.usuariosDestacados,
      ejerciciosPopulares: advanced.ejerciciosPopulares,
    };
  }

  /**
   * Devuelve los indicadores personales del tablero del colaborador.
   */
  async obtenerResumenUsuario(nombre: string): Promise<ResumenUsuario> {
    try {
      const logs = await firstValueFrom(this.http.get<RoutineLogApi[]>(this.urlHistorial));
      // El backend guarda `completada`/`abandonada`; se acepta también el inglés.
      const completados = logs.filter((l) => {
        const estado = l.status?.trim().toLowerCase();
        return estado === 'completada' || estado === 'completed';
      });
      const totalSegundos = completados.reduce((acc, l) => acc + (l.durationSeconds ?? 0), 0);
      const haceSieteDias = Date.now() - 7 * 24 * 60 * 60 * 1000;
      const sesionesSemana = logs.filter(
        (l) => new Date(l.startedAt).getTime() >= haceSieteDias,
      ).length;

      return {
        nombre,
        saludo: this.generarSaludo(),
        pausasCompletadas: completados.length,
        sesionesSemana,
        rachaDias: this.calcularRacha(completados),
        cumplimiento: logs.length > 0 ? Math.round((completados.length / logs.length) * 100) : 0,
        minutosInvertidos: Math.round(totalSegundos / 60),
        proximaPausa: {
          dia: 'Por definir',
          hora: '--:--',
          duracionMinutos: 0,
          dias: 'Por definir',
        },
        actividadSemana: this.generarActividadSemana(logs),
      };
    } catch {
      return {
        nombre,
        saludo: this.generarSaludo(),
        pausasCompletadas: 0,
        sesionesSemana: 0,
        rachaDias: 0,
        cumplimiento: 0,
        minutosInvertidos: 0,
        proximaPausa: {
          dia: 'Por definir',
          hora: '--:--',
          duracionMinutos: 0,
          dias: 'Por definir',
        },
        actividadSemana: [],
      };
    }
  }

  /** Genera el saludo según la hora del día. */
  private generarSaludo(): string {
    const hora = new Date().getHours();
    if (hora < 12) return 'Buenos días';
    if (hora < 18) return 'Buenas tardes';
    return 'Buenas noches';
  }

  /** Calcula la racha de días consecutivos con pausas completadas. */
  private calcularRacha(logs: RoutineLogApi[]): number {
    if (logs.length === 0) return 0;
    const claveDia = (fecha: Date): string => {
      const mes = String(fecha.getMonth() + 1).padStart(2, '0');
      const dia = String(fecha.getDate()).padStart(2, '0');
      return `${fecha.getFullYear()}-${mes}-${dia}`;
    };
    const dias = new Set(logs.map((l) => claveDia(new Date(l.startedAt))));
    let racha = 0;
    const hoy = new Date();
    for (let i = 0; i < 365; i++) {
      const fecha = new Date(hoy);
      fecha.setDate(fecha.getDate() - i);
      const clave = claveDia(fecha);
      if (dias.has(clave)) {
        racha++;
      } else if (i > 0) {
        break;
      }
    }
    return racha;
  }

  /** Genera los puntos para el gráfico de actividad semanal. */
  private generarActividadSemana(logs: RoutineLogApi[]): PuntoGrafico[] {
    const diasSemana = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
    const hoy = new Date();
    const diaActual = hoy.getDay();
    const primerDia = new Date(hoy);
    primerDia.setDate(hoy.getDate() - ((diaActual + 6) % 7));

    return diasSemana.map((etiqueta, i) => {
      const fecha = new Date(primerDia);
      fecha.setDate(primerDia.getDate() + i);
      const clave = fecha.toISOString().slice(0, 10);
      const count = logs.filter((l) => l.startedAt.slice(0, 10) === clave).length;
      return { etiqueta, valor: count };
    });
  }

  private formatearSemana(weekStart: string): string {
    const fecha = new Date(`${weekStart}T00:00:00`);
    return new Intl.DateTimeFormat('es-CO', { day: '2-digit', month: 'short' }).format(fecha);
  }

  /** Convierte FranjaStats del backend a PuntoGrafico del frontend. */
  private convertirFranjaStats(stats: AdvancedStats['participacionFranja']): PuntoGrafico[] {
    return stats.map((s) => ({
      etiqueta: s.franja,
      valor: s.cantidad,
    }));
  }

  /** Convierte DistribucionAnimo del backend a PuntoGrafico del frontend. */
  private convertirDistribucionAnimo(stats: AdvancedStats['distribucionAnimo']): PuntoGrafico[] {
    return stats.map((s) => ({
      etiqueta: s.animo,
      valor: s.cantidad,
    }));
  }

}
