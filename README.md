# signature-site

A Claude Code skill for making websites that do not look like templates. It studies the best sites first, then builds the page around one real object from the business that does on screen what it does in life.

![Plod, a shoe store made with this method](skills/signature-site/shots/plod-hero.jpg)

## Install

In Claude Code:

```
/plugin marketplace add iamshub25/signature-site
/plugin install signature-site@iamshub25
```

Then ask for a website, or type `/signature-site:signature-site`.

Get the latest version:

```
claude plugin marketplace update iamshub25
claude plugin update signature-site@iamshub25
```

## What it needs

| Tool | Needed for | Install |
|---|---|---|
| Node 20 or newer | The research and checking scripts | nodejs.org |
| Playwright | The same scripts | `npm i -g @playwright/cli`. The scripts use its browser, or your installed Chrome |
| Python | Converting renders to WebP, and turning letters into shapes | `pip install pillow fonttools brotli` |
| Blender 4.5 | Only for making 3D products | blender.org |

Tested on Windows 11. The scripts are written to run on Mac and Linux too, but have not been tried there.

## What is inside

Everything is in `skills/signature-site/`.

- `SKILL.md`: the method.
- `research.md`: notes on sites already studied. It grows with every project.
- `scripts/`: `research.mjs` captures reference sites, `check.mjs` tests a finished page.
- `examples/` and `shots/`: code from Plod, Aman Clinic and Curtain, the three sites that set the standard, and screenshots of the first two. Learn from them; do not reuse their look.
