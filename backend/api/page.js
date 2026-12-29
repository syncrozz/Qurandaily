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

    if (req.query.summary !== "0" && process.env.OPENAI_API_KEY) {
      try {
        const tafsirText = verses.flatMap(v => (v.tafsirs || [])
          .filter(t => Number(t.resource_id) === tafsirId && t.text)
          .map(t => String(t.text).replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ")))
          .join("\\n\\n")
          .replace(/\\s+/g, " ")
          .trim();

        if (tafsirText.length < 100) {
          summary_status = "source_unavailable";
        } else {
          const schema = {
            type: "object",
            additionalProperties: false,
            properties: {
              summary: { type: "string" },
              lessons: { type: "array", items: { type: "string" } }
            },
            required: ["summary", "lessons"]
          };
          const aiResponse = await fetch("https://api.openai.com/v1/responses", {
            method: "POST",
            headers: {
              Authorization: "Bearer " + String(process.env.OPENAI_API_KEY || "").trim(),
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              model: process.env.OPENAI_MODEL || "gpt-4o-mini",
              input: [
                {
                  role: "system",
                  content: [{
                    type: "input_text",
                    text: "Anda ialah pembantu penyelidikan al-Quran. Hasilkan rumusan pendidikan dalam Bahasa Melayu berdasarkan teks Tafsir Ibn Kathir yang diberikan sahaja. Jangan tambah fakta, hukum, sebab turun ayat, konteks sejarah atau aplikasi moden yang tidak dinyatakan atau jelas disokong oleh teks. Bezakan isi tafsir daripada pengajaran yang dirumuskan. Jika teks tidak mencukupi atau bercanggah, nyatakan secara berhati-hati dalam rumusan dan jangan mereka-reka."
                  }]
                },
                {
                  role: "user",
                  content: [{
                    type: "input_text",
                    text: "Sediakan JSON dengan rumusan 2 hingga 3 ayat dan tepat 3 pengajaran utama. Ayat ringkas, jelas dan sesuai untuk pembaca umum. Jangan dakwa ia petikan rasmi.\\n\\nHalaman al-Quran: " + page + "\\nTeks Tafsir Ibn Kathir (resource " + tafsirId + "):\\n" + tafsirText.slice(0, 30000)
                  }]
                }
              ],
              text: {
                format: {
                  type: "json_schema",
                  name: "quran_page_summary",
                  strict: true,
                  schema: {
                    ...schema,
                    properties: {
                      summary: { type: "string" },
                      lessons: {
                        type: "array",
                        items: { type: "string" },
                        minItems: 3,
                        maxItems: 3
                      }
                    }
                  }
                }
              },
              max_output_tokens: 500
            })
          });
          const aiData = await aiResponse.json().catch(() => ({}));
          if (!aiResponse.ok) throw new Error(aiData.error?.message || "OpenAI API returned " + aiResponse.status);
          const outputText = (aiData.output || [])
            .filter(item => item.type === "message")
            .flatMap(item => item.content || [])
            .find(item => item.type === "output_text")?.text;
          if (!outputText) throw new Error("AI response did not contain structured text");
          const parsed = JSON.parse(outputText);
          if (typeof parsed.summary !== "string" || !Array.isArray(parsed.lessons) || parsed.lessons.length !== 3) {
            throw new Error("AI response failed summary validation");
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
