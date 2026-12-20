#!/usr/bin/env python3
"""Prepare (do NOT deploy) the frontend patch: point the live bundles at the
local backend (/api/...) instead of Supabase Edge Functions.

Replacements, applied to copies of the live files:
  https://xkgjifugwislpbczoduy.supabase.co  ->  (empty, same origin)
  /functions/v1/                            ->  /api/
Plus, in the index bundle only, lazy-chunk renames so patched chunks get
fresh filenames (service worker caches /assets/* CacheFirst for 30 days):
  AdminLogsPage-DN727hqM.js -> AdminLogsPage-Local01.js
  PaymentPage-CDHP0FZp.js   -> PaymentPage-Local01.js

The anon-key JWT literals stay in the bundle; the local backend ignores
apikey/Authorization headers on these routes, exactly like the old
functions did.
"""
import pathlib
import sys

HERE = pathlib.Path(__file__).parent
BASE = "https://xkgjifugwislpbczoduy.supabase.co"

JOBS = [
    ("index-ImgSize06-live.js", "index-ImgSize07.js", [
        ("AdminLogsPage-DN727hqM.js", "AdminLogsPage-Local01.js"),
        ("PaymentPage-CDHP0FZp.js", "PaymentPage-Local01.js"),
    ]),
    ("ReelInsightsScreen-ImgSize06-live.js", "ReelInsightsScreen-ImgSize07.js", []),
    ("AdminLogsPage-DN727hqM-live.js", "AdminLogsPage-Local01.js", []),
    ("PaymentPage-CDHP0FZp-live.js", "PaymentPage-Local01.js", []),
]

fail = False
for src_name, dst_name, extra in JOBS:
    src = HERE / src_name
    if not src.exists():
        print(f"MISSING {src_name} — fetch it from the VPS first")
        fail = True
        continue
    s = src.read_text(encoding="utf-8")
    counts = {}
    counts["base_url"] = s.count(BASE)
    s = s.replace(BASE, "")
    counts["functions_v1"] = s.count("/functions/v1/")
    s = s.replace("/functions/v1/", "/api/")
    for old, new in extra:
        counts[old] = s.count(old)
        s = s.replace(old, new)
    leftover = s.count("supabase.co") + s.count("/functions/v1/")
    (HERE / dst_name).write_text(s, encoding="utf-8")
    print(f"{src_name} -> {dst_name}: {counts}, leftover supabase/functions refs: {leftover}")
    if leftover:
        fail = True

sys.exit(1 if fail else 0)
