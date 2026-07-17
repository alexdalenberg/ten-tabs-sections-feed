#!/usr/bin/env node
/**
 * Ten Tabs — "By Section" newsletter demo generator.
 *
 * Proves the concept from the exploration: pull a limited number of stories from
 * each New Tab SECTION (Custom/editorial + ML) into one digest email, using the
 * SAME public API the Braze content proxy already uses.
 *
 * It calls the public Pocket Client API query `getSections(scheduledSurfaceGuid)`
 * — no auth required — then trims to N stories per section, de-dupes across
 * sections, and renders an email-style HTML digest.
 *
 * This is exactly the logic a new `/sections/:surface` route in
 * braze-content-proxy would run server-side. Standalone here so it touches
 * nothing in production.
 *
 * Usage:  node generate.mjs            (fetches live data, writes HTML)
 *         node generate.mjs --help
 */

import { writeFileSync } from 'node:fs';

// ─── Config (the knobs a proxy route would expose) ──────────────────────────
const CONFIG = {
  surface: 'NEW_TAB_EN_US',
  storiesPerSection: 3,
  // The sections to feature, in order. Mix of Custom (editorial) + ML topic
  // sections to show both paths work. Matched case-insensitively by title.
  sections: [
    { title: 'Small Wins' },     // Custom / editorial
    { title: 'Long Reads' },     // Custom / editorial
    { title: 'Perspectives' },   // Custom / editorial
    { title: 'Tech' },           // ML topic
    { title: 'Science' },        // ML topic
    { title: 'Food' },           // ML topic
  ],
  endpoint: 'https://client-api.getpocket.com/',
  outFile:
    '/Users/alexanderdalenberg/Desktop/Ten Tabs Explorations/tentabs-by-section.html',
};

const GET_SECTIONS = `
query S($g: ID!) {
  getSections(filters: { scheduledSurfaceGuid: $g }) {
    externalId
    title
    description
    heroTitle
    heroDescription
    createSource
    sort
    sectionItems {
      rank
      corpusItem { title url excerpt imageUrl publisher topic authors { name } }
    }
  }
}`;

// ─── Fetch ──────────────────────────────────────────────────────────────────
async function fetchSections() {
  const res = await fetch(CONFIG.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apollographql-client-name': 'BrazeContentProxy',
    },
    body: JSON.stringify({ query: GET_SECTIONS, variables: { g: CONFIG.surface } }),
  });
  if (!res.ok) throw new Error(`Client API ${res.status} ${res.statusText}`);
  const json = await res.json();
  if (json.errors) throw new Error('GraphQL: ' + JSON.stringify(json.errors));
  return json.data.getSections;
}

// ─── Transform: select sections, top-N items, de-dupe across sections ───────
function buildDigest(allSections) {
  const byTitle = new Map();
  for (const s of allSections) {
    // If duplicate titles exist, keep the one with more items.
    const key = s.title.toLowerCase();
    const prev = byTitle.get(key);
    if (!prev || s.sectionItems.length > prev.sectionItems.length) byTitle.set(key, s);
  }

  const seenUrls = new Set();
  const out = [];
  for (const want of CONFIG.sections) {
    const s = byTitle.get(want.title.toLowerCase());
    if (!s) {
      console.warn(`  ! section not live, skipping: ${want.title}`);
      continue;
    }
    const items = [...s.sectionItems]
      .sort((a, b) => a.rank - b.rank)
      .map((si) => si.corpusItem)
      .filter((c) => c && c.url && !seenUrls.has(c.url)) // de-dupe across sections
      .slice(0, CONFIG.storiesPerSection);
    items.forEach((c) => seenUrls.add(c.url));
    if (!items.length) continue;
    out.push({
      title: s.title,
      heroTitle: s.heroTitle,
      description: s.heroDescription || s.description,
      isCustom: s.createSource === 'MANUAL',
      stories: items,
    });
  }
  return out;
}

// ─── Render (email-safe: tables + inline styles) ────────────────────────────
const esc = (s = '') =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const FF = { ink: '#15141a', sub: '#5b5b66', line: '#e0e0e6', accent: '#0060df', bg: '#f2f2f4' };

function authorLine(c) {
  const names = (c.authors || []).map((a) => a.name).filter(Boolean).join(', ');
  return [c.publisher, names].filter(Boolean).join(' · ');
}

function storyBlock(c, lead) {
  const img = c.imageUrl
    ? `<img src="${esc(c.imageUrl)}" width="${lead ? 536 : 96}" alt="" style="display:block;border-radius:8px;object-fit:cover;${lead ? 'width:100%;max-width:536px;height:220px;' : 'width:96px;height:96px;'}">`
    : '';
  if (lead) {
    return `
    <tr><td style="padding:0 0 8px;">${img}</td></tr>
    <tr><td style="padding:2px 0 4px;">
      <a href="${esc(c.url)}" style="color:${FF.ink};text-decoration:none;font-size:20px;line-height:1.25;font-weight:700;">${esc(c.title)}</a>
    </td></tr>
    <tr><td style="padding:0 0 6px;color:${FF.sub};font-size:13px;">${esc(authorLine(c))}</td></tr>
    <tr><td style="padding:0 0 10px;color:${FF.ink};font-size:14px;line-height:1.45;">${esc((c.excerpt || '').slice(0, 180))}${(c.excerpt || '').length > 180 ? '…' : ''}</td></tr>
    <tr><td style="padding:0 0 4px;"><a href="${esc(c.url)}" style="background:${FF.accent};color:#fff;text-decoration:none;font-size:13px;font-weight:600;padding:9px 16px;border-radius:6px;display:inline-block;">Read in Firefox →</a></td></tr>`;
  }
  return `
  <tr>
    <td width="96" valign="top" style="padding:10px 12px 10px 0;">${img}</td>
    <td valign="top" style="padding:10px 0;">
      <a href="${esc(c.url)}" style="color:${FF.ink};text-decoration:none;font-size:15px;line-height:1.3;font-weight:600;">${esc(c.title)}</a>
      <div style="color:${FF.sub};font-size:12px;padding-top:4px;">${esc(authorLine(c))}</div>
    </td>
  </tr>`;
}

function sectionBlock(sec) {
  const tag = sec.isCustom
    ? `<span style="background:#e7f0ff;color:${FF.accent};font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;padding:3px 8px;border-radius:100px;">Editor's pick</span>`
    : `<span style="background:#f0edff;color:#6a4bd6;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;padding:3px 8px;border-radius:100px;">Trending</span>`;
  const [lead, ...rest] = sec.stories;
  return `
  <tr><td style="padding:26px 0 6px;border-top:2px solid ${FF.line};">
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation"><tr>
      <td style="font-size:22px;font-weight:800;color:${FF.ink};">${esc(sec.heroTitle || sec.title)}</td>
      <td align="right">${tag}</td>
    </tr></table>
    ${sec.description ? `<div style="color:${FF.sub};font-size:13px;padding-top:4px;">${esc(sec.description)}</div>` : ''}
  </td></tr>
  <tr><td style="padding:10px 0 0;">
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation">${storyBlock(lead, true)}</table>
    ${rest.length ? `<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="border-top:1px solid ${FF.line};margin-top:12px;">${rest.map((c) => storyBlock(c, false)).join('')}</table>` : ''}
  </td></tr>`;
}

function render(digest) {
  const date = new Date().toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  });
  const total = digest.reduce((n, s) => n + s.stories.length, 0);
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ten Tabs — By Section</title></head>
<body style="margin:0;background:${FF.bg};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <div style="background:#111;color:#bbb;font-size:11px;text-align:center;padding:6px 12px;">
    PROTOTYPE · live New Tab section data via <code>getSections(${CONFIG.surface})</code> · ${total} stories from ${digest.length} sections · generated ${esc(date)}
  </div>
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:${FF.bg};">
    <tr><td align="center" style="padding:24px 12px;">
      <table width="600" cellpadding="0" cellspacing="0" role="presentation" style="background:#fff;border-radius:14px;overflow:hidden;max-width:600px;">
        <tr><td style="padding:28px 32px 8px;">
          <table width="100%" cellpadding="0" cellspacing="0" role="presentation"><tr>
            <td style="font-size:26px;font-weight:800;color:${FF.ink};letter-spacing:-.02em;">Ten Tabs <span style="color:${FF.accent};">🦊</span></td>
            <td align="right" style="color:${FF.sub};font-size:12px;">${esc(date)}</td>
          </tr></table>
          <div style="color:${FF.sub};font-size:14px;padding-top:6px;">Today across your Firefox New Tab — a few from each section.</div>
        </td></tr>
        <tr><td style="padding:4px 32px 8px;">
          <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
            ${digest.map(sectionBlock).join('')}
          </table>
        </td></tr>
        <tr><td style="padding:8px 32px 28px;">
          <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:${FF.bg};border-radius:10px;"><tr>
            <td style="padding:16px 18px;">
              <div style="font-size:15px;font-weight:700;color:${FF.ink};">See more in Firefox</div>
              <div style="color:${FF.sub};font-size:13px;padding:2px 0 10px;">Every one of these sections lives on your New Tab. Make Firefox your default to get them daily.</div>
              <a href="https://www.firefox.com" style="background:${FF.accent};color:#fff;text-decoration:none;font-size:13px;font-weight:600;padding:9px 16px;border-radius:6px;display:inline-block;">Make Firefox your default</a>
            </td>
          </tr></table>
          <div style="color:#9a9aa2;font-size:11px;text-align:center;padding-top:18px;">You're receiving Ten Tabs from Firefox. Unsubscribe · Manage preferences</div>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

// ─── Main ───────────────────────────────────────────────────────────────────
if (process.argv.includes('--help')) {
  console.log('node generate.mjs — fetches live New Tab sections and writes a digest email HTML.');
  process.exit(0);
}
(async () => {
  console.log(`Fetching sections for ${CONFIG.surface} …`);
  const all = await fetchSections();
  console.log(`  got ${all.length} live sections`);
  const digest = buildDigest(all);
  const total = digest.reduce((n, s) => n + s.stories.length, 0);
  console.log(`  built digest: ${digest.length} sections, ${total} stories (top ${CONFIG.storiesPerSection} each, de-duped)`);
  digest.forEach((s) => console.log(`    • ${s.title} ${s.isCustom ? '(Custom)' : '(ML)'} — ${s.stories.length}`));
  const html = render(digest);
  writeFileSync(CONFIG.outFile, html);
  console.log(`\nWrote ${html.length} bytes →\n  ${CONFIG.outFile}`);
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
