#!/usr/bin/env node
/**
 * OPTION 2 — the scheduled JOB.
 *
 * Runs on a schedule (GitHub Action / cron / Airflow) BEFORE each send.
 * Fetches the public getSections feed, selects + trims + flattens + resizes
 * into a SMALL JSON, and writes it out. In production this JSON would be
 * uploaded to a public bucket (e.g. S3), and Braze connected_content reads it.
 *
 * No always-on service. No auth needed (public API). Reuses nothing in prod.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dir = dirname(fileURLToPath(import.meta.url));

const CONFIG = {
  surface: 'NEW_TAB_EN_US',
  sections: [
    'Small Wins', 'Long Reads', 'Perspectives', 'By the Numbers',
    'Photojournalism', 'Explained', 'Tech', 'Science', 'Food', 'Health',
  ],
  perSection: 1,
  excerptMax: 200,
  // Which sections to take stories from NEWEST-first instead of rank-1-first.
  //   'custom' -> only Custom (MANUAL) sections reversed; ML stays on rank 1 (top pick)  [recommended]
  //   'all'    -> every section reversed
  //   'none'   -> every section on rank 1 (original behavior)
  // Why: in Custom sections rank is chronological (rank 1 = oldest), so we reverse to
  // surface the newest editorial pick. In ML sections rank 1 is the model's TOP pick,
  // so reversing would surface the worst story — leave those alone.
  reverse: 'custom',
  // Sections to NEVER include, even if listed in `sections` above or picked by a
  // future rotation/pool/all-sections mode. Case-insensitive.
  exclude: ['The Latest', 'Professional Soccer', 'NHL', 'NFL', 'NBA', 'MLB'],
  // Image resize — mirrors braze-content-proxy getResizedImageUrl, but outputs
  // JPEG at a size that also looks good stacked on mobile.
  img: { host: 'pocket-image-cache.com', w: 400, h: 300, filters: 'format(jpeg):quality(90):no_upscale():strip_exif()' },
  endpoint: 'https://client-api.getpocket.com/',
  // Local default writes to ./dist/feed.json; CI overrides with FEED_OUT.
  outFile: process.env.FEED_OUT || join(__dir, 'dist', 'feed.json'),
};

const GET_SECTIONS = `
query S($g: ID!) {
  getSections(filters: { scheduledSurfaceGuid: $g }) {
    title createSource heroTitle
    sectionItems { rank corpusItem { title url excerpt imageUrl publisher topic authors { name } } }
  }
}`;

const resize = (url) =>
  url ? `https://${CONFIG.img.host}/${CONFIG.img.w}x${CONFIG.img.h}/filters:${CONFIG.img.filters}/${encodeURIComponent(url)}` : '';

// Should this section be read newest-first (highest rank first)?
function isReversed(section) {
  if (CONFIG.reverse === 'all') return true;
  if (CONFIG.reverse === 'custom') return section.createSource === 'MANUAL';
  return false; // 'none'
}

async function fetchSections() {
  const res = await fetch(CONFIG.endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'apollographql-client-name': 'BrazeContentProxy' },
    body: JSON.stringify({ query: GET_SECTIONS, variables: { g: CONFIG.surface } }),
  });
  if (!res.ok) throw new Error(`Client API ${res.status}`);
  const json = await res.json();
  if (json.errors) throw new Error('GraphQL: ' + JSON.stringify(json.errors));
  return json.data.getSections;
}

(async () => {
  const raw = await fetchSections();
  const rawBytes = JSON.stringify(raw).length;

  const byTitle = new Map();
  for (const s of raw) {
    const k = s.title.toLowerCase();
    const prev = byTitle.get(k);
    if (!prev || s.sectionItems.length > prev.sectionItems.length) byTitle.set(k, s);
  }

  const seen = new Set();
  const excludeSet = new Set((CONFIG.exclude || []).map((x) => x.toLowerCase()));
  const sections = [];
  for (const name of CONFIG.sections) {
    if (excludeSet.has(name.toLowerCase())) { console.warn(`  ! excluded, skipping: ${name}`); continue; }
    const s = byTitle.get(name.toLowerCase());
    if (!s) { console.warn(`  ! not live, skipping: ${name}`); continue; }
    const reversed = isReversed(s);
    const stories = [...s.sectionItems]
      .sort((a, b) => (reversed ? b.rank - a.rank : a.rank - b.rank))
      .map((si) => si.corpusItem)
      .filter((c) => c && c.url && !seen.has(c.url))
      .slice(0, CONFIG.perSection)
      .map((c) => {
        seen.add(c.url);
        const ex = c.excerpt || '';
        return {
          title: c.title,
          url: c.url,
          excerpt: ex.length > CONFIG.excerptMax ? ex.slice(0, CONFIG.excerptMax) + '…' : ex,
          imageUrl: resize(c.imageUrl),
          publisher: c.publisher || '',
          authors: (c.authors || []).map((a) => a.name).filter(Boolean).join(', '), // flat string
          topic: c.topic || '',
        };
      });
    if (!stories.length) continue;
    sections.push({ title: s.title, createSource: s.createSource, heroTitle: s.heroTitle, stories });
  }

  const feed = {
    generatedAt: new Date().toISOString(),
    surface: CONFIG.surface,
    perSection: CONFIG.perSection,
    reverse: CONFIG.reverse,
    sections,
  };
  const out = JSON.stringify(feed, null, 2);
  writeFileSync(CONFIG.outFile, out);

  console.log(`Built feed: ${sections.length} sections, ${sections.reduce((n, s) => n + s.stories.length, 0)} stories (reverse=${CONFIG.reverse})`);
  sections.forEach((s) => console.log(`  • ${s.title} ${s.createSource === 'MANUAL' ? '(Custom, newest)' : '(ML, rank 1)'} → ${s.stories[0].title.slice(0, 45)}`));
  console.log(`\nPayload size:  raw getSections = ${(rawBytes / 1024).toFixed(0)} KB  ->  trimmed feed = ${(out.length / 1024).toFixed(1)} KB`);
  console.log(`Wrote ${CONFIG.outFile}`);
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
