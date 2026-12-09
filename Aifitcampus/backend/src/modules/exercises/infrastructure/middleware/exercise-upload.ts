// Subida de videos/imágenes de ejercicios al backend (multer).
// Los archivos quedan en backend/uploads/ y se sirven en /uploads/<archivo>;
// en la BD se guarda solo la ruta corta (/uploads/...), no enlaces del servidor.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import multer from "multer";
import { NextFunction, Request, Response } from "express";
import { AppError } from "../../../../shared/utils/AppError";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOADS_DIR = path.resolve(__dirname, "../../../../../uploads");
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const MAX_UPLOAD_MB = 50;

const EXTENSION_POR_TIPO: Record<string, string> = {
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
  "video/x-msvideo": ".avi",
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/gif": ".gif",
  "image/webp": ".webp",
  "image/svg+xml": ".svg",
};

const storage = multer.diskStorage({
  destination: UPLOADS_DIR,
  filename: (_req, file, cb) => {
    const ext =
      EXTENSION_POR_TIPO[file.mimetype] ??
      path.extname(file.originalname).toLowerCase();
    const aleatorio = Math.random().toString(36).slice(2, 10);
    cb(null, `${Date.now()}-${aleatorio}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("video/") || file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new AppError("Solo se permiten archivos de video o imagen.", 400));
    }
  },
});

/** Espera un campo de formulario llamado "file" y traduce los errores de multer. */
export const uploadExerciseFile = (req: Request, res: Response, next: NextFunction) => {
  upload.single("file")(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return next(new AppError(`El archivo supera ${MAX_UPLOAD_MB} MB.`, 400));
      }
      return next(new AppError("No fue posible subir el archivo.", 400));
    }
    next(err ?? undefined);
  });
};
