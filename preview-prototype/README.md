# Workflow Preview v2: Slot-Based Previews

## What this is

A new approach to workflow previews that shows the **structure** of the output without using fake data. Instead of dummy values like "Tony's Slice House" or "4.6 stars", we use labeled skeleton slots that communicate what *kind* of data each field will contain.

The prototypes are in this directory. Run `python3 -m http.server 8234` from the repo root and visit:
- `http://localhost:8234/preview-prototype/index.html` — spreadsheet output (premium cheese pizza prospects)
- `http://localhost:8234/preview-prototype/tiktok.html` — spreadsheet output (TikTok creator hooks)
- `http://localhost:8234/preview-prototype/reddit.html` — bar chart output (Reddit moving complaints)
- `http://localhost:8234/preview-prototype/instagram.html` — HTML document output (IG competitor analysis)
- `http://localhost:8234/preview-prototype/slides.html` — slide deck output (luxury concierge pitch refresh)

## Core design concepts

### 1. Output-first layout

The preview shows only the output artifact. No "how it works" pipeline, no header, no footer. The whole preview is one card that represents the file/artifact the workflow will produce.

### 2. File type indicator

Every output card has a **colored top bar** that signals the output format at a glance:
- **Green (`#217346`)** — spreadsheet/CSV (matches Excel's brand green)
- **Purple (`#9b72b0`)** — graphic/chart output

- **Blue (`#7BAFD4`)** — HTML document output
- **Gold (`#f0c24a`)** — slide deck output (matches Google Slides yellow)

Other formats should follow the same pattern (red for PDF, etc). The bar is `border-top: 6px solid <color>`.

### 3. Section label = icon + descriptive title

Right below the top bar, a label shows:
- The **file type icon** from `public/icons/` (e.g. `sheets.svg` for spreadsheets, `graphic.svg` for charts). These are the same icons used throughout the app for file types.
- A **short, specific title** for the output content. Not "Output - Spreadsheet" and not a raw filename like `vendor_onboarding_standards-deck.md`; use a readable title like "Vendor onboarding standards" or "Local mover complaint categories".

### 4. Skeleton slots (the key idea)

Each piece of data the workflow would produce is represented by a **shimmer bar** — a rounded rectangle with a subtle animated gradient. No text, no fake values.

The slot bars come in different widths to hint at the data type:
- `w-xs` (40px) — short numeric values (ratings, percentages)
- `w-sm` (60px) — short text (view counts, source names)
- `w-md` (100px) — medium text (phone numbers, sentiment labels)
- `w-lg` (150px) — longer text (business names, reel titles)
- `w-xl` (200px) — long text (addresses, descriptions, takeaways)

**For spreadsheets**: one real row of slots + two ghost rows (at 35% and 15% opacity) that fade out to imply "this continues with more rows of the same shape." The column headers do the heavy lifting — they should be specific to the workflow (not "Column A" but "SF Address", "Google Rating", "What They're Known For").

**For bar charts**: skeleton bars of varying heights represent the data values. Category labels below the bars are real text (like column headers for spreadsheets). A small shimmer rectangle above each bar represents the numeric value slot.

**For slide decks** (see `slides.html`): lay 4 *distinct* slides out in a 2×2 grid, each a card with a 16:9 aspect ratio so the preview reads as "a deck" at a glance. Each slide should demonstrate a *different content shape* (e.g. a title slide, a services grid slide, a pricing tiers slide, a social proof slide) — not the same skeleton repeated. Slide-number badges in the corner (`1 / 7`, `3 / 7`, `5 / 7`, `6 / 7`) signal that this is part of a larger sequence without needing a separate ghost row. The whole 2×2 grid must fit in one viewport — the preview iframe doesn't scroll.

**For HTML documents** (see `instagram.html`): the preview is a structured document with sections separated by labeled headings. Different slot types can be mixed:
- **Embedded media slots** — tall rectangles (e.g. 180x320 for IG reels) with a centered icon + label like "IG Reel". These are necessary when the skeleton shape alone wouldn't communicate what it represents. The icon and label use the same app icons from `public/icons/apps/`.
- **Text paragraph slots** — multiple shimmer bars of varying widths stacked vertically to look like prose. Ghost text blocks (at 25% opacity) imply the section continues.
- **Stat slots** — small shimmer bars grouped under tiny uppercase labels (Likes, Comments, Saves, etc.).

The document headings should be specific to the use case (e.g. "@SoulCycle — Highest Engagement Reel", not "Competitor 1"). Section titles like "What to steal for your studio" make the output feel actionable and concrete.

### 5. Hover tooltips (data source)

Every non-ghost slot needs a concise visible heading or label. Put the small
`?` source affordance next to that heading or label, not on the skeleton box
itself. When the user hovers or focuses the `?` affordance, a small tooltip
appears above it showing:
- The **app icon** that produces this data (e.g. Google Search icon, TikTok icon, Reddit icon) — same icons from `public/icons/apps/`
- A **specific description** of where the data comes from, no more than ~5 words

The descriptions should be specific to the actual workflow, not generic. Examples:
- `"pizza shops near Bernal Heights"` (the actual search query)
- `Reddit complaints about local movers` (the actual topic + scope)
- `#ai productivity tools` (the actual hashtag being searched)
- `Google reviews avg score` (the specific data point being extracted)

The tooltip has a fade+slide animation (150ms). Keep hover states quiet so the
affordance explains provenance without visually reshaping the preview. Hovering
the skeleton box, row cell, chart bar, card, or surrounding label group should
not reveal the tooltip by itself.

### 6. One row is enough

For repeated data (spreadsheet rows, list items), show exactly **one** real row of slots. Don't repeat the same skeleton shape multiple times. The ghost rows handle the "and more" signal visually, without text.

## Slot attributes

Each slot element has a `data-slot` attribute with a semantic name for the data it represents:

```html
<span class="slot-bar w-lg" data-slot="shop_name"></span>
```

This is designed so that when the workflow actually runs, the runtime can target each slot by name and replace it with real data.

## What the LLM needs to generate

When generating a preview for a new workflow, the model needs to decide:

1. **Output format** — what file type is being produced? This determines the top bar color and icon.
2. **Descriptive title** — a short, specific, extension-free label for the output (goes in the section label).
3. **Data structure** — for spreadsheets: column headers and slot widths. For charts: category labels and relative bar heights. For documents: section headings, slot types (text blocks, embedded media, stat groups), and how they're laid out.
4. **Data sources** — for each slot, which app icon to show on hover and a brief description of where the data comes from.
5. **Labeled slots** — for non-obvious slot types (embedded reels, maps, PDFs, etc.), the model should place an icon + label inside the skeleton rectangle so the user knows what will go there.

The model does NOT need to generate fake data values. The skeleton slots replace all of that.
