# Wordwheel

[Read on GitHub Pages](https://theabsoluteinterface.github.io/wordwheel/)

Read DRM-free EPUBs one word at a time in an animated wheel. Try the built-in *Alice’s Adventures in Wonderland*, or open an EPUB with the folder button or by dropping it on the reader. Click the book title to start a chapter from the beginning. Scroll or drag the wheel to move word by word. The progress bar and estimated time refer to the current chapter.

## Storage and privacy

Guest works immediately. Use the profile icon to create or switch local profiles. Original files and extracted text live in IndexedDB. Book positions and preferences are saved in localStorage. The app has no account server, passwords, analytics or book uploads. Local profiles organize books, **not** access: other users of the same browser and pages on the same origin can access browser storage. Nothing syncs to other browsers or devices. Clearing site data, browser eviction or leaving private mode can remove saved data. Keep your original EPUBs; you can also download them from Library.

## Controls

- Space: play/pause. Left/right: move one word, or ten with Shift. Home: restart the chapter.
- Up/down: change speed by 25 WPM. Click the speed to enter any rate from 50 to 1200 WPM.
- O: import. L: library. F: fullscreen. ?: keyboard shortcuts.
- Settings: font, word size, wheel motion and extra time at punctuation.

The reader uses the EPUB spine for sections, does not execute embedded scripts, and supports text-based, unencrypted EPUB files up to 100 MB with up to 64 MB of extracted content (16 MB per entry). Fixed-layout, image-only and DRM-protected books are not supported.

## Development

With Node 22.12+ run `npm ci` and `npm run dev`. Run `npm run build` to generate the relative static site in `docs/`. GitHub Pages serves this directory from `main`.

Sample: Lewis Carroll's [Alice’s Adventures in Wonderland](https://www.gutenberg.org/ebooks/11), with [cover from the Arthur Rackham edition](https://www.gutenberg.org/ebooks/28885), via Project Gutenberg. Public domain in the United States. Fonts: DM Sans and Source Serif 4. Icons: Lucide. Third-party licenses are included in `public/licenses/`.
