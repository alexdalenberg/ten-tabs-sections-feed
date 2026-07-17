# Ten Tabs "By Section" — Option 2 (pre-built static feed)

**Idea:** no always-on service. A scheduled job builds a tiny JSON before each send;
Braze `connected_content` reads that file. Public API, no auth, no size problem.

```
  [cron/GitHub Action]                 [bucket]              [Braze]
  build-feed.mjs  ──writes──▶  feed.json (~9 KB)  ──read──▶  connected_content
   (getSections → trim →                                      → section loop → email
    flatten → resize JPEG)
```

## The pieces (all in this folder)

| File | Role |
|---|---|
| `build-feed.mjs` | **The job.** Fetches `getSections`, selects/trims/de-dupes/flattens/resizes → `dist/feed.json`. Edit `CONFIG.sections` / `perSection` to change the lineup. |
| `dist/feed.json` | The artifact the job produces. Upload this to a public bucket each run. |
| `generate-braze-option2.mjs` | Emits the Braze template (`tentabs-option2.braze.html`). Set `FEED_URL` to the bucket URL. |
| `render-from-json.mjs` | Local proof: renders the email from `feed.json` only (what Braze does at send). |

## Proven numbers

- Raw `getSections` = **227 KB** (over Braze's connected_content cap).
- Trimmed `feed.json` = **8.6 KB** (10 sections × 1 story). Comfortably fine.

## To productionize

1. **Host:** create a public bucket path, e.g. `s3://<bucket>/ten-tabs/feed.json` (or GitHub Pages / any CDN).
2. **Schedule:** run `node build-feed.mjs` daily (a GitHub Action is enough — no server) and `aws s3 cp dist/feed.json s3://<bucket>/ten-tabs/feed.json --acl public-read`.
3. **Braze:** run `generate-braze-option2.mjs` with `FEED_URL` set, paste `tentabs-option2.braze.html` into Braze, Preview & Test.
4. **Change the lineup** anytime by editing `CONFIG.sections` in the job — the Braze HTML never changes.

## Notes / open items

- `feed.json` reflects whatever sections are **live at job runtime** (no date param on the public API). Run the job close to send.
- If a section is thin (e.g. Food → one-line excerpt), add a min-excerpt/fallback rule in the job.
- Ownership is light: the job + bucket can live in growth/editorial-owned infra — no dependency on the content platform team and no reviving the archived proxy.
