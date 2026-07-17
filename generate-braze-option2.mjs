#!/usr/bin/env node
/**
 * OPTION 2 — the Braze snippet.
 *
 * Same production template + section loop, but connected_content reads the small
 * PRE-BUILT static JSON (written by build-feed.mjs, hosted in a bucket) instead
 * of calling a live service. No apikey, no GraphQL, no size problem.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const TEMPLATE = '/Users/alexanderdalenberg/Desktop/Ten Tabs Explorations/ten-tabs-newsletter-loop.html';
const OUT = '/Users/alexanderdalenberg/Desktop/Ten Tabs Explorations/tentabs-option2.braze.html';

// Point this at wherever the job uploads feed.json (S3/CDN/GitHub Pages).
const FEED_URL = 'https://YOUR_BUCKET.s3.amazonaws.com/ten-tabs/feed.json';

const HEADER = `{% comment %}
============================================================================
 Ten Tabs — "By Section" (OPTION 2: pre-built static feed)
============================================================================
 A scheduled job (build-feed.mjs) writes a small feed.json to a bucket before
 each send. This template just reads it — no live service, no auth, no size cap.
 To change the lineup, edit the job's CONFIG.sections and re-run it; the HTML
 never changes.
{% endcomment %}

{% connected_content
     ${FEED_URL}
     :content_type application/json
     :cache_max_age 300
     :save result %}

{% assign FS_colors = "#4C0883|#905AFF|#003C6E|#00A6F9|#FFBD4F" | split: "|" %}
`;

const LOOP = `{% comment %} ============ SECTIONS LOOP: one story per section ============ {% endcomment %}
{% for section in result.sections %}
  {% assign story = section.stories | first %}
  {% if story %}
  {% assign color_index = forloop.index0 | modulo: 5 %}
  {% assign label_color = FS_colors[color_index] %}

  {% capture queryParams %}utm_medium=email&utm_source=ten_tabs&utm_campaign=ten_tabs_sections&position={{ forloop.index }}&section={{ section.title | url_encode }}{% endcapture %}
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

const tpl = readFileSync(TEMPLATE, 'utf8');
const START = '{% comment %} ============ ARTICLES LOOP';
const END = 'END ARTICLES LOOP ============ {% endcomment %}';
const preamble = tpl.slice(tpl.indexOf('<!DOCTYPE html>'), tpl.indexOf(START));
const tail = tpl.slice(tpl.indexOf(END) + END.length);
writeFileSync(OUT, HEADER + '\n' + preamble + '\n' + LOOP + '\n' + tail);
console.log(`Wrote Option 2 Braze snippet -> ${OUT}`);
console.log(`Remember to set FEED_URL (currently ${FEED_URL})`);
