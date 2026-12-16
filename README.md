# Wordwheel

[Read on GitHub Pages](https://theabsoluteinterface.github.io/wordwheel/)

Read DRM-free EPUBs one word at a time in an animated wheel. Try the built-in *Alice’s Adventures in Wonderland*, or open an EPUB with the folder button or by dropping it on the reader. Click the book title to start a chapter from the beginning. Scroll or drag the wheel to move word by word. The progress bar and estimated time refer to the current chapter.

Use the **version dropdown** in the top-right corner to change views without losing your position. Settings for the active view are together in one panel, without tabs.

## V3: single word

V3 shows just the current word, centered in the viewport. Words change instantly, without a wheel, animation or transition. Controls disappear while reading. Tap anywhere or press Space to pause and bring them back. Settings include speed, typography, center size, the optional red focus dot and backgrounds.

## V2: spiral reader

Choose **V2** at the top right. Upcoming words wind out from the right, expand into the center, and recede to the left. Use **V1** to return to the original moonlit wheel at the same word. The [original release](https://github.com/TheAbsoluteInterface/wordwheel/tree/v1.0.0) is also preserved.

In V2, open **Settings**:

- **Spiral covers:** Chapter (default) hollows out the spiral to a ring and clears it at the last word, then builds a new spiral from the center before continuing. Entire book uses the combined word count and crosses chapter boundaries without rebuilding. The footer still tracks the current chapter.
- **Word exit:** fade away or travel off screen.
- **Background:** choose a palette, the original V1 night scene, or custom colors for the background, words and spiral. **Add image** saves a picture to the current local profile (PNG, JPEG, WebP, AVIF or GIF, up to 20 MB each). Select a thumbnail to switch pictures, adjust the dimmer, or use × to delete it.

**Settings** controls speed, font, size, animation and punctuation timing. In all three versions use **Center word size** (40–200%) to scale just the focus word, and **Red focus dot** to add a fixed alignment point. Longer words automatically fit the space. Turning off animation skips the rebuilding delay. Versions share the same library and position. The version, colors, uploaded pictures and other settings are saved per profile.

## Storage and privacy

Guest works immediately. Use the profile icon to create or switch local profiles. Original files, uploaded background images and extracted text live in IndexedDB. Book positions and preferences are saved in localStorage. The app has no account server, passwords, analytics or book uploads. Local profiles organize books, **not** access: other users of the same browser and pages on the same origin can access browser storage. Nothing syncs to other browsers or devices. Clearing site data, browser eviction or leaving private mode can remove saved data. Keep your original EPUBs; you can also download them from Library.

## Controls

- Space: play/pause. Left/right: move one word, or ten with Shift. Home: restart the chapter.
- Up/down: change speed by 25 WPM. Click the speed to enter any rate from 50 to 1200 WPM.
- O: import. L: library. F: fullscreen. ?: keyboard shortcuts.
- Settings: font, word size, wheel motion and extra time at punctuation.

The reader uses the EPUB spine for sections, does not execute embedded scripts, and supports text-based, unencrypted EPUB files up to 100 MB with up to 64 MB of extracted content (16 MB per entry). Fixed-layout, image-only and DRM-protected books are not supported.

## Development

With Node 22.12+ run `npm ci` and `npm run dev`. Run `npm run build` to generate the relative static site in `docs/`. GitHub Pages serves this directory from `main`.

Run `npm run test:single -- http://127.0.0.1:5173/` and `npm run test:spiral -- http://127.0.0.1:5173/` against a running development server with a Playwright Chromium installation (or set `CHROME` to your Chromium executable). Tests use a fresh isolated browser context.

Sample: Lewis Carroll's [Alice’s Adventures in Wonderland](https://www.gutenberg.org/ebooks/11), with [cover from the Arthur Rackham edition](https://www.gutenberg.org/ebooks/28885), via Project Gutenberg. Public domain in the United States. Fonts: DM Sans and Source Serif 4. Icons: Lucide. Third-party licenses are included in `public/licenses/`.
