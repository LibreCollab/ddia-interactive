# DDIA Interactive Edition

An interactive textbook and hands-on workbench for **Designing Data-Intensive Applications (2nd Edition)** covering all **14 chapters**, **75 sections**, **20 interactive labs**, and **70 senior-level mastery drills**.

- **Live Site:** https://ddia.librecollab.org

## Run Locally (WSL / Node 24)

```bash
cd ~/Repositories/ddia-interactive
npm install
npm run dev
```

Open `http://localhost:5173`.

## Run with Docker

```bash
cd ~/Repositories/ddia-interactive
docker compose up --build
```

Open `http://localhost:8080`.

## Deployment (GitHub Pages)

Pushes to `main` automatically type-check, build, and deploy `dist/` (including `public/CNAME` for `ddia.librecollab.org`) via `.github/workflows/deploy-pages.yml`.
