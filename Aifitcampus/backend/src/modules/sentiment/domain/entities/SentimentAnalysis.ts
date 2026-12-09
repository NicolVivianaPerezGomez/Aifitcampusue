/**
 * Resultado del análisis de sentimiento orientado a pausas activas.
 * El dominio no conoce Gemini ni Express: solo el contrato de negocio.
 */
export type SentimientoEtiqueta = "positivo" | "neutral" | "negativo";

export type EmocionUsuario =
  | "Excelente"
  | "Bien"
  | "Normal"
  | "Cansado"
  | "Estresado";

export interface EntradaSentimiento {
  emocion: EmocionUsuario;
  emocionValor: number;
  comentario?: string;
}

export interface ResultadoGemini {
  sentimiento: SentimientoEtiqueta;
  confianza: number;
  mensajeMotivacional: string;
  clavePausa: string;
  /** Indica si la respuesta salió de Gemini o del fallback local. */
  fuente: "asistente" | "local";
}

export interface RecomendacionPausa {
  nombre: string;
  categoria: string;
  mensaje: string;
  clavePausa: string;
  ruta: string;
  ejercicioId: number | null;
}

export interface AnalisisSentimiento {
  sentimiento: SentimientoEtiqueta;
  fuente: "asistente" | "local";
  resumen: string;
  confianza: number;
  recomendacion: RecomendacionPausa;
}
