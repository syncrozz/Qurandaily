const { json, qf } = require("./_qf");

module.exports = async function handler(req, res) {
  if (req.method === "OPTIONS") return json(res, 204, {});
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed" });
  const page = Number(req.query.page);
  if (!Number.isInteger(page) || page < 1 || page > 604) {
    return json(res, 400, { error: "page must be an integer from 1 to 604" });
  }
  try {
    const verses = await qf("/verses/by_page/" + page + "?language=ms&words=false&fields=chapter_id,verse_number,verse_key&page=1&per_page=50");
    let tafsir = null;
    const tafsirId = Number(req.query.tafsir_id);
    if (Number.isInteger(tafsirId) && tafsirId > 0) {
      tafsir = await qf("/quran/tafsirs/" + tafsirId + "?page_number=" + page + "&per_page=50");
    }
    return json(res, 200, { page, verses, tafsir });
  } catch (error) {
    return json(res, error.status || 500, {
      error: "Unable to load Quran page content",
      message: error.message,
      details: error.details || undefined
    });
  }
};