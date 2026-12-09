import {
  EmocionUsuario,
  SentimientoEtiqueta,
} from "../../domain/entities/SentimentAnalysis";

/**
 * Catálogo tipado de pausas sugeridas según emoción + sentimiento.
 * Las claves permiten cruzar con ejercicios reales del catálogo (por nombre/categoría).
 */
export interface PlantillaPausa {
  clave: string;
  nombre: string;
  categoria: string;
  mensajePorSentimiento: Record<SentimientoEtiqueta, string>;
  /** Palabras para emparejar con ejercicios/categorías del admin. */
  keywords: string[];
}

export const CATALOGO_PAUSAS: Record<EmocionUsuario, PlantillaPausa> = {
  Excelente: {
    clave: "movilidad-energetica",
    nombre: "movilidad energética",
    categoria: "Cuerpo completo",
    keywords: ["caminata", "piernas", "movilidad", "cardio", "estiramiento"],
    mensajePorSentimiento: {
      positivo: "Excelente momento: canaliza esa energía con una pausa dinámica.",
      neutral: "Mantén el ritmo con una pausa corta y activa.",
      negativo: "Aunque el comentario suena bajo, tu ánimo base es alto: una pausa suave te equilibra.",
    },
  },
  Bien: {
    clave: "caminata",
    nombre: "caminata",
    categoria: "Piernas",
    keywords: ["caminata", "piernas", "paso", "marcha", "estiramiento"],
    mensajePorSentimiento: {
      positivo: "Vas bien: refuerza ese ánimo con una pausa ligera.",
      neutral: "Un paseo corto te ayuda a sostener ese bienestar.",
      negativo: "Tu ánimo está bien; el comentario pide cuidado: elige una caminata suave.",
    },
  },
  Normal: {
    clave: "estiramiento-cuello",
    nombre: "estiramiento de cuello",
    categoria: "Cuello",
    keywords: ["cuello", "estiramiento", "hombros", "espalda", "movilidad"],
    mensajePorSentimiento: {
      positivo: "Estado estable: un estiramiento breve te mantiene concentrado.",
      neutral: "Pausa neutra ideal: moviliza cuello y hombros unos minutos.",
      negativo: "Equilibra la tensión con movilidad suave de cuello.",
    },
  },
  Cansado: {
    clave: "movilidad-suave",
    nombre: "movilidad suave",
    categoria: "Hombros",
    keywords: ["hombros", "suave", "relaj", "movilidad", "cuello", "respir"],
    mensajePorSentimiento: {
      positivo: "Aunque reportas cansancio, hay margen: prioriza movilidad suave.",
      neutral: "El cuerpo pide descanso activo: movimientos lentos y controlados.",
      negativo: "Cansancio detectado: recupera con una pausa de baja intensidad.",
    },
  },
  Estresado: {
    clave: "respiracion-consciente",
    nombre: "respiración consciente",
    categoria: "Relajación",
    keywords: ["respir", "relaj", "estres", "calma", "cuello", "mindful"],
    mensajePorSentimiento: {
      positivo: "El estrés baja con respiración guiada: empieza suave.",
      neutral: "Baja la intensidad mental con una pausa de respiración.",
      negativo: "Prioriza calma: respiración profunda antes de volver al trabajo.",
    },
  },
};

/** Fallback local si Gemini no está disponible o falla. */
export function inferirSentimientoLocal(
  emocionValor: number,
  comentario?: string,
): SentimientoEtiqueta {
  const texto = (comentario ?? "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const negativos = ["mal", "estres", "cansad", "agotad", "ansio", "triste", "dolor", "peor", "fatal"];
  const positivos = ["bien", "genial", "excelente", "feliz", "motiv", "energia", "mejor", "tranquilo"];

  const hayNegativo = negativos.some((p) => texto.includes(p));
  const hayPositivo = positivos.some((p) => texto.includes(p));

  if (hayNegativo && !hayPositivo) return "negativo";
  if (hayPositivo && !hayNegativo) return "positivo";
  if (emocionValor >= 4) return "positivo";
  if (emocionValor <= 2) return "negativo";
  return "neutral";
}
