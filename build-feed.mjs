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

  // How the lineup is chosen. Override at runtime with FEED_MODE=anchor-rotation.
  //   'fixed'           -> use the `sections` allowlist below, in order (current default)
  //   'anchor-rotation' -> pin `layout.anchor`, then rotate a roughly-even ML/Custom mix
  mode: process.env.FEED_MODE || 'anchor-rotation',

  // Used when mode === 'fixed'
  sections: [
    'Small Wins', 'Long Reads', 'Perspectives', 'By the Numbers',
    'Photojournalism', 'Explained', 'Tech', 'Science', 'Food', 'Health',
  ],

  // Used when mode === 'anchor-rotation'
  layout: {
    anchor: 'Long Reads',   // always slot 1
    customCount: 4,         // rotating Custom sections/day (+ anchor = 5 Custom)
    mlCount: 5,             // rotating ML sections/day
    order: 'interleave',    // 'interleave' (alternate C/M) | 'shuffle' (date-seeded)
  },

  perSection: 1,
  excerptMax: 200,
  reverse: 'custom',        // 'custom' | 'all' | 'none' (Custom rank = chronological → newest; ML rank 1 = top pick)
  // Sections to NEVER include, even if listed in `sections` or picked by rotation. Case-insensitive.
  exclude: ['The Latest', 'Professional Soccer', 'NHL', 'NFL', 'NBA', 'MLB'],

  img: { host: 'pocket-image-cache.com', w: 400, h: 300, filters: 'format(jpeg):quality(90):no_upscale():strip_exif()' },
  endpoint: 'https://client-api.getpocket.com/',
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

function isReversed(section) {
  if (CONFIG.reverse === 'all') return true;
  if (CONFIG.reverse === 'custom') return section.createSource === 'MANUAL';
  return false;
}

// ── rotation helpers ────────────────────────────────────────────────────────
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function shuffleSeeded(arr, rand) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// Whole days since a fixed epoch (UTC) → stable per calendar day, reproducible.
function dayIndex() {
  const t = new Date();
  return Math.floor((Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()) - Date.UTC(2026, 0, 1)) / 86400000);
}

// Build the section lineup (array of section-title strings) for anchor-rotation mode.
function buildRotationOrder(byTitle, excludeSet) {
  const { anchor, customCount, mlCount, order } = CONFIG.layout;
  const all = [...byTitle.values()];
  const eligible = (src) => all
    .filter((s) => s.createSource === src)
    .filter((s) => !excludeSet.has(s.title.toLowerCase()))
    .filter((s) => s.title.toLowerCase() !== anchor.toLowerCase())
    .filter((s) => (s.sectionItems || []).length >= 1)
    .map((s) => s.title)
    .sort((a, b) => a.localeCompare(b)); // stable base order so rotation cycles evenly

  const customPool = eligible('MANUAL');
  const mlPool = eligible('ML');
  const d = dayIndex();

  const rotate = (pool, take, offset) => {
    const out = [];
    if (!pool.length) return out;
    for (let i = 0; i < take; i++) out.push(pool[(((offset + i) % pool.length) + pool.length) % pool.length]);
    return out;
  };
  const customPicks = rotate(customPool, customCount, d * customCount);
  const mlPicks = rotate(mlPool, mlCount, d * mlCount);

  let mixed;
  if (order === 'shuffle') {
    mixed = shuffleSeeded([...customPicks, ...mlPicks], mulberry32(d + 1));
  } else { // interleave
    mixed = [];
    const n = Math.max(customPicks.length, mlPicks.length);
    for (let i = 0; i < n; i++) { if (customPicks[i]) mixed.push(customPicks[i]); if (mlPicks[i]) mixed.push(mlPicks[i]); }
  }

  const seen = new Set();
  return [anchor, ...mixed].filter((t) => { const k = t.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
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

  const excludeSet = new Set((CONFIG.exclude || []).map((x) => x.toLowerCase()));
  const lineup = CONFIG.mode === 'anchor-rotation'
    ? buildRotationOrder(byTitle, excludeSet)
    : CONFIG.sections;

  const seen = new Set();
  const sections = [];
  for (const name of lineup) {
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
          authors: (c.authors || []).map((a) => a.name).filter(Boolean).join(', '),
          topic: c.topic || '',
        };
      });
    if (!stories.length) continue;
    sections.push({ title: s.title, createSource: s.createSource, heroTitle: s.heroTitle, stories });
  }

  const feed = {
    generatedAt: new Date().toISOString(),
    surface: CONFIG.surface,
    mode: CONFIG.mode,
    perSection: CONFIG.perSection,
    reverse: CONFIG.reverse,
    sections,
  };
  const out = JSON.stringify(feed, null, 2);
  writeFileSync(CONFIG.outFile, out);

  const nCustom = sections.filter((s) => s.createSource === 'MANUAL').length;
  const nMl = sections.length - nCustom;
  console.log(`Built feed: mode=${CONFIG.mode}, ${sections.length} sections (${nCustom} Custom / ${nMl} ML), reverse=${CONFIG.reverse}`);
  sections.forEach((s, i) => console.log(`  ${i + 1}. ${s.title} ${s.createSource === 'MANUAL' ? '(Custom)' : '(ML)'} → ${s.stories[0].title.slice(0, 42)}`));
  console.log(`\nPayload:  raw ${(rawBytes / 1024).toFixed(0)} KB → feed ${(out.length / 1024).toFixed(1)} KB`);
  console.log(`Wrote ${CONFIG.outFile}`);
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
