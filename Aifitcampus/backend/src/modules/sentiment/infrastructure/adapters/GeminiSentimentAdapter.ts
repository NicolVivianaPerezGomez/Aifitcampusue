import envs from "../../../../shared/config/environment-vars";
import { AppError } from "../../../../shared/utils/AppError";
import {
  EntradaSentimiento,
  ResultadoGemini,
  SentimientoEtiqueta,
} from "../../domain/entities/SentimentAnalysis";
import { SentimentPort } from "../../domain/ports/SentimentPort";
import {
  CATALOGO_PAUSAS,
  inferirSentimientoLocal,
} from "../../application/services/PauseRecommendationCatalog";

interface GeminiGenerateResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
  }>;
  error?: { message?: string };
}

interface GeminiJsonPayload {
  sentimiento?: string;
  confianza?: number;
  mensajeMotivacional?: string;
  clavePausa?: string;
}

/**
 * Adaptador Gemini (Google AI Studio).
 * La API key nunca sale del backend. Si no hay clave o falla la red,
 * se usa un analizador local determinista para no romper la UX.
 */
export class GeminiSentimentAdapter implements SentimentPort {
  async analizar(entrada: EntradaSentimiento): Promise<ResultadoGemini> {
    if (!envs.GEMINI_API_KEY) {
      return this.analizarLocal(entrada);
    }

    try {
      return await this.analizarConGemini(entrada);
    } catch (error) {
      console.error("[GeminiSentimentAdapter] Fallback local:", error);
      return this.analizarLocal(entrada);
    }
  }

  private async analizarConGemini(entrada: EntradaSentimiento): Promise<ResultadoGemini> {
    const model = envs.GEMINI_MODEL;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${envs.GEMINI_API_KEY}`;

    const clavesValidas = Object.values(CATALOGO_PAUSAS)
      .map((p) => p.clave)
      .join(", ");

    const prompt = [
      "Eres un asistente de bienestar laboral en Uniempresarial.",
      "Analiza el estado de ánimo del colaborador (emoji/etiqueta + comentario opcional)",
      "y recomienda una pausa activa breve.",
      "",
      `Emoción seleccionada: ${entrada.emocion} (valor ${entrada.emocionValor}/5).`,
      `Comentario: ${entrada.comentario?.trim() ? entrada.comentario.trim() : "(sin comentario)"}.`,
      "",
      "Responde SOLO JSON con este esquema:",
      '{ "sentimiento": "positivo|neutral|negativo", "confianza": 0.0-1.0,',
      '  "mensajeMotivacional": "frase corta en español",',
      `  "clavePausa": "una de: ${clavesValidas}" }`,
      "",
      "Reglas:",
      "- Combina emoción y comentario; el comentario puede matizar la emoción.",
      "- Prefiere la clave alineada a la emoción base, salvo que el comentario indique lo contrario.",
      "- mensajeMotivacional: máximo 120 caracteres, tono cercano y profesional.",
    ].join("\n");

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.3,
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              sentimiento: {
                type: "STRING",
                enum: ["positivo", "neutral", "negativo"],
              },
              confianza: { type: "NUMBER" },
              mensajeMotivacional: { type: "STRING" },
              clavePausa: { type: "STRING" },
            },
            required: ["sentimiento", "confianza", "mensajeMotivacional", "clavePausa"],
          },
        },
      }),
    });

    if (!response.ok) {
      const detail = await response.text();
      throw new AppError(`Gemini HTTP ${response.status}: ${detail}`, 502);
    }

    const data = (await response.json()) as GeminiGenerateResponse;
    if (data.error?.message) {
      throw new AppError(data.error.message, 502);
    }

    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!raw) {
      throw new AppError("Gemini no devolvió contenido", 502);
    }

    const parsed = JSON.parse(raw) as GeminiJsonPayload;
    return this.normalizar(parsed, entrada);
  }

  private analizarLocal(entrada: EntradaSentimiento): ResultadoGemini {
    const sentimiento = inferirSentimientoLocal(entrada.emocionValor, entrada.comentario);
    const plantilla = CATALOGO_PAUSAS[entrada.emocion];
    return {
      sentimiento,
      confianza: entrada.comentario?.trim() ? 0.72 : 0.6,
      mensajeMotivacional: plantilla.mensajePorSentimiento[sentimiento],
      clavePausa: plantilla.clave,
      fuente: "local",
    };
  }

  private normalizar(payload: GeminiJsonPayload, entrada: EntradaSentimiento): ResultadoGemini {
    const sentimiento = this.comoSentimiento(payload.sentimiento)
      ?? inferirSentimientoLocal(entrada.emocionValor, entrada.comentario);

    const plantilla =
      Object.values(CATALOGO_PAUSAS).find((p) => p.clave === payload.clavePausa)
      ?? CATALOGO_PAUSAS[entrada.emocion];

    const confianza = typeof payload.confianza === "number"
      ? Math.min(1, Math.max(0, payload.confianza))
      : 0.8;

    const mensaje = payload.mensajeMotivacional?.trim()
      || plantilla.mensajePorSentimiento[sentimiento];

    return {
      sentimiento,
      confianza,
      mensajeMotivacional: mensaje.slice(0, 160),
      clavePausa: plantilla.clave,
      fuente: "asistente",
    };
  }

  private comoSentimiento(valor?: string): SentimientoEtiqueta | null {
    if (valor === "positivo" || valor === "neutral" || valor === "negativo") {
      return valor;
    }
    return null;
  }
}
