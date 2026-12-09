/**
 * Opción de estado de ánimo que el usuario reporta antes o después de una pausa.
 * Las etiquetas deben coincidir con el contrato del backend (/sentiment/analyze).
 */
export type EtiquetaAnimo = 'Excelente' | 'Bien' | 'Normal' | 'Cansado' | 'Estresado';

export interface EstadoAnimo {
  valor: number;
  etiqueta: EtiquetaAnimo;
  emoji: string;
}

/** Catálogo canónico de ánimos (selector de sesión / sentimiento). */
export const OPCIONES_ANIMO: readonly EstadoAnimo[] = [
  { valor: 5, etiqueta: 'Excelente', emoji: '😄' },
  { valor: 4, etiqueta: 'Bien', emoji: '🙂' },
  { valor: 3, etiqueta: 'Normal', emoji: '😐' },
  { valor: 2, etiqueta: 'Cansado', emoji: '😞' },
  { valor: 1, etiqueta: 'Estresado', emoji: '😫' },
] as const;
