import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { OPCIONES_ANIMO, EstadoAnimo } from '../../../../core/interfaces/animo';
import { SesionPausa } from '../../../../core/models/sesion-pausa';
import { RecomendacionPausaService } from '../../../../core/services/recomendacion-pausa.service';
import { SentimientoService } from '../../../../core/services/sentimiento.service';
import { LogoUniempresarial } from '../../../../shared/components/logo-uniempresarial/logo-uniempresarial';

/**
 * Paso 1 de la sesión: el colaborador reporta cómo se siente.
 * Gemini (vía backend) analiza emoción + comentario y recomienda la pausa.
 */
@Component({
  imports: [LogoUniempresarial],
  selector: 'app-session',
  styleUrl: './session.css',
  templateUrl: './session.html',
})
export class Session {
  private readonly router = inject(Router);
  private readonly sentimientoService = inject(SentimientoService);
  private readonly recomendacionService = inject(RecomendacionPausaService);

  readonly opciones = OPCIONES_ANIMO;
  readonly sesion = signal(new SesionPausa());
  readonly analizando = signal(false);
  readonly error = signal<string | null>(null);

  readonly animoSeleccionado = computed(() => this.sesion().animoInicial);
  readonly analisis = computed(() => this.sesion().analisis);
  readonly recomendacion = computed(() => this.sesion().analisis?.recomendacion ?? null);

  seleccionar(animo: EstadoAnimo): void {
    this.error.set(null);
    this.sesion.update((s) => s.conAnimo(animo));
  }

  onComentario(event: Event): void {
    const value = (event.target as HTMLTextAreaElement).value;
    this.error.set(null);
    this.sesion.update((s) => s.conComentario(value));
  }

  /**
   * Envía emoción + comentario al backend (Gemini) y muestra la recomendación.
   */
  async analizar(): Promise<void> {
    const actual = this.sesion();
    if (!actual.animoInicial || this.analizando()) return;

    this.analizando.set(true);
    this.error.set(null);

    try {
      const analisis = await this.sentimientoService.analizar({
        emocion: actual.animoInicial.etiqueta,
        emocionValor: actual.animoInicial.valor,
        comentario: actual.comentario.trim() || undefined,
      });
      this.sesion.update((s) => s.conAnalisis(analisis));
    } catch {
      this.error.set('No pudimos analizar tu estado. Intenta de nuevo en unos segundos.');
    } finally {
      this.analizando.set(false);
    }
  }

  /** Guarda el contexto y redirige a la pausa activa recomendada. */
  empezarPausa(): void {
    const actual = this.sesion();
    if (!actual.animoInicial || !actual.analisis) return;

    this.recomendacionService.guardar(
      actual.animoInicial,
      actual.comentario.trim(),
      actual.analisis,
    );

    const ruta = actual.analisis.recomendacion.ruta || '/user/inicio';
    void this.router.navigateByUrl(ruta);
  }

  /** Limpia el resultado y permite un nuevo análisis. */
  volverAAnalizar(): void {
    this.error.set(null);
    this.sesion.update((s) => s.sinAnalisis());
  }

  salir(): void {
    this.recomendacionService.limpiar();
    void this.router.navigateByUrl('/user/inicio');
  }
}
