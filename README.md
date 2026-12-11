# Patrick Li’s personal website

The Jekyll source for [patrickyli.github.io](https://patrickyli.github.io/). The main routes are `/`, `/work/`, `/music/` and `/photos/`. PATMO handouts live in `work/patmo/`, the course and Volcano guide in `_work/`, and publication metadata in `_data/publications.yml`.

## Local preview

On this Mac, open `scripts/preview.command`. It builds the site using the installed bundle and opens it in the default browser. The usual address is `http://127.0.0.1:4173/`. If the port is occupied, the launcher prints and opens an available address.

On a fresh checkout, install the gems with `bundle install`. To build without starting a server, run `bundle exec jekyll build`. The publishable files are in `_site/`. Run `python3 scripts/file_preview.py` to also create a copy that opens from Finder at `_preview/index.html`.

## Music video archive

`/music/` lists public uploads from Bilibili account 5894810. The **Sync Bilibili video archive** workflow checks the newest page every 15 minutes and checks the entire archive daily at 03:47 Tokyo time. It uses the [UAPI public upload feed](https://uapis.cn/docs/api-reference/get-social-bilibili-archives). Dates on the page use Tokyo time. The home page has its own curated selection in `_data/music_videos.yml`.

To refresh the full archive locally, run `python3 scripts/sync_bilibili.py --full`. On GitHub, **Run workflow** performs the same check. A verified change updates `_data/bilibili_archive.json` and requests a Pages build. An incomplete response leaves the last verified list available.

GitHub may delay scheduled runs and pauses them after 60 days without activity in a public repository. You can re-enable the workflow from the Actions tab. [GitHub schedule documentation](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)

## Add a photo album

1. Put JPEGs with numbered filenames in a folder such as `_originals/tokyo/`. The numeric suffix sets their order.
2. Run the importer and enter a short description for each photo.

   ```sh
   python3 scripts/prepare_album.py tokyo _originals/tokyo --location "Tokyo, Japan" --date 2026-12
   ```

3. Open `scripts/preview.command`. The new album will appear at `/photos/tokyo/`. The home page features the most recently added album. The Photos page lists albums by the month they were photographed.

The importer requires Python 3.9 or later, Pillow with LittleCMS and WebP, and Ruby. Use `--title`, `--camera` and `--cover 03` to supply a title, camera and cover number. It saves descriptions in `_albums/tokyo.md` and writes resized WebP files to `assets/photos/tokyo/`. You can edit captions or other metadata in the manifest and rebuild. Optional `pair_starts` lists the photo numbers that start a two-photo desktop spread, for example `['01', '04']`.

## Credits

The Studio design tokens, base styles and measuring interaction are by the Hallmark contributors. The full [MIT license](assets/css/studio/LICENSE.txt) accompanies those files. The site also uses portions of [Beautiful Jekyll](LICENSE), the SIL Open Font licensed typefaces Hedvig Letters Serif and Geist in `assets/fonts/`, and MathJax with its license in `assets/js/mathjax/`.
