---
name: signature-site
description: Use when starting, designing or redesigning a website, landing page, store or brand site or when the user says "best ui/ux", "best motion", "like the best sites", "no ai slop", "this seems like a slop", or asks for something like Plod, Aman Clinic or Curtain. Also use when a page being built looks like a safe template with stock photos.
---

# Signature site

`<skill folder>` below means the folder this file is in. Use its real path.

The three sites that set the standard, Plod (shoes), Aman Clinic (online doctor) and Curtain (a concept for a clothing label), look nothing alike and work the same way: **one real object from the trade is the star, and it does on the page what it does in life.** The shoe walks. The doctor's slip gets written on, signed and stamped. The curtain gets grabbed and pulled open.

Look at `shots/plod-hero.jpg`, `shots/plod-pages.jpg` and `shots/aman-clinic.jpg` before designing. They set the quality bar. They are not a look to reuse. Curtain has code but no pictures here, because its photographs belong to the label.

## 1. Research first. This is the most important step

The rule: a senior frontend developer studies the best sites before designing, on every project. The concept card may not be written until the research board exists. Yesterday's notes do not replace today's look, because sites change and every trade is different.

1. Read `research.md`: what earlier projects learned, and which sites block or need `--slow`.
2. Pick about 30 sites, more if the user names a number: 10 from this trade, 10 with the best motion and craft from any trade (search this year's Awwwards, FWA and Godly winners), 10 from neighbouring worlds (a cafe looks at perfume, print and record shops). List three things the customer handles in this trade first; they point to the neighbours, and research decides which one becomes the object.
3. Capture them in batches of 10 to 12; one batch takes about a minute. It takes the first screen and five frames of scrolling:

```bash
node <skill folder>/scripts/research.mjs <scratch>/refs nike.com camper.com ...
node <skill folder>/scripts/research.mjs <scratch>/refs --slow igloo.inc ...   # heavy 3D sites
```

4. Look at every strip. A loading screen, cookie wall or country pop-up does not count as seen. Leave blocked sites blocked, and pick others in their place.
5. Use the best five yourself in a real browser (with the `playwright-cli` skill if it is installed, otherwise a short Playwright script): hover, drag, click, take a screenshot halfway through, and write down what the motion does and how long it takes.
6. In a hurry, cut pages from the site, not research: build the first screen and one inner page, and say what comes next.
7. Write the board and show it to the user with the concept:

| Row | What goes in it |
|---|---|
| Best 6 to 8 sites | What it does, why it works, the one thing we take |
| What this whole trade does | The layout and look they all share. We do something else |
| The gap | What none of them do that this object could |
| Count | Tried, seen, blocked |

Take principles (scale, timing, restraint, how the object behaves). Their layouts, artwork, copy and signature effects stay theirs.

8. Add the new findings to `research.md`: one line per site, with the date.

## 2. Fill in the concept card

The Object, Verb and Hands rows must answer the gap from the research board. Show it to the user in a few plain lines and start building in the same turn; they redirect when they want to. No brand name yet: coin one from the verb (Plod walks), search it, and say it is a placeholder. A business that already trades keeps its own name; until the user gives it, the header says what the place is.

| Slot | What goes in it | Plod | Aman Clinic | Curtain |
|---|---|---|---|---|
| Object | A thing the customer handles | The shoe | The doctor's paper slip | The curtain their show was photographed against |
| Verb | What it does in life | Walks | Gets written on, signed, stamped | Hides, then gets pulled open |
| Contact | How it physically touches the giant type or the ground | Lands on the letters P-L-O-D, each squashes | A pen writes on the sheet, which bends | The name is printed on the cloth and folds with it |
| Hands | What the visitor does to it on screen one | Click a letter or colour, it hops | Type your problem, the pen writes it | Grab the cloth anywhere and pull |
| States | Three more forms of the same object further down | Turns, comes apart, climbs stairs | Dose written, signed, stamped, blank again | Gathered at the sides, closed over each sold-out piece, drawn shut as the footer |
| Toy | One drag that teaches a useful fact | Drag along a ruler: which shoe, how long it lasts | Drag the sun: what dose 1-0-1 means | Match a bank card on screen: the hoodie is then life size |
| Quiet part | Where nothing moves | Size, price, checkout | The 112 emergency section | Product page and bag |
| Skin | Ground colour, display face, text face | See step 3 | See step 3 | See step 3 |

Test the verb: put another trade's object in the sentence. If "it spins", "it floats" or "it drops in" still works, the verb is generic. Find the one only this object does.

## 3. Choose a skin nobody has had

Take the colour and lettering from the object's own world: ballpoint blue and clinic-wall green came from Indian clinics.

| Already used | Ground | Type | Hero layout |
|---|---|---|---|
| Plod | Flat tint per colourway, deep letters of the same hue | Anybody wide, Schibsted Grotesk | Giant wordmark at the foot, object standing on it |
| Aman Clinic | Ballpoint blue #1f3fd6, paper, wall green, stamp red | Anek Latin and Devanagari, Kalam | Giant two-line headline, tilted sheet over its right edge |
| Curtain | Linen curtain #d6c5a9, aubergine carpet #251c2b, black, one plum accent | Bodoni Moda, Hanken Grotesk | Full-screen cloth with the wordmark printed across its folds |
| Readers | White, colour from each cover | Pretendard | Full-bleed key art |

The new site's first screen differs from every row in all three columns. Later sections may use any colour. Add its row here when the user approves it.

What every skin shares: one saturated flat ground filling the first screen; type 15vw or larger, or a wordmark the full width; the object at least 40% of the screen's width; two typefaces, plus handwriting only when the object is written on; sections that each change ground, scale and layout; short dry copy that states facts.

On a phone: headline, one button, then the object large and centred at the foot of the first screen. Its entrance shortens to one move, and the main touch still works with a thumb.

## 4. Make the object for real

Stock photos show other companies' brands and read as slop. Build the object:

- **Solid product, many views:** a parametric Python model in Blender. `examples/plod-shoe.py` and `plod-render.py` hold the working materials (knit, suede, foam, rubber, laces; glass and liquid are not in it yet), lights and render queue. Transparent background, shadow drawn in CSS. Shots: side, three-quarter, top, back, underside, 20 turntable frames at 770x550, each part as its own layer from one camera.
- **Flat or bending thing that changes live:** three.js, one object, one canvas. `examples/aman-scene.ts`.
- **Cloth the visitor grabs:** `examples/curtain-cloth.js` (simulation, shader, print, grab and drop), hung by `curtain-drape.jsx`, used in `curtain-show.jsx`. About 5,800 points, 60 frames a second on a GTX 1650 laptop.
- **Something shown at its real size:** `examples/curtain-life-size.jsx`. Take the scale from a measurement the brand prints, such as a 4 cm logo.
- Solid thing that changes shape under the visitor's hand (an inner tube, dough): three.js, shaped by one number that everything touching it also reads.
- Test at 560x400 and 12 samples first. Render the page's first screen first, so the user can see something early. `scripts/export-webp.py` converts only new files.
- `scripts/glyph-outlines.py` turns letters into SVG paths that fill their box exactly, so objects can stand on them.

### When the brand already exists

- Its own photographs hold the object. Look behind and around the product: the clothing label's idea was the curtain behind its models.
- Use its real products, prices, stock and wording. Label what was matched or guessed, and give the user that list.
- Make its weak spots part of the idea. Sold-out pieces became closed curtains that collect interest.
- Trim product photos to the object, and check for white frames baked into the files.
- It stays unpublished: `noindex`, a small "unofficial concept" line, no public link without the brand's permission.
- Pitch kit in `pitch/`: a 30-second film of the site in use (`examples/curtain-film.mjs`), today's home page beside the new one, and a short message whose every claim can be checked on their site.

## 5. Motion

- Weight comes from anticipation, arc and landing. A hop is 0.36 s, the squash and recovery 0.5 s, a swap 0.3 s out and 0.28 s in. Code: `examples/plod-hero.jsx`.
- Every move can be interrupted or safely ignored while another runs. Click fast and check nothing gets lost.
- The cursor turns, drags or presses the object. Buttons flatten slightly when pressed.
- Scroll is the browser's own by default: a page that lags behind the wheel feels slow. At most one section may hold still while scroll drives the object, as Aman's story does. There scroll sets the target, the object eases to it, and frame times are measured before and after. Everything else plays on a click, a drag or on arrival.
- Reduced motion shows the finished state. Without WebGL there is a drawn version.

## 6. Prove it

```bash
node <skill folder>/scripts/check.mjs http://localhost:5173 --routes .,shop --shots shots
```

It checks 1440, 1024, 820, 390 and 320 px, then scroll frame times. Add `--gpu` for WebGL pages. Then look at every screenshot, capture frames in the middle of the hero motion, and script the main flow end to end: choose, buy or book, confirm, plus empty and wrong input.

Bugs both projects really had:

| Look for | Cause |
|---|---|
| Object off-centre after resize or with reduced motion | Measured before layout settled. Observe the object as well as the stage |
| Selected button loses its text on hover | Hover rule beats the selected rule |
| Coloured header stays after the hero | Nothing watches the hero leaving |
| Price or title cut off at some widths | Longest product name never tested at every width |
| Object hidden behind text on tablet | Desktop overlay layout starting at 768. Start it at 1024 |
| Half-second stall mid-scroll on first visit | GPU compiles a layer when first seen. Draw it small during load (`warmUp` in `examples/aman-stage.ts`) |
| A hiccup each time a big picture is drawn | Uploading a canvas to the graphics chip blocks the page. Draw it in a worker and hand over an ImageBitmap on a background thread |
| 3D is slow on built-in graphics | Pixel count. Lower the pixel ratio step by step until frames hold, never below 0.6 |
| First tap does nothing | It came before the 3D had loaded and was thrown away. Remember it and carry it out on arrival |
| Long freeze the first time a panel fades in | It was at opacity 0, so the browser had never painted it. Keep it at 0.01 during load |
| A grab is sometimes refused | It was tested against where the object should be. Test what is under the pointer now, after hover has moved it |
| Drawing leaves no ink on some visits | The canvas was sized before the picture under it loaded, so its height stayed 0. Give the picture width and height, and compare both sides on resize |
| Buy button far down on a phone | Every product photo was stacked above it. Make them one swipe strip |
| Frame times look bad | Another job was running. Measure alone, twice |

## 7. Make this skill better each time

When the user says they like a new site, do all of this the same day:

- Add its column to the concept card and its row to "Already used".
- Save its best code to `examples/` and two screenshots to `shots/`.
- Add any new bug to the table in step 6.
- If they like it more than Plod, Aman Clinic or Curtain, say so in the opening paragraph and make it the first thing to look at. The bar moves up; the older ones stay as examples.

When they call something slop, write down what it was and why in `research.md`.

## Working with the user

- Follow the project's own stack. With none set, use Vite, React and Tailwind. Design first with sample data; build the backend when they ask.
- Give a link early, and say what is finished, what is still coming, and when.
- List invented names, prices and facts at the end. Search a new brand name before using it.
- When another design skill disagrees with this one about the look, follow this one, and keep the other for accessibility and copy checks.
