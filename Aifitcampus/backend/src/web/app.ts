
import express from "express";
import cors from "cors";
import envs from "../shared/config/environment-vars";

import userRoutes from "../modules/users/infrastructure/routes/UserRoutes";
import roleRoutes from "../modules/roles/infrastructure/routes/RoleRoutes";
import exerciseRoutes from "../modules/exercises/infrastructure/routes/ExerciseRoutes";
import badgeRoutes from "../modules/badges/infrastructure/routes/BadgeRoutes";
import routineRoutes from "../modules/routines/infrastructure/routes/RoutineRoutes";
import auditRoutes from "../modules/audits/infrastructure/routes/AuditRoutes";
import statsRoutes from "../modules/statistics/infrastructure/routes/StatsRoutes";
import notificationRoutes from "../modules/notifications/infrastructure/routes/NotificationRoutes";
import sentimentRoutes from "../modules/sentiment/infrastructure/routes/SentimentRoutes";

import { errorHandler } from "../shared/middleware/error-handler.middleware";
import { UPLOADS_DIR } from "../modules/exercises/infrastructure/middleware/exercise-upload";

// EP03 (Áreas) no tiene módulo/rutas propias: el diagrama aprobado no tiene
// tabla `areas`, así que se maneja como parte de `user` (ver /users/:id/department).

class App {
  private app: express.Application;

  constructor() {
    this.app = express();
    this.middlewares();
    this.routes();
    this.app.use(errorHandler);
  }

  private middlewares(): void {
    const extraOrigins = (envs.FRONTEND_URLS ?? "")
      .split(",")
      .map((v: string) => v.trim())
      .filter(Boolean);

    const allowedOrigins = Array.from(
      new Set(
        [
          envs.FRONTEND_URL,
          ...extraOrigins,
          "http://localhost:4200",
          "http://127.0.0.1:4200",
          "http://localhost:8080",
          "http://127.0.0.1:8080",
          "http://localhost:8082",
          "http://127.0.0.1:8082",
        ].filter(Boolean),
      ),
    );

    this.app.use(
      cors({
        origin: (origin, callback) => {
          if (!origin || allowedOrigins.includes(origin)) {
            callback(null, true);
            return;
          }
          callback(new Error(`CORS bloqueado para origen: ${origin}`));
        },
        credentials: true,
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization"],
      })
    );

    this.app.use(express.json());

    // Videos/imágenes subidos desde el panel de ejercicios
    this.app.use("/uploads", express.static(UPLOADS_DIR));
  }

  private routes(): void {
    this.app.use("/api", userRoutes); // EP01 + EP03 (department)
    this.app.use("/api", roleRoutes); // EP02
    this.app.use("/api", exerciseRoutes); // Ejercicios (por video) y categorías
    this.app.use("/api", badgeRoutes); // Insignias
    this.app.use("/api", routineRoutes); // Rutinas, tipos de rutina e historial
    this.app.use("/api", auditRoutes); // Auditoría
    this.app.use("/api", statsRoutes); // Estadísticas avanzadas
    this.app.use("/api/notifications", notificationRoutes); // Notificaciones
    this.app.use("/api", sentimentRoutes); // Análisis de sentimiento (Gemini)
  }

  getApp() {
    return this.app;
  }
}

export default new App().getApp();
