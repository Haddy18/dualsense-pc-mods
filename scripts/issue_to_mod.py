#!/usr/bin/env python3
"""Turn a 'Submit a mod' issue form into mods/<id>.json.

Usage:
  python scripts/issue_to_mod.py [path/to/event.json]
The event payload comes from the GitHub issue event (default: $GITHUB_EVENT_PATH).
The issue text is data only; it is never passed to a shell.
"""
import datetime
import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MODS = ROOT / "mods"
ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$")

ECOSYSTEMS = {"DSX Mod System": "DSX", "Raw HID": "Raw HID", "Other": "Other"}
FEATURES = {
    "Adaptive triggers": "triggers",
    "Haptics": "haptics",
    "Rumble": "rumble",
    "Lightbar": "lights",
}


def parse_sections(body):
    sections = {}
    current = None
    for line in (body or "").replace("\r\n", "\n").split("\n"):
        if line.startswith("### "):
            current = line[4:].strip()
            sections[current] = []
        elif current is not None:
            sections[current].append(line)
    return {k: "\n".join(v).strip() for k, v in sections.items()}


def text(sections, label):
    value = sections.get(label, "").strip()
    return "" if value == "_No response_" else value


def lines(sections, label):
    value = text(sections, label)
    out = []
    for line in value.split("\n"):
        line = re.sub(r"^[-*]\s+", "", line.strip()).strip()
        if line:
            out.append(line)
    return out


def checked(sections, label, mapping):
    value = text(sections, label)
    found = []
    for line in value.split("\n"):
        m = re.match(r"^- \[[xX]\]\s*(.+?)\s*$", line)
        if m:
            key = m.group(1).strip()
            if key in mapping:
                found.append(mapping[key])
    return found


def slugify(name):
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    slug = re.sub(r"-{2,}", "-", slug)[:48].strip("-")
    return slug


def fail(msg):
    print(f"error: {msg}", file=sys.stderr)
    sys.exit(1)


def main():
    event_path = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("GITHUB_EVENT_PATH", "")
    if not event_path or not Path(event_path).is_file():
        fail("event JSON not found (pass the path or set GITHUB_EVENT_PATH)")
    event = json.loads(Path(event_path).read_text(encoding="utf-8"))
    issue = event.get("issue") or {}
    sections = parse_sections(issue.get("body", ""))

    name = text(sections, "Mod name")
    if not name:
        fail("the issue has no 'Mod name' section; is it the submit-mod form?")

    mod_id = text(sections, "Mod id").lower() or slugify(name)
    if not ID_RE.match(mod_id):
        fail(f"mod id '{mod_id}' is not valid lowercase kebab-case (2-48 chars)")
    if (MODS / f"{mod_id}.json").exists():
        fail(f"mods/{mod_id}.json already exists; use a different 'Mod id' or open a pull request to update the mod")

    author_name = text(sections, "Author name")
    if not author_name:
        fail("'Author name' is missing")
    author = {"name": author_name}
    author_url = text(sections, "Author page")
    if author_url:
        author["url"] = author_url

    games = lines(sections, "Games")
    if not games:
        fail("'Games' is missing")

    eco_label = text(sections, "Ecosystem")
    ecosystem = ECOSYSTEMS.get(eco_label)
    if not ecosystem:
        fail(f"'Ecosystem' must be one of: {', '.join(ECOSYSTEMS)}")

    summary = text(sections, "Summary")
    if not summary:
        fail("'Summary' is missing")

    description = text(sections, "Description")
    if not description:
        fail("'Description' is missing")

    features = checked(sections, "Features", FEATURES)
    if not features:
        fail("pick at least one item under 'Features'")

    links = {}
    for label, key in [
        ("Mod page", "home"),
        ("Source code", "source"),
        ("Releases or download", "releases"),
        ("NexusMods page", "nexusmods"),
    ]:
        value = text(sections, label)
        if value:
            links[key] = value
    if "home" not in links:
        fail("'Mod page' is missing")

    mod = {
        "id": mod_id,
        "name": name,
        "author": author,
        "games": games,
        "summary": summary,
        "description": description,
        "features": features,
        "ecosystem": ecosystem,
    }
    requires = lines(sections, "Requirements")
    if requires:
        mod["requires"] = requires
    mod["links"] = links
    cover = text(sections, "Cover image URL")
    if cover:
        mod["cover"] = cover
    license_name = text(sections, "License")
    if license_name:
        mod["license"] = license_name
    mod["updated"] = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d")
    mod["status"] = "active"

    MODS.mkdir(exist_ok=True)
    out = MODS / f"{mod_id}.json"
    out.write_text(json.dumps(mod, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    github_output = os.environ.get("GITHUB_OUTPUT")
    if github_output:
        with open(github_output, "a", encoding="utf-8") as fh:
            fh.write(f"id={mod_id}\n")
    print(f"wrote mods/{mod_id}.json")


if __name__ == "__main__":
    main()
