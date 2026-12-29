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
    return json(res, 200, {
      page,
      tafsir_id: tafsirId,
      verses: data.verses || [],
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
