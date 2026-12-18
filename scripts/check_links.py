#!/usr/bin/env python3
"""Check the links of every mod in mods/*.json and report broken ones.

This is a report, never a gate: the script always exits 0. It prints
`::warning::` lines (visible in the Actions UI) and, when running in GitHub
Actions, writes a markdown summary to GITHUB_STEP_SUMMARY.

Usage:
  python scripts/check_links.py
"""
import concurrent.futures
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MODS_DIR = ROOT / "mods"
TIMEOUT = 15
WORKERS = 8
HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; dualsense-pc-mods-linkcheck/1.0)",
    "Accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
}


def load_links():
    """Return a list of (mod id, key, url) for every link in mods/*.json."""
    entries = []
    for path in sorted(MODS_DIR.glob("*.json")):
        try:
            mod = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            continue
        if not isinstance(mod, dict):
            continue
        for key, url in (mod.get("links") or {}).items():
            if isinstance(url, str) and url.startswith("https://"):
                entries.append((mod.get("id", path.stem), key, url))
    return entries


def probe(url, method):
    req = urllib.request.Request(url, method=method, headers=HEADERS)
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
            return resp.status, resp.geturl()
    except urllib.error.HTTPError as exc:
        return exc.code, url
    except Exception as exc:  # network error, timeout, DNS, TLS...
        return None, f"{type(exc).__name__}: {exc}"


def check(entry):
    mod_id, key, url = entry
    status, detail = probe(url, "HEAD")
    # Some hosts refuse HEAD (405/501/403); retry with GET before judging.
    if status in (403, 405, 501, None):
        get_status, get_detail = probe(url, "GET")
        if get_status is not None:
            status, detail = get_status, get_detail
    if status is None:
        return mod_id, key, url, "error", detail
    if status == 404 or status == 410:
        return mod_id, key, url, "broken", f"HTTP {status}"
    if status >= 500:
        return mod_id, key, url, "error", f"HTTP {status}"
    if status >= 400:
        # 403/429 often means bot protection; mark it unverified, not broken.
        return mod_id, key, url, "unverified", f"HTTP {status}"
    return mod_id, key, url, "ok", f"HTTP {status}"


def main():
    entries = load_links()
    if not entries:
        print("No links found.")
        return 0
    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=WORKERS) as pool:
        for result in pool.map(check, entries):
            results.append(result)
    problems = [r for r in results if r[3] != "ok"]
    broken = [r for r in problems if r[3] == "broken"]
    errors = [r for r in problems if r[3] == "error"]
    unverified = [r for r in problems if r[3] == "unverified"]

    print(f"Checked {len(results)} links: {len(results) - len(problems)} ok, "
          f"{len(broken)} broken, {len(errors)} errors, {len(unverified)} unverified.")
    for mod_id, key, url, state, detail in broken + errors:
        print(f"::{ 'error' if state == 'error' else 'warning' }::{mod_id} {key} ({state}: {detail}): {url}")
    for mod_id, key, url, state, detail in unverified:
        print(f"notice {mod_id} {key} ({state}: {detail}): {url}")

    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary_path:
        lines = [
            "## Mod link check",
            "",
            f"Checked **{len(results)}** links: "
            f"{len(results) - len(problems)} ok, {len(broken)} broken, "
            f"{len(errors)} errors, {len(unverified)} unverified.",
            "",
        ]
        if problems:
            lines += ["| Mod | Link | URL | Result |", "|---|---|---|---|"]
            for mod_id, key, url, state, detail in problems:
                lines.append(f"| {mod_id} | {key} | {url} | {state}: {detail} |")
        else:
            lines.append("No broken links found.")
        lines.append("")
        with open(summary_path, "a", encoding="utf-8") as fh:
            fh.write("\n".join(lines) + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
