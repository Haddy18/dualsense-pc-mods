# Contributing

Thanks for adding a mod to **DualSense PC Mods**. There are two ways: a pull request or an issue form.

## Option 1: pull request

1. Fork the repository.
2. Add `mods/<id>.json`. `<id>` is lowercase kebab-case and matches the `"id"` field (for example `my-game-dsx-mod`).
3. Use a recent entry as a template (for example `mods/nfsunbound-dsx-mod.json` or `mods/art-of-rally-dsx.json`).
4. Run the check locally (Python 3.9+):

   ```bash
   python scripts/build.py --check
   ```

5. Open the pull request and fill the template.

The repository owner reviews and merges every pull request. When it is merged to `main`, the `site` workflow rebuilds and deploys <https://haddy18.github.io/dualsense-pc-mods/> automatically.

## Option 2: issue form

Open a new issue and pick **Submit a mod**. Fill in the form.

- The repository owner reviews it and adds the `accepted` label.
- The `intake` workflow converts the form into `mods/<id>.json` and opens a pull request on branch `intake/issue-<number>`.
- The repository owner reviews and merges that pull request; nothing is published without the owner's approval.
- Close and re-open that pull request if you want the `site` check to run on it (pull requests opened by the bot do not start workflows by themselves).

## Rules for a listing

- The mod must add or improve DualSense support on PC: adaptive triggers, haptics, rumble, lightbar or a mix.
- The mod must be free to download.
- Link to a public page of the mod: GitHub, NexusMods, BeamNG, Steam, ModDB or the author's site. Use `https`.
- List it as its author, or with the author's permission.
- Say who made it: fill `author.name` (and `author.url` when possible).
- Do not copy cover images you do not have the rights to use. A remote cover URL is fine; leave `cover` empty if there is none.
- Online games with anti-cheat: add a `requires` line that says so if the mod can get players banned.

## Fields

See the table in [README.md](README.md#add-a-mod-pull-request).

Allowed values:

- `features`: `triggers`, `haptics`, `rumble`, `lights`
- `ecosystem`: `DSX`, `Raw HID`, `Other`
- `status`: `active`, `archived`

`scripts/build.py --check` enforces these rules and prints what is wrong.
