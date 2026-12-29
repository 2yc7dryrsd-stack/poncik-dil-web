// Atlas dinamik TTS proxy planı (Cloudflare Worker)
// Amaç: anahtarı telefona/koda gömmeden dinamik cevapları seslendirmek.
// Kurulum: Worker'a AI binding (env.AI) + ATLAS_TOKEN secret eklenir,
// Atlas sayfası POST /tts {text} gönderir, Worker ses döndürür.
// Not: Workers AI TTS modelleri (Aura) şu an Türkçe desteklemiyor;
// Türkçe dinamik ses için Gemini TTS anahtarı Worker secret'ında tutulur
// ve istek buradan proxy'lenir. Sabit cümleler repo'daki mp3'lerden çalınır.
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname !== '/tts' || req.method !== 'POST')
      return new Response('not found', { status: 404 });
    if (req.headers.get('x-atlas-token') !== env.ATLAS_TOKEN)
      return new Response('unauthorized', { status: 401 });
    const { text } = await req.json();
    if (!text || text.length > 500)
      return new Response('bad text', { status: 400 });
    // Gemini TTS proxy (anahtar sadece Worker secret'ında)
    const r = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_KEY },
        body: JSON.stringify({
          contents: [{ parts: [{ text: 'Şunu Türkçe, sıcak ve net oku: ' + text }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Charon' } } },
          },
        }),
      }
    );
    return new Response(r.body, { status: r.status, headers: { 'Content-Type': 'application/json' } });
  },
};
