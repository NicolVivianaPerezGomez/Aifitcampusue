import { EmocionUsuario } from "../../domain/entities/SentimentAnalysis";

/** Body de POST /api/sentiment/analyze */
export interface AnalyzeSentimentDto {
  emocion: EmocionUsuario;
  emocionValor: number;
  comentario?: string;
}
