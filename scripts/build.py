#!/usr/bin/env python3
"""Validate mods/*.json and build the static site.

Usage:
  python scripts/build.py --check        # validate only
  python scripts/build.py --out _site    # validate and write the site into _site/
"""
import argparse
import hashlib
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MODS_DIR = ROOT / "mods"

ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
URL_RE = re.compile(r"^https://[^\s<>\"']+$")

FEATURES = {"triggers", "haptics", "rumble", "lights"}
ECOSYSTEMS = {"DSX", "Raw HID", "Other"}
STATUSES = {"active", "archived"}
LINK_KEYS = {"home", "source", "releases", "nexusmods"}
TOP_KEYS = {
    "id", "name", "author", "games", "summary", "description",
    "features", "ecosystem", "requires", "links", "cover",
    "license", "updated", "status", "featured",
}


def nonempty_str(v, max_len):
    return isinstance(v, str) and 0 < len(v.strip()) <= max_len


def validate_mod(mod, filename, errors):
    def err(msg):
        errors.append(f"{filename}: {msg}")

    if not isinstance(mod, dict):
        err("file must be a JSON object")
        return None

    unknown = set(mod) - TOP_KEYS
    if unknown:
        err(f"unknown field(s): {', '.join(sorted(unknown))}")

    mid = mod.get("id")
    if not isinstance(mid, str) or not ID_RE.match(mid):
        err("id must be lowercase kebab-case (2-48 chars, letters, digits, '-')")
    elif filename != f"{mid}.json":
        err(f"id '{mid}' does not match file name '{filename}'")

    if not nonempty_str(mod.get("name"), 80):
        err("name is required (max 80 chars)")

    author = mod.get("author")
    if not isinstance(author, dict) or not nonempty_str(author.get("name"), 60):
        err("author.name is required (max 60 chars)")
    elif author.get("url") is not None and not (isinstance(author["url"], str) and URL_RE.match(author["url"])):
        err("author.url must be an https link")

    games = mod.get("games")
    if not isinstance(games, list) or not games or not all(nonempty_str(g, 100) for g in games):
        err("games must be a non-empty list of game names")

    if not nonempty_str(mod.get("summary"), 140):
        err("summary is required (max 140 chars)")

    if not nonempty_str(mod.get("description"), 3000):
        err("description is required (max 3000 chars)")

    features = mod.get("features")
    if not isinstance(features, list) or not features or not all(f in FEATURES for f in features):
        err(f"features must be a non-empty list of: {', '.join(sorted(FEATURES))}")

    if mod.get("ecosystem") not in ECOSYSTEMS:
        err(f"ecosystem must be one of: {', '.join(sorted(ECOSYSTEMS))}")

    requires = mod.get("requires", [])
    if not isinstance(requires, list) or not all(nonempty_str(r, 300) for r in requires):
        err("requires must be a list of strings (max 300 chars each)")

    links = mod.get("links")
    if not isinstance(links, dict) or "home" not in links:
        err("links.home is required")
    else:
        bad = set(links) - LINK_KEYS
        if bad:
            err(f"unknown link key(s): {', '.join(sorted(bad))}")
        for k, v in links.items():
            if not (isinstance(v, str) and URL_RE.match(v)):
                err(f"links.{k} must be an https link")

    if mod.get("cover") is not None and not (isinstance(mod["cover"], str) and URL_RE.match(mod["cover"])):
        err("cover must be an https image link")

    if mod.get("license") is not None and not nonempty_str(mod["license"], 40):
        err("license must be a short string")

    if mod.get("updated") is not None and not (isinstance(mod["updated"], str) and DATE_RE.match(mod["updated"])):
        err("updated must be YYYY-MM-DD")

    if mod.get("status") is not None and mod["status"] not in STATUSES:
        err(f"status must be one of: {', '.join(sorted(STATUSES))}")

    if mod.get("featured") is not None and not isinstance(mod["featured"], bool):
        err("featured must be true or false")

    return mod if not errors else None


def load_mods():
    errors = []
    mods = []
    seen = set()
    for path in sorted(MODS_DIR.glob("*.json")):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            errors.append(f"{path.name}: invalid JSON: {exc}")
            continue
        mod = validate_mod(data, path.name, errors)
        if mod:
            if mod["id"] in seen:
                errors.append(f"{path.name}: duplicate id '{mod['id']}'")
            else:
                seen.add(mod["id"])
                mods.append(mod)
    if not mods:
        errors.append("no mods found in mods/")
    return mods, errors


def build(out_dir):
    mods, errors = load_mods()
    if errors:
        for e in errors:
            print(f"error: {e}", file=sys.stderr)
        return 1
    out = Path(out_dir)
    if not out.is_absolute():
        out = ROOT / out
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    shutil.copytree(ROOT / "assets", out / "assets")
    # Cache-bust CSS/JS with a content hash so a new deploy never pairs new
    # HTML with an old cached asset (GitHub Pages caches files for 10 minutes).
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    for asset in ("assets/style.css", "assets/app.js"):
        digest = hashlib.sha256((out / asset).read_bytes()).hexdigest()[:10]
        html = html.replace(f'"{asset}"', f'"{asset}?v={digest}"')
    (out / "index.html").write_text(html, encoding="utf-8")
    data_dir = out / "data"
    data_dir.mkdir()
    mods.sort(key=lambda m: (not m.get("featured", False), m["name"].lower()))
    (data_dir / "mods.json").write_text(
        json.dumps({"mods": mods}, ensure_ascii=False, indent=1) + "\n",
        encoding="utf-8",
    )
    print(f"built {len(mods)} mods into {out}")
    return 0


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--check", action="store_true", help="validate mods/*.json only")
    ap.add_argument("--out", help="output directory for the static site")
    args = ap.parse_args()
    if args.check or not args.out:
        mods, errors = load_mods()
        if errors:
            for e in errors:
                print(f"error: {e}", file=sys.stderr)
            return 1
        print(f"ok: {len(mods)} mods valid")
        return 0
    return build(args.out)


if __name__ == "__main__":
    sys.exit(main())
