// api/image.js — يعمل على سيرفر Vercel كوسيط بين التطبيق و Gemini
// هذا الملف يحل مشكلة CORS نهائياً

const IMAGE_MODELS = [
  "gemini-3.1-flash-image-preview",
  "gemini-2.5-flash-image",
  "gemini-2.0-flash-exp-image-generation",
];

export default async function handler(req, res) {
  // السماح بالطلبات من أي مصدر
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const API_KEY = process.env.GEMINI_API_KEY;
  if (!API_KEY) return res.status(500).json({ error: "GEMINI_API_KEY not set" });

  try {
    const { parts } = req.body;
    if (!parts) return res.status(400).json({ error: "Missing parts" });

    let lastError;

    for (const model of IMAGE_MODELS) {
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${API_KEY}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts }],
              generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
            }),
          }
        );

        const data = await response.json();

        if (!response.ok) {
          lastError = data.error?.message || "Gemini error";
          // إذا كانت مشكلة quota أو model، جرب الموديل التالي
          if (lastError.includes("quota") || lastError.includes("not found") || lastError.includes("not supported")) {
            continue;
          }
          return res.status(500).json({ error: lastError });
        }

        // استخراج الصورة من الرد
        const imagePart = data.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
        if (!imagePart) {
          lastError = "لم يتم إنشاء أي صورة";
          continue;
        }

        return res.status(200).json({
          image: imagePart.inlineData.data,
          mimeType: imagePart.inlineData.mimeType,
          model: model,
        });

      } catch (e) {
        lastError = e.message;
        continue;
      }
    }

    return res.status(500).json({ error: lastError || "فشلت كل الموديلات" });

  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
