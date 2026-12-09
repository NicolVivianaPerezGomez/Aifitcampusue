import { Request, Response, NextFunction } from "express";
import joi from "joi";

const EMOCIONES = ["Excelente", "Bien", "Normal", "Cansado", "Estresado"] as const;

const schema = joi.object({
  emocion: joi
    .string()
    .valid(...EMOCIONES)
    .required()
    .messages({ "any.only": "emocion inválida" }),
  emocionValor: joi.number().integer().min(1).max(5).required(),
  comentario: joi.string().allow("").max(500).optional(),
});

export function validateAnalyzeSentiment(req: Request, res: Response, next: NextFunction) {
  const { error, value } = schema.validate(req.body, { abortEarly: false, stripUnknown: true });
  if (error) {
    return res.status(400).json({
      message: "Datos inválidos",
      details: error.details.map((d) => d.message),
    });
  }
  req.body = value;
  next();
}
