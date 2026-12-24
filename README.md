# Bussin Shmooves

A *Puzzle Bobble* / *Bust-A-Move* style bubble shooter built with **Phaser 3**, **TypeScript**, and **Vite**, designed for both desktop and mobile browsers and ready for **GitHub Pages**.

## Features

- **Classic hex-grid bubble shooter**: wall-bounce aim preview, 3+ color cluster popping, and gravity drops for unanchored bubbles.
- **Mobile & Desktop controls**:
  - **Touch**: Drag anywhere on the board to aim, release to shoot (drag below the launcher to cancel). Tap **NEXT / SWAP** to swap bubbles.
  - **Mouse**: Move to aim, click to shoot.
  - **Keyboard**: `←`/`→` or `A`/`D` to aim, `Space`/`↑`/`W` to shoot, `S` to swap, `R` to restart.
- **Handcrafted stages + endless mode**: 5 starter puzzles followed by procedurally generated stages.
- **Zero external assets**: procedurally generated glossy bubble sprites (with colorblind-friendly inner symbols) and Web Audio API arcade sound effects.

## Local Development

Requires [Node.js](https://nodejs.org/) (v18+ or LTS).

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

## Deploying to GitHub Pages

This repo includes `.github/workflows/deploy.yml` and uses `base: './'` in `vite.config.ts`.

1. Push this repository to GitHub (`main` branch).
2. Go to **Settings → Pages** in your GitHub repository.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Every push to `main` will automatically build and publish the game!
