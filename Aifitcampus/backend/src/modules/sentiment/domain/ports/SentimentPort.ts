import { EntradaSentimiento, ResultadoGemini } from "../entities/SentimentAnalysis";

/**
 * Puerto de salida: el caso de uso pide análisis; el adaptador Gemini lo cumple.
 */
export interface SentimentPort {
  analizar(entrada: EntradaSentimiento): Promise<ResultadoGemini>;
}
