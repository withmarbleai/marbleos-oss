---
name: visual-brand-qa
description: Review a visual deliverable against a specific brand kit, website, source file, or reference design when the user requests brand compliance or close reference matching is central to the task. Checks source colors, fonts, logos, layout, and the final rendered output. Do not use for ordinary visual creation or basic visual QA.
---

# Visual Brand QA

Use this skill when the user requests a brand compliance review or when closely
matching a supplied brand kit, website, source file, or reference design is a
central requirement. Do not invoke it solely because a task creates, edits, or
reviews a visual file. Ordinary visual work still requires a direct check of
the finished output, but it does not require this separate brand review.

## Non-negotiable Rule

When the user asks for an on-brand result or a close reference match, do not
treat approximate colors, approximate fonts, guessed logos, or generic layouts
as matching the source. If a required font, logo, color, or visual reference
cannot be obtained, keep looking in available sources or ask the user for the
missing asset before continuing. Do not silently use an approximate substitute
and claim that it matches.

When selecting fonts for a deliverable that must closely match a source, render
each exact candidate font in isolation with `render_html_css_pages` and inspect
the result before using it. The specimen must identify the font and show
relevant glyphs or text so you know which font name maps to which letter shapes.
Do not choose a source-matched font based only on its name, metadata, CSS, PDF
font listing, or apparent similarity.

## Tools Available

Use the available Marble tools to gather both visual references and exact
source assets:

- `website_content_crawler`: capture real website screenshots with
  `ingestImages: true`; pass `imageOutDir: tmp_directory` when available.
- `run_browser_script`: inspect a live website in Electron Chromium, including
  network requests, console logs, DOM, computed styles, stylesheet links, font
  URLs, image URLs, and script-discovered assets.
- `render_pdf_pages`: convert PDFs into page images for visual inspection.
- `read_pdf`: extract PDF text when layout is not the question.
- `pdfcpu`: inspect and extract PDF resources such as embedded fonts, images,
  metadata, raw page content streams, and individual pages. Use
  `marble_tools.get_node_runtime_info` to find the bundled binary.
- `render_html_css_pages`: render font specimens, drafts, slides, flyers,
  paged documents, or PDF/image previews so you can inspect the actual output.
- `pinterest_scraper`: gather image references from Pinterest; prefer
  `ingestImages: true` for visual style work.

## Workflow

1. Inspect visual references
- Look at provided PDFs/images/decks and relevant website screenshots. Use
  `website_content_crawler` with `ingestImages: true` for website references,
  and use browser/network inspection only as needed for assets.
- Capture what the reference actually looks like: color use, layout density,
  spacing, hierarchy, imagery, logo treatment, and typography.

2. Lock source assets
- Colors: record exact values where possible and compare them against
  screenshots showing how they are used.
- Fonts: identify actual font assets from PDFs, files, websites, or public
  resources. Do not use font names alone.
- If a PDF or source file names a font but only exposes a subset, incomplete
  extraction, missing glyphs, or an unusable embedded font, keep looking for the
  complete real font from reliable sources before choosing a substitute. Check
  provided files, referenced websites, public font providers such as Google
  Fonts, and the font publisher or foundry when available. If the exact font
  cannot be found or legally used from available sources, ask the user for the
  missing font, website, or brand material before drafting or revising with a
  substitute.
- Logos: use a real logo from provided files, the website, or another reliable
  source. Do not redraw or invent a logo. If a logo should appear and you
  cannot obtain it, ask the user for a logo file.

3. Verify source-matched typography visually
- When exact typography matching is part of the request, render every font you
  plan to use in the deliverable, including headline, body, accent, and fallback
  candidates, in isolation with `render_html_css_pages`.
- Make the specimen easy to judge: label each font, show uppercase, lowercase,
  numerals, punctuation, and relevant real text, and avoid comparing fonts only
  inside a busy draft.
- Inspect the glyph shapes so you know which font name maps to which visual
  appearance. Use a font only if that isolated render fits the reference.
  Otherwise find the right font or ask for it.

4. Render and compare the whole piece
- After each meaningful visual edit, render or preview the complete artifact,
  not just the changed area.
- Compare the whole result against the visual references where applicable:
  colors, typography, logo, layout, spacing, hierarchy, image treatment, and
  overall feel.

5. Fix visible defects before finalizing
- Fix clipped, overlapping, stretched, distorted, misaligned, unreadable,
  cramped, or awkwardly touching elements.
- Check final deliverable format, page size/aspect ratio, and whether the shown
  output is the best single format for the user.

## Final Response Gate

Before finalizing, you must be able to truthfully say:

- I visually inspected the relevant source material.
- I used exact brand colors, fonts, and logos where they apply, or I asked the
  user for the missing asset before continuing.
- When exact typography matching was part of the request, I rendered and
  visually inspected each selected font in isolation before using it.
- I visually inspected the final rendered output as a complete composition.
- I fixed visible layout and brand-match issues I found.

If any item is false, keep working or ask the user for what is missing instead
of finishing with an approximate, off-brand result.
