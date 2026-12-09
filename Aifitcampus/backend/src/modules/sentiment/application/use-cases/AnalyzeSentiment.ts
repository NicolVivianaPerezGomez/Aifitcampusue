import { ExerciseAdapter } from "../../../exercises/infrastructure/adapters/ExerciseAdapter";
import {
  AnalisisSentimiento,
  EntradaSentimiento,
  RecomendacionPausa,
} from "../../domain/entities/SentimentAnalysis";
import { SentimentPort } from "../../domain/ports/SentimentPort";
import { CATALOGO_PAUSAS } from "../services/PauseRecommendationCatalog";

const RUTA_PAUSA = "/user/inicio";

/**
 * Orquesta: Gemini (o fallback) → plantilla de pausa → cruce con catálogo de ejercicios.
 */
export class AnalyzeSentiment {
  constructor(
    private readonly sentimentPort: SentimentPort,
    private readonly exercises = new ExerciseAdapter(),
  ) {}

  async execute(entrada: EntradaSentimiento): Promise<AnalisisSentimiento> {
    const resultado = await this.sentimentPort.analizar(entrada);
    const plantilla =
      Object.values(CATALOGO_PAUSAS).find((p) => p.clave === resultado.clavePausa)
      ?? CATALOGO_PAUSAS[entrada.emocion];

    const ejercicioId = await this.buscarEjercicio(plantilla.keywords);

    const recomendacion: RecomendacionPausa = {
      nombre: plantilla.nombre,
      categoria: plantilla.categoria,
      mensaje: resultado.mensajeMotivacional || plantilla.mensajePorSentimiento[resultado.sentimiento],
      clavePausa: plantilla.clave,
      ruta: RUTA_PAUSA,
      ejercicioId,
    };

    return {
      sentimiento: resultado.sentimiento,
      fuente: resultado.fuente,
      resumen: this.construirResumen(entrada),
      confianza: resultado.confianza,
      recomendacion,
    };
  }

  private construirResumen(entrada: EntradaSentimiento): string {
    const etiqueta = entrada.emocion.toLowerCase();
    const comentario = entrada.comentario?.trim();
    if (comentario) {
      return `Reportaste sentirte ${etiqueta} y comentaste: '${comentario}'.`;
    }
    return `Reportaste sentirte ${etiqueta}.`;
  }

  /** Empareja keywords de la plantilla con ejercicios activos del administrador. */
  private async buscarEjercicio(keywords: string[]): Promise<number | null> {
    try {
      const ejercicios = await this.exercises.findAll({ onlyActive: true });
      if (!ejercicios.length) return null;

      const scored = ejercicios.map((ej) => {
        const haystack = `${ej.name} ${ej.description ?? ""} ${ej.category?.name ?? ""}`
          .toLowerCase()
          .normalize("NFD")
          .replace(/\p{M}/gu, "");

        const score = keywords.reduce((acc, kw) => {
          const needle = kw.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
          return haystack.includes(needle) ? acc + 1 : acc;
        }, 0);

        return { id: ej.id, score };
      });

      scored.sort((a, b) => b.score - a.score);
      return scored[0]?.score ? scored[0].id : null;
    } catch {
      return null;
    }
  }
}
