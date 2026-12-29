# Quran Daily API

Vercel serverless API for Quran Foundation Content APIs. The static PWA remains hosted on GitHub Pages.

## Environment variables

Set these in Vercel Project Settings → Environment Variables:

- `QF_CLIENT_ID`: Quran Foundation **production** Client ID.
- `QF_CLIENT_SECRET`: matching production Client Secret (Sensitive/Encrypted).
- `QF_ENV`: `production` for production credentials, or `prelive` for pre-live credentials.
- `QF_SCOPES`: optional; defaults to `content.quran.read content.translations.read content.tafsirs.read`.

Never expose the Client Secret in browser code or commit it to Git.

## Routes

- `GET /api/tafsirs?language=ms`: list available tafsir resources.
- `GET /api/page?page=1`: Quran verses for a page.
- `GET /api/page?page=1&tafsir_id=123`: verses and tafsir records for a page.

The available Malay tafsir resources must be checked from the live catalogue before selecting a source for summaries. This API does not generate or invent tafsir summaries.
