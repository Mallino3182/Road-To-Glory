# RTG portraits
- `index.json` is the game manifest. Each entry has role (player or coach), name, optional year, local relative WebP path, remote reference, source, credit, and licenseUrl.
- Use different source images for player and coach. Keep licensed local assets under `assets/portraits/player` or `assets/portraits/coach`. Do not copy restricted images or avatars to this public repository.
- `sources.json` is the reviewed source list for the build script. Official channels must be matched by title and only supply remote profile links.
- Existing player photos still use their established fallbacks. Missing or inaccessible photographs remain labeled placeholders. No automatic identity guessing.
- The game URL and save keys are unchanged. Assets are lazy-loaded; the service worker stores only successfully displayed portraits (bounded).


## Preview 3.7 portrait storage
- Local licensed WebP files are preferred and lazily cached. Existing external sources remain fallbacks; successfully decoded image responses can be cached privately by the player's browser, subject to quota. No mass downloading on game startup.
- Review the import workflow report and review branch before publishing new files. The importer handles temporary API errors and full category continuation, preserves valid existing files, and rejects restricted or ambiguous sources.
- Creator channel metadata is resolved by exact individual channel and expected title; these profile images are linked, not copied to the public repository. Missing or permission-restricted images remain placeholders.


## Bulk player portrait collection
The importer can discover all current roster identities through exact Wikidata human + Liquipedia ID + P18 records. Ambiguous IDs, team/coach photographs and unrelated filenames are skipped. Actual local copies are made only after the same Commons license, restrictions, author and file validation. Discovery photos have an unknown capture year and cannot displace exact-season references. The review branch contains the actual imported files and reports. Public creator avatars remain linked instead of copied unless reuse permission is confirmed.
