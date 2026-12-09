import "dotenv/config";

const key = process.env.GEMINI_API_KEY;
if (!key) {
  console.error("NO_KEY");
  process.exit(1);
}

const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 15000);

try {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${key}`,
    { signal: controller.signal },
  );
  clearTimeout(timer);
  const data = await res.json();
  console.log("STATUS", res.status);
  const names = (data.models || [])
    .map((m) => m.name)
    .filter((n) => String(n).includes("flash") || String(n).includes("gemini"))
    .slice(0, 30);
  console.log(names.join("\n") || JSON.stringify(data).slice(0, 800));
} catch (error) {
  clearTimeout(timer);
  console.error("ERROR", error?.message || String(error));
  process.exit(1);
}
