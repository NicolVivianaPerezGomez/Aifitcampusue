import { Injectable, signal } from '@angular/core';
import { AnalisisSentimiento } from '../interfaces/analisis-sentimiento';
import { EstadoAnimo } from '../interfaces/animo';

export interface ContextoPausaRecomendada {
  animo: EstadoAnimo;
  comentario: string;
  analisis: AnalisisSentimiento;
  creadoEn: number;
}

/**
 * Estado en memoria de la última recomendación de pausa.
 * Permite que /user/inicio (u otras pantallas) lean el contexto
 * tras la redirección desde el análisis de sentimiento.
 */
@Injectable({ providedIn: 'root' })
export class RecomendacionPausaService {
  private readonly _contexto = signal<ContextoPausaRecomendada | null>(null);

  readonly contexto = this._contexto.asReadonly();

  guardar(animo: EstadoAnimo, comentario: string, analisis: AnalisisSentimiento): void {
    this._contexto.set({
      animo,
      comentario,
      analisis,
      creadoEn: Date.now(),
    });
  }

  limpiar(): void {
    this._contexto.set(null);
  }

  /** Consume el contexto una sola vez (p. ej. al entrar a la pausa). */
  tomar(): ContextoPausaRecomendada | null {
    const actual = this._contexto();
    this._contexto.set(null);
    return actual;
  }
}
