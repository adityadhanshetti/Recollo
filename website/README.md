# Recollo website

The product page of Recollo. React, Tailwind CSS, Motion and GSAP, with WebGL backgrounds from React Bits.

```powershell
npm install                  # once here, and once in the folder above
npm run dev --prefix website # http://localhost:4180
npm run build --prefix website
```

The build is in `website/dist`. It holds only static files with relative addresses, so any static host can serve it.

- **The demo is Recollo's own interface.** `vite.config.ts` replaces the one module that talks to Rust with `src/demo/backend.ts`, which keeps made-up data in memory.
- **The videos and photos** in `public/media` are recordings of that interface. With `npm run dev` running and ffmpeg installed, `npm run film` makes them again. The scenes are in `src/film/main.tsx`.
- **Versions, links, the checksum and shortcuts** are in `src/site/facts.ts`. Change them there after a release.
- **The download count** comes from GitHub through `api/downloads.ts`, a small function that Vercel runs. It leaves out the 12 downloads made while testing the links.
- The page loads nothing from other sites. Keep it that way when adding a component: some load fonts from Google.

## Vercel

Import the repository and set **Root Directory** to `website`. Leave "Include source files outside of the Root Directory" on, because the demo uses `../src`. `vercel.json` sets the rest.
