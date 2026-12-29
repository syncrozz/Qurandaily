const { json, qf } = require("./_qf");

const DEFAULT_TAFSIR_ID = 169;
const DEFAULT_TRANSLATION_ID = 39;

module.exports = async function handler(req, res) {
  if (req.method === "OPTIONS") return json(res, 204, {});
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed" });

  const page = Number(req.query.page);
  if (!Number.isInteger(page) || page < 1 || page > 604) {
    return json(res, 400, { error: "page must be an integer from 1 to 604" });
  }

  try {
    const tafsirId = Number(req.query.tafsir_id || DEFAULT_TAFSIR_ID);
    if (!Number.isInteger(tafsirId) || tafsirId <= 0) {
      return json(res, 400, { error: "tafsir_id must be a positive integer" });
    }

    const params = new URLSearchParams({
      language: "ms",
      words: "false",
      translations: String(DEFAULT_TRANSLATION_ID),
      translation_fields: "text",
      tafsirs: String(tafsirId),
      tafsir_fields: "resource_id,text",
      fields: "chapter_id,verse_number,verse_key",
      page: "1",
      per_page: "50"
    });

    const data = await qf("/verses/by_page/" + page + "?" + params.toString());
    const verses = data.verses || [];
    let summary = null;
    let summary_status = "not_configured";

    if (req.query.summary !== "0" && process.env.GEMINI_API_KEY) {
      try {
        const tafsirText = verses.flatMap(v => (v.tafsirs || [])
          .filter(t => Number(t.resource_id) === tafsirId && t.text)
          .map(t => String(t.text).replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ")))
          .join("\n\n")
          .replace(/\s+/g, " ")
          .trim();

        if (tafsirText.length < 100) {
          summary_status = "source_unavailable";
        } else {
          const prompt = "Sediakan rumusan 2 hingga 3 ayat dalam Bahasa Melayu dan tepat 3 pengajaran utama. Ayat hendaklah ringkas, jelas dan sesuai untuk pembaca umum. Gunakan teks Tafsir Ibn Kathir yang diberikan sahaja. Jangan tambah fakta, hukum, sebab turun ayat, konteks sejarah atau aplikasi moden yang tidak dinyatakan atau jelas disokong oleh teks. Bezakan rumusan daripada pengajaran. Jangan dakwa hasil ini petikan rasmi tafsir. Jika sumber tidak mencukupi, nyatakan dengan berhati-hati.\n\nHalaman al-Quran: " + page + "\nTeks Tafsir Ibn Kathir (resource " + tafsirId + "):\n" + tafsirText.slice(0, 30000);

          const aiResponse = await fetch(
            "https://generativelanguage.googleapis.com/v1beta/models/" +
              encodeURIComponent(process.env.GEMINI_MODEL || "gemini-3.5-flash-lite") +
              ":generateContent",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": String(process.env.GEMINI_API_KEY || "").trim()
              },
              body: JSON.stringify({
                systemInstruction: {
                  parts: [{
                    text: "Anda ialah pembantu penyelidikan al-Quran. Hasilkan bahan pendidikan yang setia kepada teks sumber dan jangan mereka-reka tafsiran."
                  }]
                },
                contents: [{ role: "user", parts: [{ text: prompt }] }],
                generationConfig: {
                  temperature: 0.2,
                  maxOutputTokens: 700,
                  responseMimeType: "application/json",
                  responseSchema: {
                    type: "OBJECT",
                    properties: {
                      summary: { type: "STRING" },
                      lessons: {
                        type: "ARRAY",
                        items: { type: "STRING" }
                      }
                    },
                    required: ["summary", "lessons"]
                  }
                }
              })
            }
          );

          const aiData = await aiResponse.json().catch(() => ({}));
          if (!aiResponse.ok) {
            const message = aiData.error?.message || "Gemini API returned " + aiResponse.status;
            throw new Error(message);
          }
          const outputText = (aiData.candidates || [])
            .flatMap(candidate => candidate.content?.parts || [])
            .map(part => part.text || "")
            .join("")
            .trim();
          if (!outputText) throw new Error("Gemini response did not contain text");
          const parsed = JSON.parse(outputText);
          if (typeof parsed.summary !== "string" || !Array.isArray(parsed.lessons) || parsed.lessons.length !== 3 ||
              parsed.lessons.some(item => typeof item !== "string" || !item.trim())) {
            throw new Error("Gemini response failed summary validation");
          }
          summary = parsed;
          summary_status = "generated";
        }
      } catch (summaryError) {
        summary_status = "generation_failed";
        console.error("Quran summary generation failed:", summaryError.message);
      }
    }
    return json(res, 200, {
      page,
      tafsir_id: tafsirId,
      verses,
      summary,
      summary_status,
      pagination: data.pagination || null
    });
  } catch (error) {
    return json(res, error.status || 500, {
      error: "Unable to load Quran page and tafsir",
      message: error.message,
      details: error.details || undefined
    });
  }
};
