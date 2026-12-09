import { Router } from "express";
import { authMiddleware } from "../../../../shared/middleware/auth.middleware";
import { SentimentController } from "../controllers/SentimentController";
import { validateAnalyzeSentiment } from "../validations/sentiment-validation";

const router = Router();

router.post(
  "/sentiment/analyze",
  authMiddleware,
  validateAnalyzeSentiment,
  SentimentController.analyze,
);

export default router;
