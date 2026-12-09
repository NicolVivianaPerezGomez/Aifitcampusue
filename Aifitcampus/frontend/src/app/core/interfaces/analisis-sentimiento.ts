import { EstadoAnimo } from './animo';

/** Etiqueta de sentimiento que devuelve el asistente Gemini (o fallback local). */
export type SentimientoEtiqueta = 'positivo' | 'neutral' | 'negativo';

export interface RecomendacionPausa {
  nombre: string;
  categoria: string;
  mensaje: string;
  clavePausa: string;
  /** Ruta Angular a la que se redirige al empezar la pausa. */
  ruta: string;
  ejercicioId: number | null;
}

export interface AnalisisSentimiento {
  sentimiento: SentimientoEtiqueta;
  fuente: 'asistente' | 'local';
  resumen: string;
  confianza: number;
  recomendacion: RecomendacionPausa;
}

export interface SolicitudAnalisisSentimiento {
  emocion: EstadoAnimo['etiqueta'];
  emocionValor: number;
  comentario?: string;
}
