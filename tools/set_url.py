#!/usr/bin/env python3
"""Point the site at its public address. Safe to run again with a new one, or after edits.

    python3 tools/set_url.py https://your-address
"""
import datetime, json, re, sys
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
if len(sys.argv) != 2 or urlparse(sys.argv[1]).scheme != "https" or not urlparse(sys.argv[1]).netloc:
    sys.exit(__doc__)
base = sys.argv[1].split("?")[0].split("#")[0].rstrip("/")
today = datetime.date.today().isoformat()
og = base + "/assets/images/og.png"

page = ROOT / "index.html"
html = page.read_text(encoding="utf-8")
found = re.search(r'<link rel="canonical" href="([^"]+)/">', html)
old = found[1] if found else None

def absolute(value):
    """Site values start with "/", or with the address from the last run."""
    if isinstance(value, dict):
        return {k: absolute(v) for k, v in value.items()}
    if isinstance(value, list):
        return [absolute(v) for v in value]
    if isinstance(value, str):
        if value.startswith("/"):
            return base + value
        if old and value.startswith(old + "/"):
            return base + value[len(old):]
    return value

def rewrite(pattern, replace, text):
    text, n = re.subn(pattern, replace, text, flags=re.S)
    if n != 1:
        sys.exit(f"Expected one match in index.html for: {pattern} (found {n}). Nothing was written.")
    return text

def structured(m):
    data = absolute(json.loads(m[2]))
    for node in data["@graph"]:
        if node["@type"] == "ProfilePage":
            node["dateModified"] = today
    return m[1] + "\n" + json.dumps(data, indent=2, ensure_ascii=False) + "\n  " + m[3]

html = rewrite(r"<!-- site-url:start -->.*?<!-- site-url:end -->", lambda m: (
    "<!-- site-url:start -->\n"
    f'  <link rel="canonical" href="{base}/">\n'
    f'  <meta property="og:url" content="{base}/">\n'
    "  <!-- site-url:end -->"), html)
html = rewrite(r'(<meta property="og:image" content=")[^"]*', lambda m: m[1] + og, html)
html = rewrite(r'(<meta name="twitter:image" content=")[^"]*', lambda m: m[1] + og, html)
html = rewrite(r'(<script type="application/ld\+json">)(.*?)(</script>)', structured, html)
page.write_text(html, encoding="utf-8")

(ROOT / "sitemap.xml").write_text(
    '<?xml version="1.0" encoding="UTF-8"?>\n'
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    f"  <url><loc>{base}/</loc><lastmod>{today}</lastmod></url>\n</urlset>\n", encoding="utf-8")

robots = ROOT / "robots.txt"
text = re.sub(r"\n*Sitemap:.*\n?", "\n", robots.read_text(encoding="utf-8")).rstrip()
robots.write_text(f"{text}\n\nSitemap: {base}/sitemap.xml\n", encoding="utf-8")

llms = ROOT / "llms.txt"
text = llms.read_text(encoding="utf-8").replace("](/", f"]({base}/")
if old:
    text = text.replace(f"]({old}/", f"]({base}/")
llms.write_text(text, encoding="utf-8")
print(f"Site address set to {base}/")
