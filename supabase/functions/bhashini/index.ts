// TEMPLATE, NOT TESTED. Server-side proxy for Bhashini speech (ASR = speech to text, TTS = text to speech).
// The request shapes below follow community examples of Bhashini's pipeline API. CHECK THEM against the current official Bhashini docs before relying on them.
// Secrets: BHASHINI_USER_ID, BHASHINI_ULCA_API_KEY (from your Bhashini account). Deploy with JWT verification ON. Keys never go in frontend code.
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const CONFIG_URL = "https://meity-auth.ulcacontrib.org/ulca/apis/v0/model/getModelsPipeline";
const PIPELINE_ID = Deno.env.get("BHASHINI_PIPELINE_ID") ?? "64392f96daac500b55c543cd"; // default public pipeline used in Bhashini examples
const LANGS = ["en", "hi", "mr"];
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, "content-type": "application/json" } });

async function pipeline(task: "asr" | "tts", lang: string) {
  const r = await fetch(CONFIG_URL, { method: "POST", headers: { "content-type": "application/json", userID: Deno.env.get("BHASHINI_USER_ID")!, ulcaApiKey: Deno.env.get("BHASHINI_ULCA_API_KEY")! },
    body: JSON.stringify({ pipelineTasks: [{ taskType: task, config: { language: { sourceLanguage: lang } } }], pipelineRequestConfig: { pipelineId: PIPELINE_ID } }) });
  if (!r.ok) throw new Error("config " + r.status);
  const c = await r.json();
  return { url: c.pipelineInferenceAPIEndPoint.callbackUrl as string, keyName: c.pipelineInferenceAPIEndPoint.inferenceApiKey.name as string, keyValue: c.pipelineInferenceAPIEndPoint.inferenceApiKey.value as string, serviceId: c.pipelineResponseConfig[0].config[0].serviceId as string };
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const b = await req.json().catch(() => ({}));
  if (!LANGS.includes(b.lang)) return json({ error: "bad language" }, 400);
  try {
    if (b.action === "asr" && typeof b.audio === "string" && b.audio.length < 8_000_000) {
      const p = await pipeline("asr", b.lang);
      const r = await fetch(p.url, { method: "POST", headers: { "content-type": "application/json", [p.keyName]: p.keyValue },
        body: JSON.stringify({ pipelineTasks: [{ taskType: "asr", config: { language: { sourceLanguage: b.lang }, serviceId: p.serviceId, audioFormat: "wav", samplingRate: 16000 } }], inputData: { audio: [{ audioContent: b.audio }] } }) });
      const o = await r.json(); return json({ text: o.pipelineResponse?.[0]?.output?.[0]?.source ?? "" });
    }
    if (b.action === "tts" && typeof b.text === "string" && b.text.length < 600) {
      const p = await pipeline("tts", b.lang);
      const r = await fetch(p.url, { method: "POST", headers: { "content-type": "application/json", [p.keyName]: p.keyValue },
        body: JSON.stringify({ pipelineTasks: [{ taskType: "tts", config: { language: { sourceLanguage: b.lang }, serviceId: p.serviceId, gender: "female" } }], inputData: { input: [{ source: b.text }] } }) });
      const o = await r.json(); return json({ audio: o.pipelineResponse?.[0]?.audio?.[0]?.audioContent ?? "" });
    }
    return json({ error: "bad request" }, 400);
  } catch (e) { console.error(String(e)); return json({ error: "upstream" }, 502); }
});
