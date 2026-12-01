# Deployment

The game is a static site: `npm run build` writes everything to `dist/`, including the service worker (`sw.js`), the web app manifest and the icons. Any static host works; the project is set up for Vercel.

## 1. Put the project on GitHub

The repository is already a git repository with one commit per phase. From the project folder:

```bash
# Create an empty repository on github.com first (no README, no licence), then:
git remote add origin https://github.com/<you>/kebun-nusantara.git
git push -u origin main
```

The CI workflow in `.github/workflows/ci.yml` then runs on every push and pull request: type check, lint, unit and integration tests, production build, and the Playwright end-to-end suite.

Before making the repository public, choose a licence for your code and add a `LICENSE` file; none is included because that is your decision. Third-party licences are listed in `docs/ASSET_CREDITS.md`.

## 2. Deploy to Vercel

Either connect the GitHub repository in the Vercel dashboard (Add New → Project → import the repository; the settings are read from `vercel.json`), or use the CLI:

```bash
npm i -g vercel
vercel          # first time: links the folder to a Vercel project and makes a preview deploy
vercel --prod   # production deploy
```

`vercel.json` sets:

| Path | Cache-Control | Why |
| --- | --- | --- |
| `/sw.js` | `no-cache` | Browsers must see a new service worker as soon as it is deployed |
| `/`, `/index.html` | `no-cache` | The page always points at the newest assets |
| `/manifest.webmanifest` | `no-cache`, `application/manifest+json` | Correct type for installability |
| `/assets/*` | 1 year, immutable | File names contain content hashes |

Vercel serves HTTPS, which service workers require.

## 3. Check the deployment

1. Open the production URL. On the title screen, “Ready to play offline” appears once the game has been cached.
2. Turn on airplane mode (or DevTools → Network → Offline) and reload: the game opens and plays.
3. On Android Chrome, “Install app” appears on the title screen; on iOS Safari, use Share → Add to Home Screen.
4. Deploy again with any change: the next visit shows “A new version of the game is ready”, and Update now saves the farm and switches.
5. For performance on a phone: Settings → Show performance stats, and play for a minute. Under about 30 fps on Auto, the game lowers its render resolution by itself.

## Subpaths and other hosts

All paths in the manifest and service worker are relative, so the game also works from a subpath. On another host, copy the headers above. Without HTTPS (other than `localhost`) the service worker is not registered and the game runs without offline support.

## The playable preview link

The claude.ai artifact link is a single self-contained HTML file built with `VITE_PWA=off`. It cannot register a service worker or offer installation, so offline play and updates apply to the Vercel (or other) deployment, not that link.
