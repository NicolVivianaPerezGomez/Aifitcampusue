import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { formatearDuracion } from '../../../../core/interfaces/ejercicio';
import { PasoRutina, prepararPaso } from '../../../../core/interfaces/paso-rutina';
import { PausasUsuarioService } from '../../../../core/services/pausas-usuario.service';
import {
  ContextoPausaRecomendada,
  RecomendacionPausaService,
} from '../../../../core/services/recomendacion-pausa.service';
import { Rutina, RutinasService } from '../../../../core/services/rutinas.service';
import { mostrarCuadroVideo } from '../../../../core/utils/recurso-local';
import { RelojContador } from '../../../../shared/components/reloj-contador/reloj-contador';

/**
 * Inicio: reproductor de la rutina activa configurada por el administrador.
 * Muestra los ejercicios en el orden, series, repeticiones y descansos de la rutina.
 */
@Component({
  imports: [RelojContador],
  selector: 'app-user-inicio',
  styleUrl: './inicio.css',
  templateUrl: './inicio.html',
})
export class Inicio {
  private readonly rutinasService = inject(RutinasService);
  private readonly pausasService = inject(PausasUsuarioService);
  private readonly recomendacionService = inject(RecomendacionPausaService);
  private readonly router = inject(Router);

  /** Contexto de Gemini al llegar desde el análisis de sentimiento. */
  readonly sugerenciaIa = signal<ContextoPausaRecomendada | null>(null);

  /** Reloj de la sesión: arranca cuando la rutina termina de cargar. */
  private inicioEn: number | null = null;
  private pausaInicioEn: number | null = null;
  private pausaAcumuladaMs = 0;
  private finalizado = false;
  /** Índices de ejercicios cuyo timer de la última serie llegó a cero. */
  private readonly ejerciciosCompletados = new Set<number>();
  /** Segundos de timer ya cumplidos, por segmento (índice:serie:fase). */
  private readonly segmentosCompletados = new Map<string, number>();

  private readonly videoEl = viewChild<ElementRef<HTMLVideoElement>>('videoPlayer');
  private readonly mediaBox = viewChild<ElementRef<HTMLElement>>('mediaBox');

  /** Rutina activa creada por el administrador. */
  readonly rutina = signal<Rutina | null>(null);
  readonly cargando = signal(true);

  /** Ejercicios de la rutina en el orden configurado por el admin. */
  readonly pasos = computed(() =>
    [...(this.rutina()?.exercises ?? [])]
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map(prepararPaso),
  );

  readonly indice = signal(0);
  readonly serieActual = signal(1);
  readonly enDescanso = signal(false);
  readonly pausado = signal(false);
  readonly sonidoActivo = signal(true);
  readonly timerKey = signal(0);
  readonly vista360 = signal(false);

  readonly formatear = formatearDuracion;
  readonly mostrarCuadro = mostrarCuadroVideo;

  readonly hayRutina = computed(() => this.pasos().length > 0);

  readonly total = computed(() => this.pasos().length);

  readonly actual = computed((): PasoRutina | null => {
    const lista = this.pasos();
    if (!lista.length) return null;
    return lista[Math.min(this.indice(), lista.length - 1)] ?? null;
  });

  readonly siguiente = computed((): PasoRutina | null => {
    const lista = this.pasos();
    const i = this.indice() + 1;
    return i < lista.length ? lista[i] : null;
  });

  readonly progresoTexto = computed(() => {
    const t = this.total();
    return t ? `${this.indice() + 1} de ${t}` : '—';
  });

  readonly seriesTotales = computed(() => this.actual()?.series ?? 0);

  readonly pctSeries = computed(() => {
    const total = this.seriesTotales();
    if (!total) return 0;
    return (this.serieActual() / total) * 100;
  });

  /** Segundos que debe mostrar el reloj: ejercicio o descanso entre series. */
  readonly segundosPaso = computed(() => {
    const paso = this.actual();
    if (!paso) return 0;
    return this.enDescanso() ? paso.descanso ?? 0 : paso.duracionSegundos;
  });

  readonly etiquetaTiempo = computed(() =>
    this.enDescanso() ? 'Descanso' : 'Tiempo restante',
  );

  constructor() {
    this.sugerenciaIa.set(this.recomendacionService.tomar());
    void this.cargarRutina();

    effect(() => {
      const video = this.videoEl()?.nativeElement;
      if (!video) return;
      video.muted = !this.sonidoActivo();
      if (this.pausado()) {
        video.pause();
      } else {
        // Si el navegador bloquea el autoplay con sonido, se reproduce
        // silenciado para que el video siempre se vea.
        void video.play().catch(() => {
          if (!video.muted) {
            video.muted = true;
            this.sonidoActivo.set(false);
            void video.play().catch(() => undefined);
          }
        });
      }
    });

    effect(() => {
      const len = this.pasos().length;
      if (len === 0) {
        this.indice.set(0);
        return;
      }
      if (this.indice() >= len) {
        this.indice.set(len - 1);
      }
    });
  }

  previewDe(paso: PasoRutina): string {
    return paso.tipoRecurso === 'image' ? paso.urlRecurso ?? '' : '';
  }

  togglePausa(): void {
    if (!this.hayRutina()) return;
    this.pausado.update((v) => !v);
    if (this.pausado()) {
      this.pausaInicioEn = Date.now();
    } else if (this.pausaInicioEn !== null) {
      this.pausaAcumuladaMs += Date.now() - this.pausaInicioEn;
      this.pausaInicioEn = null;
    }
  }

  toggleSonido(): void {
    this.sonidoActivo.update((v) => !v);
  }

  toggleVista360(): void {
    this.vista360.update((v) => !v);
  }

  pantallaCompleta(): void {
    const box = this.mediaBox()?.nativeElement;
    if (!box) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void box.requestFullscreen();
    }
  }

  anterior(): void {
    if (this.indice() <= 0) return;
    this.indice.update((i) => i - 1);
    this.resetPaso();
  }

  siguienteEjercicio(): void {
    const ultimo = this.total() - 1;
    if (ultimo < 0) return;
    if (this.indice() >= ultimo) {
      // "Finalizar" a mano antes de que el timer del último ejercicio llegue
      // a cero: la sesión no se completó, queda como omitida.
      void this.finalizarRutina(false);
      return;
    }
    this.avanzarEjercicio();
  }

  /** Avanza al siguiente ejercicio sin registrar la sesión. */
  private avanzarEjercicio(): void {
    this.indice.update((i) => i + 1);
    this.resetPaso();
  }

  /** Omite la sesión en curso: se registra como omitida y va a Mis pausas. */
  omitirSesion(): void {
    if (!this.hayRutina()) return;
    void this.finalizarRutina(false);
  }

  irA(paso: number): void {
    if (paso < 0 || paso >= this.total()) return;
    this.indice.set(paso);
    this.resetPaso();
  }

  /**
   * Fin del reloj actual. Si hay descanso pendiente lo consume; si quedan
   * series repite el ejercicio; si no, pasa al siguiente ejercicio.
   */
  onTiempoAgotado(): void {
    const paso = this.actual();
    if (!paso) return;

    const claveSegmento = `${this.indice()}:${this.serieActual()}:${this.enDescanso() ? 'descanso' : 'ejercicio'}`;
    this.segmentosCompletados.set(claveSegmento, this.segundosPaso());

    if (this.enDescanso()) {
      this.enDescanso.set(false);
      this.timerKey.update((k) => k + 1);
      this.pausado.set(false);
      this.pausaInicioEn = null;
      return;
    }

    if (this.serieActual() < paso.series) {
      this.serieActual.update((s) => s + 1);
      this.enDescanso.set((paso.descanso ?? 0) > 0);
      this.timerKey.update((k) => k + 1);
      this.pausado.set(false);
      this.pausaInicioEn = null;
      return;
    }

    this.ejerciciosCompletados.add(this.indice());
    if (this.indice() >= this.total() - 1) {
      // Solo es "completada" si ningún ejercicio/serie se saltó en el camino.
      void this.finalizarRutina(this.ejerciciosCompletados.size === this.total());
      return;
    }
    this.avanzarEjercicio();
  }

  /** Carga la rutina activa (con sus ejercicios) desde el backend. */
  private async cargarRutina(): Promise<void> {
    try {
      const rutina = await this.rutinasService.obtenerRutinaActiva();
      this.rutina.set(rutina);
      if (rutina) {
        // El tiempo de sesión cuenta desde que la rutina está en pantalla.
        this.inicioEn = Date.now();
        this.pausaInicioEn = null;
        this.pausaAcumuladaMs = 0;
      }
    } catch {
      this.rutina.set(null);
    } finally {
      this.cargando.set(false);
    }
  }

  /** Al terminar la secuencia: registra log/auditoría y va a Mis pausas. */
  private async finalizarRutina(completada: boolean): Promise<void> {
    if (this.finalizado) return;
    this.finalizado = true;
    await this.registrarEjecucion(completada);
    await this.pausasService.notificarRutinaCompletada();
    await this.router.navigateByUrl('/user/mis-pausas');
  }

  /** Envía la ejecución al backend para que quede en routine_logs y audits. */
  private async registrarEjecucion(completada: boolean): Promise<void> {
    const rutina = this.rutina();
    if (!rutina) return;
    const totalPlanificado = this.pasos().reduce(
      (acc, paso) =>
        acc + paso.duracionSegundos * paso.series + (paso.descanso ?? 0) * Math.max(0, paso.series - 1),
      0,
    );
    const segundosCumplidos = [...this.segmentosCompletados.values()].reduce((a, b) => a + b, 0);
    const completionPercentage = completada
      ? 100
      : totalPlanificado > 0
        ? Math.min(99, Math.round((segundosCumplidos / totalPlanificado) * 100))
        : 0;
    try {
      await this.rutinasService.ejecutar(rutina.id, this.segundosActivos(), {
        completed: completada,
        completionPercentage,
      });
    } catch {
      // Si falla el registro, no se bloquea la navegación a Mis pausas.
    }
  }

  /** Segundos reales de sesión, sin contar el tiempo pausado. */
  private segundosActivos(): number {
    if (this.inicioEn === null) return 0;
    const pausaAbierta = this.pausaInicioEn !== null ? Date.now() - this.pausaInicioEn : 0;
    const ms = Date.now() - this.inicioEn - this.pausaAcumuladaMs - pausaAbierta;
    return Math.max(0, Math.round(ms / 1000));
  }

  private resetPaso(): void {
    this.serieActual.set(1);
    this.enDescanso.set(false);
    this.pausado.set(false);
    if (this.pausaInicioEn !== null) {
      this.pausaAcumuladaMs += Date.now() - this.pausaInicioEn;
      this.pausaInicioEn = null;
    }
    this.vista360.set(false);
    this.timerKey.update((k) => k + 1);
  }
}
