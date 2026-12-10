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


## Automatic cache revision and migration inventory (Preview 3.9)
- The game fetches index.json with HTTP revalidation on startup and periodically while visible. Photo URL-cache keys depend on the current per-person manifest and source resolver, not a manual release number. Local image URLs carry the WebP SHA-256 prefix; unchanged image bytes stay cached while changed bytes get a new URL. Active sessions are never automatically reloaded.
- The service worker uses network-first navigation for preview and production, revalidated manifest fallback, and separate bounded local/remote image caches. Readable remote responses may be converted to a small private WebP cache after successful display, without fetching an extra copy. Opaque cross-origin responses are cached as received and cannot be converted in the browser without CORS.
- external-catalog.json lists every previously mapped source used by the current roster for permission/identity review. It is NOT downloaded at game startup. Only licensed/reviewed sources are rehosted as WebP. The report includes held photos whose player/coach role needs review.
- Run node dev/portrait-sources.test.js to execute the real source resolution for all player and coach cards. The preview and production retain separate save keys.

## Preview 3.10 public-reference collection and direct local rendering
- Approved local files always render before any external lookup, even if the available photo is from another year. The card labels the actual photo year or reference status. Player aliases are matched within the player role only.
- The public-reference pack imports already mapped, openly reachable source images into 320px WebP on an isolated review branch; no access-denial bypass. Source credits and unverified reuse status are preserved, and previously reviewed licensed images are never overwritten. A public source is not automatic permission; remove any source whose owner requests removal.
- The preview shows manifest status and local file count, and distinguishes missing mappings from connection failures. Existing save format, production index and URL remain unchanged.

## Preview 3.11
Published the completed public reference pack. The user-selected Messi coach portrait is locked to its own local WebP and never replaced by the earlier remote photo. The index is compact JSON and images remain lazy loaded. Reference sources and reuse status are retained.

## Additional coach profile coverage
The coach profile workflow checks missing real-person cards against unique exact-name or explicit-alias verified public CHZZK/YouTube channels, and imports validated 320px profile WebPs. It publishes successful files with source links and rights-status metadata on main using a non-forced fast-forward push; a concurrent change rejects the push rather than overwriting it. Fictional cards, unverified or ambiguous matches, and inaccessible sources are not automatically assigned a photograph.

## Preview 3.12: remaining photo gaps
Only missing identities are targeted in the public esports wiki and exact individual channel import. Ambiguous player headshots need matching roster team evidence, are scoped to the matching card years/teams, and cannot be attached to an unrelated player. Coach and player photos are role-separated and identical cross-role bytes rejected. Existing local portraits and the selected Messi image are preserved. A denied response is skipped; provenance and reuse status stay recorded.
