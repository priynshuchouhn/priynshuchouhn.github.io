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
| Contact | The visitor's own session as a trace. Nothing is stored or sent |

## Files

```
index.html              content, metadata, structured data
css/style.css           numbered sections, tokens at the top
js/main.js              one function per feature, booted from start()
assets/resume.pdf       the file behind every "Download resume" link
assets/images/og.png    social preview, 1200 x 630
assets/icons/           favicon
```

## Edit before launch

Search `index.html` for `EDIT:`.

1. **Deployed URL**: add a canonical link and `og:url`, and make the two `og.png` URLs absolute.
2. **Campus Rank technologies**: the resume lists none, so the line is hidden.
3. **Certifications**: none on the resume, so the list is hidden.

Colors and type are the tokens in `:root`. Timeline bars read `data-from` and `data-to`
(`YYYY-MM`, or `now`). Stack evidence lines are the `data-ran` attributes.

## Behavior

- **Reduced motion**: no preloader, pinning or scrubbing. All content is static and complete.
- **Touch and under 900px**: native scrolling, vertical stack, no custom cursor.
- **GSAP blocked or no JavaScript**: the page still renders and reads in full.
