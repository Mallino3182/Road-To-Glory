# RTG portraits
- `index.json` is the game manifest. Each entry has role (player or coach), name, optional year, local relative WebP path, remote reference, source, credit, and licenseUrl.
- Use different source images for player and coach. Keep licensed local assets under `assets/portraits/player` or `assets/portraits/coach`. Do not copy restricted images or avatars to this public repository.
- `sources.json` is the reviewed source list for the build script. Official channels must be matched by title and only supply remote profile links.
- Existing player photos still use their established fallbacks. Missing or inaccessible photographs remain labeled placeholders. No automatic identity guessing.
- The game URL and save keys are unchanged. Assets are lazy-loaded; the service worker stores only successfully displayed portraits (bounded).
