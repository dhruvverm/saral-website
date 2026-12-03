# SEO

## What the build does

Every route is prerendered to a real HTML file by `scripts/prerender.mjs`,
so a crawler receives the finished page: markup, its own `<title>` and
description, a canonical URL, Open Graph and Twitter tags, and its
structured data. Before this, all ~100 URLs served one empty shell with
one generic title.

The metadata is never restated in the build script. Each page declares it
through `useSeo()`, and `src/utils/seo.js` hands those exact options to
the prerenderer during the server render, so the static tags and the
runtime tags cannot drift apart. Add a page, and its SEO comes with it.

Structured data currently emitted:

| Page | Schema |
| --- | --- |
| Home | `EducationalOrganization` (name, legal name, logo, founding date) |
| Destination pages | `FAQPage`, `BreadcrumbList` |
| Blog posts | `Article`, `BreadcrumbList` |
| Everything else | `BreadcrumbList` |

`sitemap.xml` and `robots.txt` are generated from the same data the router
reads, so they cannot list a page that does not exist.

## Checks worth re-running after content changes

```bash
npm run build
```

The build fails if any route cannot be prerendered. Beyond that, the
things that went wrong once and are worth re-checking: one `<h1>` per
page, no duplicate titles, descriptions between 60 and 165 characters,
and no internal link pointing at a page that is not built.

## What is deliberately not indexed

- The three legal pages, until `lastReviewed` is set in `src/data/legal.js`
- `/success-stories`, until there is at least one story with consent on file

Both still render and are still prerendered — they return 200 with a
`noindex` directive rather than 404.

## What the code cannot do

Ranking is mostly decided off the site. In rough order of impact for a
consultancy:

1. **Google Business Profile.** For "study abroad consultant near me" and
   every city-qualified search, the map pack outranks everything. It needs
   a verified address, phone and opening hours. Nothing on this site can
   substitute for it.
2. **Contact details.** Phone, email and address are still placeholders in
   `src/config/brand.js`. They are also what `LocalBusiness` structured
   data needs; without them the site cannot describe itself as a business
   with a location.
3. **Search Console.** Verify the domain, submit
   `https://saralstudysolutions.com/sitemap.xml`, and read the coverage
   report. A `google-site-verification` TXT record already exists on the
   domain.
4. **A Facebook page username.** The profile is linked from a
   `/people/…/pfbid…/` URL, which is what the supplied share link
   resolved to. Facebook rotates those identifiers, so set a username
   on the page (`facebook.com/yourname`) and the link in
   `src/config/brand.js` can become short and permanent. The same URL
   is published as a `sameAs` entry in the structured data, which is
   how a search engine ties the site and the profiles to one entity.
5. **Backlinks.** Other sites linking here. Slow, and the hardest part.
6. **Published content on a schedule.** The nine articles are a start, not
   a library. Pages answering the questions students actually type will
   outrank pages that do not exist.
7. **Real reviews**, which feed both the map pack and conversion.

## An honest note on "rank number one"

No one can promise that, and anyone who does is selling something. What
is in your control is a site that is technically faultless, fast,
correctly described to crawlers, and genuinely useful to read — which is
the state it is in now. The rest is time, reviews, links and content.
