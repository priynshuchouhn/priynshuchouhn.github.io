# Priyanshu Chouhan: portfolio

Plain HTML, CSS and JavaScript with GSAP 3.13 from cdnjs. There is no build step.

## Run it

```bash
python3 -m http.server 4173
```

Open http://localhost:4173. Any static host works (GitHub Pages, Netlify, Vercel, S3).

## Concept

The work on the resume is about waiting: latency, queues, real-time state. So the site
is a request moving through a system. Everything is drawn from one motif, the horizontal
lane, and display type narrows as waiting time falls.

| Section | Idea |
| --- | --- |
| Preloader | The counter narrows from 125% to 62% width as it reaches 100 |
| Hero | The name is drawn in lanes that carry traffic. Press and hold to send more |
| Experience | A trace timeline, to scale, showing the job and the degree overlapping |
| Stack | Horizontal scroll. Each tool says where it was used |
| Effiq | Before and after latency, replayed at true speed |
| Mentora | One problem separates into five steps |
| Campus Rank | A leaderboard you can climb (illustrative data, labelled as such) |
| Trading System, Paisuvo, Glitch9 Stream | A stack of lanes, one per stage, that fill in order |
| Design | HLD and LLD skills with their evidence, thirty design problems to build, then Launch day |
| Contact | The visitor's own session as a trace. Nothing is stored or sent |

## Files

```
index.html              content, metadata, structured data
css/style.css           numbered sections, tokens at the top
js/main.js              one function per feature, booted from start()
js/hld-problems.js      fifteen system design problems, as data
js/lld-problems.js      fifteen object design problems, as data
js/lld-code.js          the Java solution to each, shown once it is solved
js/analytics.js         Google Analytics and the consent question, same tag as the study guides
assets/resume.pdf       the file behind every "Download resume" link
assets/images/og.png    social preview, 1200 x 630
assets/icons/           favicon, touch icon
robots.txt, llms.txt    crawler access, plain-text summary for AI tools
.github/                daily refresh of the Activity section
tools/set_url.py        writes the public address everywhere it is needed
```

## Edit before launch

Search `index.html` for `EDIT:`.

1. **Deployed URL**: run `python3 tools/set_url.py https://your-address`. It writes the canonical link,
   `og:url`, image URLs, structured data, `sitemap.xml`, `robots.txt` and `llms.txt`. Run it again after content edits.
2. **Private repositories**: the Trading System and Paisuvo source links are hidden until those repositories are public.
3. **Certifications**: none on the resume, so the list is hidden.

Colors and type are the tokens in `:root`. Timeline bars read `data-from` and `data-to`
(`YYYY-MM`, or `now`). Stack evidence lines are the `data-ran` attributes.

Technology logos in `index.html` are from Simple Icons (CC0). The marks belong to their owners.

## Behavior

- **Reduced motion**: no preloader, pinning or scrubbing. All content is static and complete.
- **Touch and under 900px**: native scrolling, vertical stack, no custom cursor.
- **GSAP blocked or no JavaScript**: the page still renders and reads in full.

## Search and AI answers

- **Structured data**: ProfilePage, Person, WebSite, projects and FAQPage, in the head of `index.html`.
- **Quick answers**: visible text and the FAQPage block must say the same thing. Edit both, and `llms.txt`.
- **Do not upload** `COPY.md`, `README.md` or `tools/`. `robots.txt` asks crawlers to skip them but does not hide them.
- `robots.txt` and `llms.txt` only work at the root of a domain, so prefer a custom domain or a `username.github.io` site.

## Activity section

GitHub, LeetCode, Codeforces and CodeChef numbers are written into `index.html` by
`python3 .github/scripts/update_stats.py`, from public profiles. On GitHub, the
`stats.yml` workflow runs it daily. Codeforces solves in private groups and mashups only show up
when the `CF_API_KEY` and `CF_API_SECRET` repository secrets are set (create the key at
codeforces.com/settings/api). If a site cannot be read, its last numbers stay. Edit the markup
in the script, since anything between the `stats` markers is overwritten.
