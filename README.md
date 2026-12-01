# Roulettio

A minimal, casino-styled roulette wheel. Type your options, spin, and let the wheel decide.
Runs entirely in the browser and is hosted on GitHub Pages with Jekyll.

## Features
- Add or remove items, or bulk paste them one per line (append or replace)
- Fair spin: the winner comes from `crypto.getRandomValues`, and the animation lands on it
- Optionally remove the winner after each spin, for elimination draws
- Synthesized tick and win sounds (can be muted), plus confetti
- The list is saved in `localStorage`
- Respects `prefers-reduced-motion`

## Run locally
```sh
bundle install
bundle exec jekyll serve
# open http://localhost:4000/roulettio/
```

## Deploy
Push to `main`. Then in the repo, go to **Settings → Pages → Build and deployment**, set Source to *Deploy from a branch*, and choose `main` and `/ (root)`.
The site will be at `https://<user>.github.io/roulettio/`.

If you rename the repo, update `baseurl` in `_config.yml`.
