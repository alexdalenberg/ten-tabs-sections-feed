#!/usr/bin/env node
/**
 * Ten Tabs — "section title as label" mockup.
 *
 * Takes the REAL production template (ten-tabs-newsletter-loop.html) and swaps
 * the body: instead of 10 stories from the flat scheduled-items feed with manual
 * labels, it renders ONE top story per SECTION, with the section title in the
 * label slot (cycling the existing 5 accent colors). Everything else — head
 * styles, header, dark mode, mobile stacking, Share buttons, footer — is reused
 * verbatim from production, so the mockup is production-shaped.
 *
 * Live data via the public getSections query (same API the proxy uses). Static
 * output (Liquid baked out) so it opens directly in a browser.
 */

import { readFileSync, writeFileSync } from 'node:fs';

const CONFIG = {
  surface: 'NEW_TAB_EN_US',
  // One story from each of these sections, in order. Mix of Custom + ML.
  sections: [
    'Small Wins', 'Long Reads', 'Perspectives', 'By the Numbers',
    'Photojournalism', 'Explained', 'Tech', 'Science', 'Food', 'Health',
  ],
  // The production accent colors (FS_colors), cycled per block.
  colors: ['#4C0883', '#905AFF', '#003C6E', '#00A6F9', '#FFBD4F'],
  endpoint: 'https://client-api.getpocket.com/',
  templateFile:
    '/Users/alexanderdalenberg/Desktop/Ten Tabs Explorations/ten-tabs-newsletter-loop.html',
  outFile:
    '/Users/alexanderdalenberg/Desktop/Ten Tabs Explorations/tentabs-section-labels-mock.html',
};

const GET_SECTIONS = `
query S($g: ID!) {
  getSections(filters: { scheduledSurfaceGuid: $g }) {
    title createSource
    sectionItems { rank corpusItem { title url excerpt imageUrl publisher topic authors { name } } }
  }
}`;

const esc = (s = '') =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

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

// Production per-story block, values baked in. Mirrors ten-tabs-newsletter-loop.html.
function block({ first, label, color, story }) {
  const authors = (story.authors || []).map((a) => a.name).filter(Boolean).join(', ');
  const share =
    `mailto:?subject=Shared Via Firefox: ${esc(story.title)}` +
    `&body=I thought you might be interested in this article I saw in Firefox's Ten Tabs newsletter: ${esc(story.url)}`;
  return `
<!--start: section "${esc(label)}" -->
<tr>
<td width="100%" align="center" align="top" style="padding:${first ? '20px' : '0px'} 0px 0px 0px;">
<table align="center" border="0" cellpadding="0" cellspacing="0" width="100%" >
<tr>
<td width="100%" class="" align="left" valign="middle">
<table align="center" border="0" cellpadding="0" cellspacing="0" width="100%" >
<tr>
<td align="left" width="30%" valign="top" class="stack-col"> <a href="${esc(story.url)}"><img alt="${esc(story.title)}" src="${esc(story.imageUrl)}" border="0" width="100%" style="border:none;display: inline-block; border-top-left-radius: 10px; border-top-right-radius: 10px; border-bottom-left-radius: 10px; border-bottom-right-radius: 10px;"></a>
</td>
<td align="left" class="empty stack-hide" width="7%" valign="middle"> &nbsp;
</td>
<td width="63%" align="left" valign="top" class="stack-col stack-text" style="padding:0px 0% 0px 0%;">
<table align="left" border="0" cellpadding="0" cellspacing="0" width="100%" > <tbody>
<tr>
<td align="left" colspan="2" valign="top" class="dm-light1-text" style="padding:0px 0px 0px 0px; color:${color};font-size: 14px; line-height: 20px; font-weight: 700;text-transform:uppercase;letter-spacing:.03em;"> ${esc(label)}
</td>
</tr>
<tr>
<td align="left" colspan="2" valign="top" class="" style="padding:5px 0px 0px 0px;"> <a href="${esc(story.url)}" class="dm-white-text" style="color:#1a1a1a;font-size: 16px; line-height: 20px; font-weight: 700;text-decoration: none;">${esc(story.title)}</a>
</td>
</tr>
<tr>
<td align="left" colspan="2" valign="top" class="" style="padding:10px 0px 0px 0px;"> <a href="${esc(story.url)}" class="dm-white-text" style="color:#1a1a1a;font-size: 14px; line-height: 20px; font-weight: 300;text-decoration: none;">${esc((story.excerpt || '').slice(0, 200))}${(story.excerpt || '').length > 200 ? '…' : ''}</a>
</td>
</tr>
<tr>
<td width="60%" class="" align="left" valign="middle" style="padding:21px 0px 0px 0px; color:#717680;font-size: 14px; line-height: 18px;font-weight: 400;">
<span style="font-weight: 700;">${esc(story.publisher || '')}
</span>
<br /> ${esc(authors)}
</td>
<td width="40%" class="" align="right" valign="top" style="padding:8px 0px 0px 0px;">
<table border="0" cellspacing="0" cellpadding="0"> <tbody>
<tr>
<td align="center" style="border-radius: 28px;" bgcolor="#FF8A50"> <a href="${share}" target="_blank" style="font-size: 14px; font-weight: 600; font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #000000; text-decoration: none; border-radius: 6px; background-color: #FF8A50; padding: 8px 16px; border: 1px solid #FF8A50; display: block;">Share</a>
</td>
</tr> </tbody>
</table>
</td>
</tr> </tbody>
</table>
</td>
</tr>
</table>
</td>
</tr>
</table>
</td>
</tr>
<!--divider -->
<tr>
<td width="100%" align="center" align="top" style="padding:30px 0px 30px 0px;">
<table align="center" bgcolor="#CDCDCD" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width:640px;">
<tr>
<td width="100%" height="1" align="left" valign="top" class="empty">
&nbsp;
</td>
</tr>
</table>
</td>
</tr>`;
}

(async () => {
  console.log(`Fetching sections for ${CONFIG.surface} …`);
  const all = await fetchSections();
  const byTitle = new Map();
  for (const s of all) {
    const k = s.title.toLowerCase();
    const prev = byTitle.get(k);
    if (!prev || s.sectionItems.length > prev.sectionItems.length) byTitle.set(k, s);
  }

  const seen = new Set();
  const blocks = [];
  let i = 0;
  for (const name of CONFIG.sections) {
    const s = byTitle.get(name.toLowerCase());
    if (!s) { console.warn(`  ! not live, skipping: ${name}`); continue; }
    const top = [...s.sectionItems].sort((a, b) => a.rank - b.rank)
      .map((si) => si.corpusItem).find((c) => c && c.url && !seen.has(c.url));
    if (!top) { console.warn(`  ! no story for: ${name}`); continue; }
    seen.add(top.url);
    blocks.push(block({
      first: i === 0,
      label: s.title,
      color: CONFIG.colors[i % CONFIG.colors.length],
      story: top,
    }));
    console.log(`  • ${s.title} ${s.createSource === 'MANUAL' ? '(Custom)' : '(ML)'} → ${top.title.slice(0, 50)}`);
    i++;
  }

  // Splice generated blocks into the real production template.
  const tpl = readFileSync(CONFIG.templateFile, 'utf8');
  const START = '{% comment %} ============ ARTICLES LOOP';
  const END = 'END ARTICLES LOOP ============ {% endcomment %}';
  const preamble = tpl.slice(tpl.indexOf('<!DOCTYPE html>'), tpl.indexOf(START));
  const tail = tpl.slice(tpl.indexOf(END) + END.length);
  const html = preamble + '\n' + blocks.join('\n') + '\n' + tail;

  writeFileSync(CONFIG.outFile, html);
  console.log(`\nWrote ${blocks.length} section blocks, ${html.length} bytes →\n  ${CONFIG.outFile}`);
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
