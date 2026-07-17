#!/usr/bin/env node
/**
 * Emits the Braze-ready Liquid version of "Ten Tabs by Section"
 * (one story per section, section title in the label slot).
 *
 * Reuses the REAL production template (head styles, header, footer, dark mode,
 * mobile stacking, Share buttons) verbatim and swaps only:
 *   - the connected_content call  -> a NEW proxy route  /sections/:surface
 *   - the flat story loop         -> a loop over sections (one story each)
 *
 * This transforms the template only (no network). Output is a .html file
 * containing Liquid, ready to paste into Braze once the proxy route exists.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const TEMPLATE =
  '/Users/alexanderdalenberg/Desktop/Ten Tabs Explorations/ten-tabs-newsletter-loop.html';
const OUT =
  '/Users/alexanderdalenberg/Desktop/Ten Tabs Explorations/tentabs-by-section.braze.html';

// Liquid config + connected_content to the PROPOSED proxy route.
const HEADER = `{% comment %}
============================================================================
 Ten Tabs — "By Section" (one story per section; section title as the label)
============================================================================
 REQUIRES a new braze-content-proxy route:  GET /sections/:scheduledSurfaceID
 that returns COMPACT, pre-selected JSON (see contract at bottom of this file).
 Params below choose which sections appear and how many stories each.
{% endcomment %}

{% connected_content
     https://braze-content-proxy.getpocket.com/sections/NEW_TAB_EN_US/?apikey=YOUR_API_KEY&sections=Small%20Wins,Long%20Reads,Perspectives,By%20the%20Numbers,Photojournalism,Explained,Tech,Science,Food,Health&perSection=1
     :content_type application/json
     :cache_max_age 300
     :save result %}

{% comment %} Accent colors, cycled per section (same palette as before). {% endcomment %}
{% assign FS_colors = "#4C0883|#905AFF|#003C6E|#00A6F9|#FFBD4F" | split: "|" %}
`;

// The Liquid loop: one block per section, section.title in the label slot.
const LOOP = `{% comment %} ============ SECTIONS LOOP: one story per section ============ {% endcomment %}
{% for section in result.sections %}
  {% assign story = section.stories | first %}
  {% if story %}
  {% assign color_index = forloop.index0 | modulo: 5 %}
  {% assign label_color = FS_colors[color_index] %}

  {% capture queryParams %}utm_medium=email&utm_source=ten_tabs&utm_campaign=ten_tabs_sections&position={{ forloop.index }}&section={{ section.title | url_encode }}&scheduled_corpus_item_id={{ story.id }}{% endcapture %}
  {% capture temp_nonSaveUrl %}{{ story.url }}?{{ queryParams }}{% endcapture %}
  {% assign nonSaveUrl = temp_nonSaveUrl | remove: "amp;" %}

<!--start: section "{{ section.title }}" -->
<tr>
<td width="100%" align="center" align="top" style="padding:{% if forloop.first %}20px{% else %}0px{% endif %} 0px 0px 0px;">
<table align="center" border="0" cellpadding="0" cellspacing="0" width="100%" >
<tr>
<td width="100%" class="" align="left" valign="middle">
<table align="center" border="0" cellpadding="0" cellspacing="0" width="100%" >
<tr>
<td align="left" width="30%" valign="top" class="stack-col"> <a href="{{ nonSaveUrl }}"><img alt="{{ story.title }}" src="{{ story.imageUrl }}" border="0" width="100%" style="border:none;display: inline-block; border-top-left-radius: 10px; border-top-right-radius: 10px; border-bottom-left-radius: 10px; border-bottom-right-radius: 10px;"></a>
</td>
<td align="left" class="empty stack-hide" width="7%" valign="middle"> &nbsp;
</td>
<td width="63%" align="left" valign="top" class="stack-col stack-text" style="padding:0px 0% 0px 0%;">
<table align="left" border="0" cellpadding="0" cellspacing="0" width="100%" > <tbody>
<tr>
<td align="left" colspan="2" valign="top" class="dm-light1-text" style="padding:0px 0px 0px 0px; color:{{ label_color }};font-size: 14px; line-height: 20px; font-weight: 700;text-transform:uppercase;letter-spacing:.03em;"> {{ section.title }}
</td>
</tr>
<tr>
<td align="left" colspan="2" valign="top" class="" style="padding:5px 0px 0px 0px;"> <a href="{{ nonSaveUrl }}" class="dm-white-text" style="color:#1a1a1a;font-size: 16px; line-height: 20px; font-weight: 700;text-decoration: none;">{{ story.title }}</a>
</td>
</tr>
<tr>
<td align="left" colspan="2" valign="top" class="" style="padding:10px 0px 0px 0px;"> <a href="{{ nonSaveUrl }}" class="dm-white-text" style="color:#1a1a1a;font-size: 14px; line-height: 20px; font-weight: 300;text-decoration: none;">{{ story.excerpt }}</a>
</td>
</tr>
<tr>
<td width="60%" class="" align="left" valign="middle" style="padding:21px 0px 0px 0px; color:#717680;font-size: 14px; line-height: 18px;font-weight: 400;">
<span style="font-weight: 700;">{{ story.publisher }}
</span>
<br /> {{ story.authors }}
</td>
<td width="40%" class="" align="right" valign="top" style="padding:8px 0px 0px 0px;">
<table border="0" cellspacing="0" cellpadding="0"> <tbody>
<tr>
<td align="center" style="border-radius: 28px;" bgcolor="#FF8A50"> <a href="mailto:?subject=Shared Via Firefox: {{ story.title }}&body=I thought you might be interested in this article I saw in Firefox's Ten Tabs newsletter: {{ nonSaveUrl }}" target="_blank" style="font-size: 14px; font-weight: 600; font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #000000; text-decoration: none; border-radius: 6px; background-color: #FF8A50; padding: 8px 16px; border: 1px solid #FF8A50; display: block;">Share</a>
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
</tr>
  {% endif %}
{% endfor %}
{% comment %} ============ END SECTIONS LOOP ============ {% endcomment %}
`;

const CONTRACT = `

{% comment %}
============================================================================
 PROXY RESPONSE CONTRACT — what GET /sections/:surface must return
============================================================================
 Route:   GET https://braze-content-proxy.getpocket.com/sections/NEW_TAB_EN_US/
 Query:   ?apikey=KEY
          &sections=Small Wins,Long Reads,...   (ordered allowlist of titles; optional -> all)
          &perSection=1                          (stories per section; default 1)
          &createSource=MANUAL|ML                (optional filter; default both)

 Server does (mirrors the existing scheduled-items route):
   1. calls Client API  getSections(filters:{ scheduledSurfaceGuid })
   2. keeps sections in the requested order (or by 'sort'); filters createSource if asked
   3. takes top-N items per section by rank; de-dupes stories across sections by url
   4. flattens authors -> "Name, Name" string; resizes imageUrl (same as today)

 Response JSON:
 {
   "sections": [
     {
       "title": "Small Wins",
       "createSource": "MANUAL",
       "heroTitle": null,
       "stories": [
         {
           "id": "<scheduled/section item id>",
           "title": "...",
           "url": "https://...",
           "excerpt": "...",
           "imageUrl": "https://.../resized.jpg",
           "publisher": "The Art of Manliness",
           "authors": "Brett & Kate McKay",   // flat string, like scheduled-items
           "topic": "SELF_IMPROVEMENT"
         }
       ]
     }
   ]
 }

 This keeps the payload small (10 sections x 1 story ~= a few KB vs. 234 KB raw)
 and the Liquid above trivial. perSection>1 works too: add an inner
 {% for story in section.stories %} loop instead of "| first".
{% endcomment %}
`;

const tpl = readFileSync(TEMPLATE, 'utf8');
const START = '{% comment %} ============ ARTICLES LOOP';
const END = 'END ARTICLES LOOP ============ {% endcomment %}';
const preamble = tpl.slice(tpl.indexOf('<!DOCTYPE html>'), tpl.indexOf(START));
const tail = tpl.slice(tpl.indexOf(END) + END.length);

const out = HEADER + '\n' + preamble + '\n' + LOOP + '\n' + tail + CONTRACT;
writeFileSync(OUT, out);
console.log(`Wrote Braze Liquid (${out.length} bytes) ->\n  ${OUT}`);
console.log('Reused production head/header/footer verbatim; swapped connected_content + loop.');
