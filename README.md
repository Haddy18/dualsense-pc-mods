# DualSense PC Mods

A GitHub Pages index of mods that add **DualSense support** (adaptive triggers, haptics, rumble, lightbar) to PC games.

Live site: <https://haddy18.github.io/dualsense-pc-mods/>

## What is listed

- Mods that send data to **DSX Mod System** (UDP or mod pipe).
- Mods that talk to the DualSense directly (**Raw HID**), with TrueControllerFix, ASI loader or similar.
- Haddy18's DSX mods (NFS 2015, NFS Heat, NFS Most Wanted 2012, NFS Unbound, Watch Dogs, Watch Dogs: Legion) and other authors' mods.
- DSX catalog entries are imported from [Paliverse/DSX-Mods](https://github.com/Paliverse/DSX-Mods); the rest are added by hand or by issue form.

The site is static HTML/CSS/JS. There is no build server: GitHub Actions validates `mods/*.json`, builds `data/mods.json` and deploys to GitHub Pages on every push to `main`.

## Add a mod (pull request)

1. Create `mods/<id>.json` where `<id>` is lowercase kebab-case (matches `"id"`).
2. Copy an existing file in `mods/` as a template.
3. Run `python scripts/build.py --check`.
4. Open a pull request. The `site` workflow validates it; when it is merged, the site updates automatically.

Fields:

| Field | Required | Notes |
|---|---|---|
| `id` | yes | Lowercase kebab-case, 2–48 chars, same as the file name |
| `name` | yes | Mod name, max 80 chars |
| `author` | yes | `{"name": "…", "url": "https://…"}` (url optional) |
| `games` | yes | List of game names |
| `summary` | yes | One line, max 140 chars |
| `description` | yes | Plain text, max 3000 chars |
| `features` | yes | Any of `triggers`, `haptics`, `rumble`, `lights` |
| `ecosystem` | yes | `DSX`, `Raw HID` or `Other` |
| `requires` | no | List of short strings (DSX 3.2+, ASI loader, Steam Input off…) |
| `links` | yes | `home` required; `source`, `releases`, `nexusmods` optional. https links |
| `cover` | no | https link to a 16:9 image |
| `license` | no | e.g. `MIT` |
| `updated` | no | `YYYY-MM-DD` |
| `status` | no | `active` (default) or `archived` |
| `featured` | no | `true` pins the card to the top |

## Add a mod (issue form)

Open an issue with the **Submit a mod** form. The repository owner (Haddy18) reviews it and adds the `accepted` label; the `intake` workflow then turns the form into `mods/<id>.json` and opens a pull request for you. The owner reviews and merges that pull request; nothing is published without it.

Labels needed in the repository: `submission`, `accepted`. Pull requests from contributors also wait for the owner's review and merge; the site only deploys on pushes to `main`.

## Local preview

```bash
python scripts/build.py --out _site
python -m http.server -d _site 8000
# open http://localhost:8000/
```

## Repository layout

```
index.html               page shell
assets/style.css         styles
assets/app.js            filtering, search, sorting, cards
mods/<id>.json           one file per mod (data)
scripts/build.py         validation + static build
scripts/issue_to_mod.py  issue form -> mods/<id>.json (intake)
scripts/sync_dsx.py      imports new entries from the Paliverse/DSX-Mods catalog
.github/workflows/       site (validate + deploy), intake (issue -> PR) and sync-dsx (manual catalog import -> PR)
```
