#!/usr/bin/env python3
"""Check the public DSX mod catalog for entries missing from mods/.

Usage:
  python scripts/sync_dsx.py            # report missing catalog entries
  python scripts/sync_dsx.py --write    # create mods/<id>.json for missing entries
"""
import argparse
import json
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MODS_DIR = ROOT / "mods"
CATALOG_URL = "https://paliverse.github.io/DSX-Mods/v1/catalog.json"
COVER_BASE = "https://paliverse.github.io/DSX-Mods/v1/"
FEATURES = {"triggers", "haptics", "rumble", "lights"}
LINK_KEYS = ("home", "source", "releases", "nexusmods")


def norm(url):
    return (url or "").strip().rstrip("/").lower()


def existing_mods():
    homes = set()
    ids = set()
    for path in sorted(MODS_DIR.glob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        ids.add(data.get("id", path.stem))
        for url in (data.get("links") or {}).values():
            homes.add(norm(url))
    return homes, ids


def game_name(game):
    if isinstance(game, dict):
        return (game.get("name") or "").strip()
    return str(game).strip()


def clean(text, limit):
    text = " ".join((text or "").split())
    return text[:limit].rstrip()


def to_mod(cm):
    author = cm.get("author") or {}
    if isinstance(author, str):
        author = {"name": author}
    author_obj = {"name": clean(author.get("name") or "Unknown", 60)}
    if isinstance(author.get("url"), str) and author["url"].startswith("https://"):
        author_obj["url"] = author["url"]

    games = [game_name(g) for g in (cm.get("games") or []) if game_name(g)]
    if not games:
        games = [clean(cm.get("name") or cm["id"], 100)]

    links = {}
    raw_links = cm.get("links") or {}
    for key in LINK_KEYS:
        value = raw_links.get(key)
        if isinstance(value, str) and value.startswith("https://"):
            links[key] = value
    if "home" not in links:
        home = raw_links.get("home") or "https://github.com/Paliverse/DSX-Mods"
        if not home.startswith("https://"):
            return None
        links["home"] = home

    features = [f for f in (cm.get("features") or []) if f in FEATURES] or ["triggers"]

    mod = {
        "id": cm["id"],
        "name": clean(cm.get("name") or cm["id"], 80),
        "author": author_obj,
        "games": games[:12],
        "summary": clean(cm.get("summary") or "", 140) or f"DSX mod for {games[0]}.",
        "description": clean(cm.get("description") or "", 3000) or clean(cm.get("summary") or "", 3000) or "DSX mod.",
        "features": features,
        "ecosystem": "DSX",
        "requires": ["DSX Mod System"],
        "links": links,
        "updated": (cm.get("updated") or cm.get("added") or "")[:10] or "2026-01-01",
        "status": "active",
    }
    cover = cm.get("cover")
    if isinstance(cover, dict) and cover.get("path"):
        mod["cover"] = COVER_BASE + str(cover["path"]).lstrip("/")
    elif isinstance(cover, str) and cover.startswith("https://"):
        mod["cover"] = cover
    return mod


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--write", action="store_true", help="write mods/<id>.json for missing entries")
    args = ap.parse_args()

    req = urllib.request.Request(CATALOG_URL, headers={"User-Agent": "dualsense-pc-mods-sync"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        catalog = json.loads(resp.read().decode("utf-8"))
    items = catalog.get("mods", []) if isinstance(catalog, dict) else catalog

    homes, ids = existing_mods()
    added = []
    for cm in items:
        cid = cm.get("id")
        home = norm((cm.get("links") or {}).get("home"))
        if not cid or cid in ids or (home and home in homes):
            continue
        mod = to_mod(cm)
        if not mod:
            continue
        if args.write:
            (MODS_DIR / f"{cid}.json").write_text(json.dumps(mod, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        added.append(cid)
        ids.add(cid)
        if home:
            homes.add(home)
        print(f"new: mods/{cid}.json ({mod['name']})")

    if not added:
        print("no new catalog mods")
        return 0
    print(f"{len(added)} new catalog mod(s){' written' if args.write else ' (use --write to create files)'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
