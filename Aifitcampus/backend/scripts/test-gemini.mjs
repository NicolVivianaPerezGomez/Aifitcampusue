import "dotenv/config";

const key = process.env.GEMINI_API_KEY;
if (!key) {
  console.error("NO_KEY");
  process.exit(1);
}

const preferred = process.env.GEMINI_MODEL;
const candidates = [
  preferred,
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-flash-lite-latest",
  "gemini-flash-latest",
  "gemini-3.6-flash",
  "gemini-3.7-flash",
  "gemini-3.8-flash",
].filter(Boolean);

async function tryModel(model) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: 'Analiza: emocion Bien, comentario "bien". Responde JSON {"sentimiento":"positivo"|"neutral"|"negativo","mensaje":"frase corta"}',
              },
            ],
          },
        ],
        generationConfig: { responseMimeType: "application/json" },
      }),
    });
    clearTimeout(timer);
    const txt = await res.text();
    return { model, status: res.status, ok: res.ok, body: txt.slice(0, 500) };
  } catch (error) {
    clearTimeout(timer);
    return { model, status: 0, ok: false, body: error?.message || String(error) };
  }
}

for (const model of [...new Set(candidates)]) {
  const result = await tryModel(model);
  console.log(`MODEL ${result.model} => STATUS ${result.status}`);
  console.log(result.body);
  console.log("---");
  if (result.ok) {
    console.log("WORKING_MODEL", result.model);
    process.exit(0);
  }
}

process.exit(1);
