const { json, qf } = require("./_qf");

module.exports = async function handler(req, res) {
  if (req.method === "OPTIONS") return json(res, 204, {});
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed" });
  try {
    const language = typeof req.query.language === "string" ? req.query.language : "ms";
    const data = await qf("/resources/tafsirs?language=" + encodeURIComponent(language));
    return json(res, 200, data);
  } catch (error) {
    return json(res, error.status || 500, {
      error: "Unable to load tafsir catalogue",
      message: error.message,
      details: error.details || undefined
    });
  }
};