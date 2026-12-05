// Server-side text-to-speech proxy for ElevenLabs.
// The API key stays on the server (set ELEVENLABS_API_KEY in the host's env vars or in .env).
// POST /api/tts  with JSON { "text": "..." }  ->  audio/mpeg bytes

const API = "https://api.elevenlabs.io/v1/text-to-speech";
const MODEL_ID = "eleven_multilingual_v2";
const MAX_CHARS = 1000;

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId = process.env.ELEVENLABS_VOICE_ID;
  if (!apiKey || !voiceId) {
    return res.status(500).json({ error: "ElevenLabs is not configured on the server" });
  }

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const text = String(body.text || "").trim();
  if (!text) return res.status(400).json({ error: "Missing text" });
  if (text.length > MAX_CHARS) return res.status(400).json({ error: "Text too long" });

  try {
    const r = await fetch(`${API}/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: {
        "xi-api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "audio/mpeg"
      },
      body: JSON.stringify({ text, model_id: MODEL_ID })
    });

    if (!r.ok) {
      // Log the upstream status only; never echo keys or upstream bodies to the client.
      console.error("ElevenLabs error", r.status);
      return res.status(502).json({ error: "Speech service failed" });
    }

    const audio = Buffer.from(await r.arrayBuffer());
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(audio);
  } catch (err) {
    console.error("TTS request failed", err && err.name);
    return res.status(502).json({ error: "Speech service unreachable" });
  }
}
