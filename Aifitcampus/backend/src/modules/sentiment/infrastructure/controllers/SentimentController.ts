import { Response } from "express";
import { AuthRequest } from "../../../../shared/middleware/auth.middleware";
import { AppError } from "../../../../shared/utils/AppError";
import { AnalyzeSentimentDto } from "../../application/dto/AnalyzeSentimentDto";
import { AnalyzeSentiment } from "../../application/use-cases/AnalyzeSentiment";
import { GeminiSentimentAdapter } from "../adapters/GeminiSentimentAdapter";

const adapter = new GeminiSentimentAdapter();

export class SentimentController {
  /** POST /api/sentiment/analyze */
  static async analyze(req: AuthRequest, res: Response) {
    try {
      const body = req.body as AnalyzeSentimentDto;
      const result = await new AnalyzeSentiment(adapter).execute({
        emocion: body.emocion,
        emocionValor: body.emocionValor,
        comentario: body.comentario?.trim() || undefined,
      });
      return res.status(200).json(result);
    } catch (error) {
      if (error instanceof AppError) {
        return res.status(error.statusCode).json({ message: error.message });
      }
      console.error("[SentimentController]", error);
      return res.status(500).json({ message: "Error interno del servidor" });
    }
  }
}
