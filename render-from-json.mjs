#!/usr/bin/env node
/**
 * OPTION 2 — end-to-end proof.
 *
 * Reads ONLY the small dist/feed.json (what the job produced / what would sit in
 * S3) and renders the email — proving the pipeline job -> JSON -> email works and
 * looks identical. Uses the real production template head/header/footer.
 *
 * This mirrors what the Braze Liquid loop does at send time, but in Node so we
 * can screenshot it.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const FEED = '/Users/alexanderdalenberg/dev/tentabs-sections-demo/dist/feed.json';
const TEMPLATE = '/Users/alexanderdalenberg/Desktop/Ten Tabs Explorations/ten-tabs-newsletter-loop.html';
const OUT = '/Users/alexanderdalenberg/Desktop/Ten Tabs Explorations/tentabs-option2-from-json.html';
const COLORS = ['#4C0883', '#905AFF', '#003C6E', '#00A6F9', '#FFBD4F'];

const esc = (s = '') =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function block({ first, label, color, story }) {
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
<td align="left" colspan="2" valign="top" class="" style="padding:10px 0px 0px 0px;"> <a href="${esc(story.url)}" class="dm-white-text" style="color:#1a1a1a;font-size: 14px; line-height: 20px; font-weight: 300;text-decoration: none;">${esc(story.excerpt)}</a>
</td>
</tr>
<tr>
<td width="60%" class="" align="left" valign="middle" style="padding:21px 0px 0px 0px; color:#717680;font-size: 14px; line-height: 18px;font-weight: 400;">
<span style="font-weight: 700;">${esc(story.publisher)}
</span>
<br /> ${esc(story.authors)}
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

const feed = JSON.parse(readFileSync(FEED, 'utf8'));
const blocks = feed.sections.map((s, i) =>
  block({ first: i === 0, label: s.title, color: COLORS[i % COLORS.length], story: s.stories[0] }),
);

const tpl = readFileSync(TEMPLATE, 'utf8');
const START = '{% comment %} ============ ARTICLES LOOP';
const END = 'END ARTICLES LOOP ============ {% endcomment %}';
const preamble = tpl.slice(tpl.indexOf('<!DOCTYPE html>'), tpl.indexOf(START));
const tail = tpl.slice(tpl.indexOf(END) + END.length);
writeFileSync(OUT, preamble + '\n' + blocks.join('\n') + '\n' + tail);
console.log(`Rendered ${blocks.length} sections from feed.json (generated ${feed.generatedAt}) -> ${OUT}`);
