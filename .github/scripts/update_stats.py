#!/usr/bin/env python3
"""Refresh the Activity section of index.html from public profile data.

    python3 .github/scripts/update_stats.py

No packages. Optional CF_API_KEY and CF_API_SECRET sign the Codeforces calls, so solves
in private groups and mashups are counted too. Each source is independent: if one cannot be read, its last
good numbers (and the date they were counted) stay on the page.
"""
import datetime, hashlib, json, os, re, secrets, string, sys, time, urllib.parse, urllib.request
from pathlib import Path

USER = "priynshuchouhn"
PAGE = Path(__file__).resolve().parents[2] / "index.html"
TODAY = datetime.date.today().isoformat()
UA = {"User-Agent": "Mozilla/5.0 (compatible; portfolio-stats)"}


def get(url, data=None, headers=None):
    req = urllib.request.Request(url, data=data, headers={**UA, **(headers or {})})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8")


def github():
    page = get(f"https://github.com/users/{USER}/contributions", headers={"X-Requested-With": "XMLHttpRequest"})
    total = int(re.search(r"([\d,]+)\s+contributions?\s+in the last year", page)[1].replace(",", ""))
    tips = dict(re.findall(r'<tool-tip[^>]*?\bfor="([^"]+)"[^>]*>(No|[\d,]+) contribution', page))
    days = []
    for cell in re.findall(r"<td[^>]*\bdata-date=[^>]*>", page):
        date = re.search(r'data-date="(\d{4}-\d\d-\d\d)"', cell)[1]
        n = tips[re.search(r'\bid="([^"]+)"', cell)[1]]
        days.append((date, 0 if n == "No" else int(n.replace(",", ""))))
    days.sort()
    start = datetime.date.fromisoformat(days[0][0])
    for i, (date, _) in enumerate(days):  # one entry per day, no gaps
        assert date == (start + datetime.timedelta(i)).isoformat(), "gap in the calendar"
    assert len(days) >= 350 and total > 0
    return {"total": total, "start": days[0][0], "days": [n for _, n in days]}


def leetcode():
    query = '{matchedUser(username:"%s"){submitStatsGlobal{acSubmissionNum{difficulty count}}}}' % USER
    raw = get("https://leetcode.com/graphql", json.dumps({"query": query}).encode(),
              {"Content-Type": "application/json", "Referer": "https://leetcode.com"})
    n = {x["difficulty"]: int(x["count"]) for x in json.loads(raw)["data"]["matchedUser"]["submitStatsGlobal"]["acSubmissionNum"]}
    return {"solved": n["All"], "easy": n["Easy"], "medium": n["Medium"], "hard": n["Hard"]}


def cf_api(method, **params):
    """Call the Codeforces API, signed when CF_API_KEY and CF_API_SECRET are set.

    A signed call also returns submissions in private groups and mashups, which the
    public API leaves out (they still count towards the profile's solved number).
    """
    key, secret = os.environ.get("CF_API_KEY"), os.environ.get("CF_API_SECRET")
    if key and secret:
        params.update(apiKey=key, time=int(time.time()))
        query = urllib.parse.urlencode(sorted((k, str(v)) for k, v in params.items()))
        rand = "".join(secrets.choice(string.digits) for _ in range(6))
        sig = hashlib.sha512(f"{rand}/{method}?{query}#{secret}".encode()).hexdigest()
        query += f"&apiSig={rand}{sig}"
    else:
        query = urllib.parse.urlencode(params)
    return json.loads(get(f"https://codeforces.com/api/{method}?{query}"))["result"]


def codeforces():
    runs = cf_api("user.status", handle=USER)
    # Key by contest and name: a problem in a private mashup has no contestId of its own to dedupe on.
    solved = {(r["problem"].get("contestId"), r["problem"]["index"], r["problem"]["name"]) for r in runs if r.get("verdict") == "OK"}
    rated = cf_api("user.rating", handle=USER)
    return {"solved": len(solved), "ratings": [int(r["newRating"]) for r in rated]}


def codechef():
    page = get(f"https://www.codechef.com/users/{USER}")
    solved = int(re.search(r"Total Problems Solved:\s*(\d+)", page)[1])
    rated = json.JSONDecoder().raw_decode(page, page.index('"date_versus_rating":') + len('"date_versus_rating":'))[0]["all"]
    return {"solved": solved, "ratings": [int(r["rating"]) for r in rated]}


def bars(values):
    top = max(values)
    cells = "".join(f'<li><i style="--v:{v / top:.3f}"></i><span>{v}</span></li>' for v in values)
    return f'<ol class="climb" aria-label="Rating after each rated contest">{cells}</ol>'


def row(name, url, n, what, detail, chart):
    return f"""        <article class="judge">
          <h4><a class="link" href="{url}" target="_blank" rel="me noopener">{name}</a></h4>
          <p class="judge__n"><b>{n:,}</b> <span>{what}</span></p>
          <div class="judge__chart">
            {chart}
            <p class="data">{detail}</p>
          </div>
        </article>"""


def times(n):
    return f"{n} rated contest{'' if n == 1 else 's'}"


def render(d):
    g, lc, cf, cc = d["github"], d["leetcode"], d["codeforces"], d["codechef"]
    active = sum(1 for n in g["days"] if n)
    total = lc["solved"] + cf["solved"] + cc["solved"]
    split = "".join(f'<li style="--w:{lc[k]}"><i></i><span><b>{lc[k]}</b> {k}</span></li>' for k in ("easy", "medium", "hard"))
    judges = "\n".join([
        row("LeetCode", f"https://leetcode.com/u/{USER}/", lc["solved"], "problems solved", "By difficulty.",
            f'<ul class="split" aria-label="Problems solved by difficulty">{split}</ul>'),
        row("Codeforces", f"https://codeforces.com/profile/{USER}", cf["solved"], "problems solved",
            f"Rating after each of {times(len(cf['ratings']))}.", bars(cf["ratings"])),
        row("CodeChef", f"https://www.codechef.com/users/{USER}", cc["solved"], "problems solved",
            f"Rating after each of {times(len(cc['ratings']))}.", bars(cc["ratings"])),
    ])
    oldest = datetime.date.fromisoformat(min(v["counted"] for v in d.values()))
    # JSON holds only numbers and ISO dates, so it is safe to inline.
    return f"""
      <div class="git">
        <p class="git__n"><b>{g['total']:,}</b> <span>GitHub contributions in the last year, across public and private repositories, on {active} different days.</span></p>
        <a class="link" href="https://github.com/{USER}" target="_blank" rel="me noopener">View GitHub</a>
      </div>
      <figure class="year" hidden>
        <div class="year__plot" role="img" aria-label="Contribution calendar with one lane per weekday: {g['total']:,} contributions on {active} days."></div>
        <figcaption class="data"><span data-year-out>Each block is a day. Brighter means more contributions.</span></figcaption>
      </figure>

      <h3 class="judges__title">{total:,} problems solved on three judges</h3>
      <div class="judges">
{judges}
      </div>
      <p class="data activity__date">Counted from public profiles on <time datetime="{oldest.isoformat()}">{oldest.day} {oldest:%B %Y}</time>.</p>
      <script type="application/json" id="activity-data">{json.dumps(d, separators=(",", ":"))}</script>
      """


def main():
    page = PAGE.read_text(encoding="utf-8")
    old = re.search(r'id="activity-data">(.*?)</script>', page, re.S)
    data = json.loads(old[1]) if old else {}
    failed = []
    for source in (github, leetcode, codeforces, codechef):
        name = source.__name__
        try:
            fresh = source()
            assert fresh.get("solved", 1) > 0 and fresh.get("ratings", [1])
            data[name] = {**fresh, "counted": TODAY}
        except Exception as err:  # keep the last good numbers
            failed.append(name)
            print(f"{name}: kept previous numbers ({type(err).__name__}: {err})", file=sys.stderr)
    missing = [n for n in ("github", "leetcode", "codeforces", "codechef") if n not in data]
    if missing:
        sys.exit(f"No numbers yet for: {', '.join(missing)}. Nothing was written.")
    page, n = re.subn(r"(<!-- stats:start -->).*?(<!-- stats:end -->)", lambda m: m[1] + render(data) + m[2], page, flags=re.S)
    if n != 1:
        sys.exit("Could not find the stats markers in index.html. Nothing was written.")
    PAGE.write_text(page, encoding="utf-8")
    print("Updated:", ", ".join(n for n in data if n not in failed) or "nothing")


main()
