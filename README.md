# demetriusdriscoll.design

Source for https://demetriusdriscoll.design. Netlify publishes the `main` branch automatically; there is no build step on Netlify.

## Tips & Tricks

- `tips/tips.json` — categories, plus one entry per tip (title, category, date, summary, series, images with alt text)
- `tips/_src/<slug>.html` — the write-up for each tip; `{{slide:N}}` places image N
- `tips/images/<slug>/` — web-size slides (about 1600 px, JPG)

After changing any of those, run `python3 _tools/build_tips.py` from the repo root. It regenerates `tips/index.html` and `tips/<slug>/index.html` (don't edit those by hand) and stops with a message if a category, write-up, image or alt text is missing.

New tips go on their own branch with a pull request, so Netlify's deploy preview can be checked; merge it when the matching social post goes live.
