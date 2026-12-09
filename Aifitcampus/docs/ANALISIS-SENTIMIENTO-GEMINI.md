# Análisis de sentimiento con Gemini → Pausa activa

Documentación del flujo que analiza la emoción + comentario del colaborador con la API de **Google AI Studio (Gemini)** y redirige a la pausa activa más adecuada.

---

## Qué hace

1. El usuario elige un estado de ánimo (emoji) y puede escribir un comentario opcional.
2. El frontend llama a `POST /api/sentiment/analyze` (la API key **nunca** viaja al navegador).
3. El backend consulta Gemini; si no hay clave o falla la red, usa un analizador local.
4. Se construye una recomendación (nombre, categoría, mensaje) y se empareja con un ejercicio del catálogo si existe.
5. La UI muestra sentimiento + tarjeta de pausa.
6. **Empezar esta pausa** guarda el contexto y navega a `/user/inicio`.

---

## Flujo (vista)

Pantalla: `/sesion` o `/user/sesion`  
Componente: `frontend/src/app/features/user/pages/session/`

| Paso UI | Acción |
|--------|--------|
| Selector de emojis | Excelente · Bien · Normal · Cansado · Estresado |
| Textarea | Comentario opcional |
| Botón **Analizar y sugerir pausa** | Llama a Gemini vía backend |
| Bloque resultado | `Sentimiento: positivo (asistente)` + resumen |
| Tarjeta rosa | Pausa recomendada (ej. *caminata* / Piernas) |
| **Empezar esta pausa** | Redirección a `/user/inicio` |
| **Volver a analizar** | Limpia el resultado y permite reintentar |

---

## Estructura de carpetas y archivos

### Backend — módulo hexagonal `sentiment`

```
backend/src/modules/sentiment/
├── domain/
│   ├── entities/SentimentAnalysis.ts   # Tipos de dominio (emoción, sentimiento, recomendación)
│   └── ports/SentimentPort.ts          # Contrato: analizar(entrada) → ResultadoGemini
├── application/
│   ├── dto/AnalyzeSentimentDto.ts      # Body del endpoint
│   ├── services/PauseRecommendationCatalog.ts
│   │                                   # Plantillas por emoción + fallback local
│   └── use-cases/AnalyzeSentiment.ts   # Orquesta Gemini + catálogo + ejercicios
└── infrastructure/
    ├── adapters/GeminiSentimentAdapter.ts  # Llamada REST a Gemini AI Studio
    ├── controllers/SentimentController.ts
    ├── routes/SentimentRoutes.ts
    └── validations/sentiment-validation.ts # Joi: emocion, emocionValor, comentario
```

**Archivos de infraestructura tocados**

| Archivo | Cambio |
|---------|--------|
| `backend/src/web/app.ts` | Registra `sentimentRoutes` bajo `/api` |
| `backend/src/shared/config/environment-vars.ts` | `GEMINI_API_KEY`, `GEMINI_MODEL` |
| `backend/.env.example` | Plantilla con variables Gemini |

### Frontend — sesión + servicios

```
frontend/src/app/
├── core/
│   ├── interfaces/
│   │   ├── animo.ts                    # EstadoAnimo + OPCIONES_ANIMO canónico
│   │   └── analisis-sentimiento.ts     # Contratos del API de sentimiento
│   ├── models/
│   │   └── sesion-pausa.ts             # Ánimo + comentario + análisis
│   └── services/
│       ├── sentimiento.service.ts      # POST /sentiment/analyze
│       └── recomendacion-pausa.service.ts
│                                       # Estado en memoria para la redirección
└── features/user/pages/
    ├── session/
    │   ├── session.ts                  # Lógica UI + análisis + redirección
    │   ├── session.html                # Mockup: selector, textarea, resultado
    │   └── session.css                 # Estilos Uniempresarial (rosa / blanco)
    └── inicio/
        ├── inicio.ts                   # Consume contexto Gemini al entrar
        ├── inicio.html                 # Banner de pausa sugerida
        └── inicio.css                  # Estilos del banner
```

---

## Endpoint

```http
POST /api/sentiment/analyze
Authorization: Bearer <jwt>
Content-Type: application/json

{
  "emocion": "Bien",
  "emocionValor": 4,
  "comentario": "bien"
}
```

**Respuesta 200**

```json
{
  "sentimiento": "positivo",
  "fuente": "asistente",
  "resumen": "Reportaste sentirte bien y comentaste: 'bien'.",
  "confianza": 0.91,
  "recomendacion": {
    "nombre": "caminata",
    "categoria": "Piernas",
    "mensaje": "Vas bien: refuerza ese ánimo con una pausa ligera.",
    "clavePausa": "caminata",
    "ruta": "/user/inicio",
    "ejercicioId": 12
  }
}
```

- `fuente`: `"asistente"` si respondió Gemini; `"local"` si se usó el fallback.
- `ejercicioId`: id del ejercicio del catálogo que mejor coincide por keywords, o `null`.

---

## Lógica de recomendación

Definida en `PauseRecommendationCatalog.ts`:

| Emoción | Pausa por defecto | Categoría | Keywords de cruce |
|---------|-------------------|-----------|-------------------|
| Excelente | movilidad energética | Cuerpo completo | caminata, piernas, movilidad… |
| Bien | caminata | Piernas | caminata, piernas, marcha… |
| Normal | estiramiento de cuello | Cuello | cuello, estiramiento… |
| Cansado | movilidad suave | Hombros | hombros, suave, relaj… |
| Estresado | respiración consciente | Relajación | respir, relaj, calma… |

Gemini puede matizar el **sentimiento** (`positivo` \| `neutral` \| `negativo`) y el **mensaje** según el comentario. La clave de pausa se valida contra el catálogo.

El caso de uso `AnalyzeSentiment` busca en ejercicios activos (`ExerciseAdapter.findAll`) y puntúa por coincidencia de keywords en nombre, descripción y categoría.

---

## Cómo se habla con Gemini (código clave)

`GeminiSentimentAdapter` hace:

```text
POST https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent?key={GEMINI_API_KEY}
```

Con:

- Prompt de bienestar laboral (emoción + comentario).
- `responseMimeType: application/json` + schema estructurado.
- Temperature baja (`0.3`) para respuestas estables.
- Fallback a `inferirSentimientoLocal()` si no hay API key o hay error HTTP.

---

## Configuración

1. Crea/edita `backend/.env` a partir de `.env.example`.
2. Añade tu clave de [Google AI Studio](https://aistudio.google.com/apikey):

```env
GEMINI_API_KEY=tu_clave_aqui
GEMINI_MODEL=gemini-3.5-flash-lite
```

3. Reinicia el backend (`npm run dev` en `backend/`).
4. En el frontend, inicia sesión y ve a **Ejercicios → iniciar** o navega a `/user/sesion`.

Sin `GEMINI_API_KEY` la app **sigue funcionando** con el analizador local (fuente `"local"`).

---

## Buenas prácticas aplicadas

- **API key solo en servidor** (no en `environment.ts` del frontend).
- **Arquitectura hexagonal** alineada al resto del backend (domain / application / infrastructure).
- **Validación Joi** en el borde HTTP.
- **Fallback resiliente** para no romper la UX.
- **Signals + componentes standalone** en Angular.
- **Estado de redirección** en un servicio `providedIn: 'root'` (sin acoplar query params frágiles).
- **Tipos compartidos** claros entre frontend y contrato API.

---

## Cómo probar rápido

1. Login como colaborador.
2. Ir a `/user/sesion`.
3. Elegir **Bien**, escribir `bien`, pulsar **Analizar y sugerir pausa**.
4. Verificar sentimiento `positivo` y recomendación tipo *caminata*.
5. Pulsar **Empezar esta pausa** → debe abrir `/user/inicio` con el banner de la sugerencia IA.
