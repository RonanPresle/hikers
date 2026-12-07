# Strava activity links

Research for issue #170 (child of map #167). Throwaway note; never merged.

**Question:** Which URL formats can a Strava activity link take? Can an activity
id be reliably pulled out of each and checked without calling the Strava API?
Should we store the id or the URL?

**Context:** a user pastes a Strava link onto a Hike. This slice has no Strava API
integration.

## Answer in short

- There are two link shapes a user will realistically paste:
  1. **Web:** `https://www.strava.com/activities/<id>` (sometimes with a trailing
     sub-page or query string).
  2. **App share link:** `https://strava.app.link/<code>`, an opaque Branch.io
     short link. The id is **not** in it. Getting the id means making an HTTP
     request to Branch, which follows a redirect to the web URL.
- The id can be pulled out of the web form with a strict regex, with no network
  call. That checks the **format** only. Without the API, nothing can tell
  "exists but private" apart from "does not exist" (see below).
- **Recommendation:** store the canonical activity id (as a string) and rebuild
  the link as `https://www.strava.com/activities/<id>`. Accept web URLs in this
  slice. For `strava.app.link` links, either resolve them on the server once at
  save time (one GET, no API) or reject them with a hint that tells the user to
  copy the web URL. Never store the raw pasted URL, because it carries tracking
  parameters and a `share_sig` token.

## Sources and confidence

| Claim | Source | Confidence |
|---|---|---|
| Web activity links are the URL of the activity page, copied from the browser | Strava Support, [How to get and share links from Strava](https://support.strava.com/en-us/articles/15401717-how-to-get-and-share-links-from-strava) | High (first party), but the article gives no URL pattern |
| App activity links come from the share icon, which appears only on your **own** activities with privacy set to Followers or Everyone | Same article | High |
| The activity id is a `Long`; the API path is `/activities/{id}`; sample responses also carry `id_str` | Strava API v3 [reference](https://developers.strava.com/docs/reference/) (`getActivityById`, sample `"id": 12345678987654321, "id_str": "12345678987654321"`) | High |
| `strava.app.link` is a Branch.io domain; short links use a generated shortcode unless an alias is set | Branch, [Creating a deep link](https://help.branch.io/using-branch/docs/creating-a-deep-link) | High for Branch; Strava's use of Branch is inferred from the domain and the `_branch_*` redirect parameters |
| Old embed form `/activities/<id>/embed/<token>` is legacy; the current form is `https://strava-embeds.com/activity/<id>` | Strava Support, [embed article](https://support.strava.com/en-us/articles/15402053) | High |
| Automated access to or collection of data from the Services by robots or screen scraping is forbidden | Strava [Terms of Service](https://www.strava.com/legal/terms), section 19 | High |
| Redirect and status behaviour below | Observed with `curl` on 2026-12-07 (logged out) | Medium: observed, not documented, may change |

Strava does not publish a spec of its URL formats. Every pattern below comes
from the support pages plus direct observation.

## URL formats

### 1. Web activity URL (canonical)

```
https://www.strava.com/activities/11894179591
```

Observed variants that point to the same activity (curl, 2026-12-07):

| Input | Result |
|---|---|
| `https://strava.com/activities/<id>` | 301 to `https://www.strava.com/activities/<id>` |
| `http://www.strava.com/activities/<id>` | 301 to https |
| `https://www.strava.com/activities/<id>/` | 301 to the URL without the trailing slash |
| `https://m.strava.com/activities/<id>` | 200 (legacy mobile host still served) |
| `.../activities/<id>/overview`, `/analysis`, `/segments/<effortId>`, `/export_gpx` | sub-pages of the same activity (some need login) |
| `...?utm_source=ios_share&utm_medium=social&share_sig=...` | 200; query is tracking plus a share signature |
| `.../activities/011894179591` (leading zero) | 200; Strava is lenient, so normalise by stripping leading zeros |

The page's `<link rel="canonical">` and `og:url` are both
`https://www.strava.com/activities/<id>`, with no query string. That supports
rebuilding the URL from the id.

### 2. App share link (Branch short link)

```
https://strava.app.link/KFpJNkgulLb
```

- An opaque shortcode. **No id inside**, so the id can't be pulled out offline.
- With a browser User-Agent, `GET` returns `307` with
  `Location: https://www.strava.com/activities/11894179591?utm_source=ios_share&utm_medium=social&share_sig=…&_branch_match_id=…&_branch_referrer=…`.
  With a non-browser User-Agent it returns a 200 HTML page that embeds the same
  target URL.
- Branch's alternate forms also resolve the same way:
  `strava-alternate.app.link/<code>` and `strava.app.link/e/<code>` (web-only).
- An unknown code (`strava.app.link/doesnotexist123`) also "works": it redirects
  to `https://www.strava.com/register/free`. So a bad code shows up only after
  resolving it, when the target turns out not to be an activity URL.
- Branch links can point at anything: routes, segments, clubs, profiles. Only
  the resolved target tells you it is an activity.
- The `share_sig` parameter is undocumented. It may grant access to a
  Followers-only activity for someone holding the link. Not confirmed.

### 3. Embeds (not something users paste, but worth recognising)

- Legacy: `https://www.strava.com/activities/<id>/embed/<token>`
- Current: `https://strava-embeds.com/activity/<id>`

Both contain the id. Accepting them is cheap, but this is optional.

### Not activity links (reject)

`/routes/<id>`, `/segments/<id>`, `/athletes/<id>`, `/clubs/<id>`. Each has
its own id space. `/athletes/<a>/activities/<id>` returns 404 and is not a
valid form.

## Pulling out and checking the id without the API

Offline (format only), after `new URL(input)`:

- protocol `http:` or `https:`
- host is one of `strava.com`, `www.strava.com`, `m.strava.com`
  (optionally `strava-embeds.com` with path `/activity/<id>`)
- path matches `^/activities/(\d{1,20})(?:/.*)?$`
- strip leading zeros; reject an empty result or `0`
- ignore the query string and fragment

What this can't do without the API:

- **Existence and visibility.** Logged out, a public ("Everyone") activity
  returns 200. A nonexistent id (`/activities/1`, `/activities/99999999999999`)
  and a non-public one both return `307` to `/register/free`. So even an HTTP
  probe can't tell "private" from "missing". Probing also falls under the ToS
  ban on automated access (section 19), and `robots.txt` disallows several
  `/activities/*/…` sub-paths. **Recommendation: do no existence check in this
  slice.**
- **Ownership.** Nothing in the URL ties the activity to the pasting user.

Id size: the API types it as `Long` and also returns `id_str`. Current ids are
about 11 digits (2024 example: `11894179591`), well under
`Number.MAX_SAFE_INTEGER` (16 digits). The API's own sample uses a 17-digit id,
and that would lose precision as a JS number. **Keep the id as a string** (or a
bigint column), never a JS `number`.

## What to store

Store the **normalised activity id as a string**, for these reasons:

- It is the stable key. A later API slice calls `GET /activities/{id}`
  directly.
- The canonical URL can always be rebuilt from it
  (`https://www.strava.com/activities/<id>`), and that is also the right
  "View on Strava" target under the
  [brand guidelines](https://developers.strava.com/guidelines/).
- The pasted URL is noisy and partly sensitive: `utm_*`, `_branch_*` and an
  opaque `share_sig` whose meaning is unconfirmed. Branch short links can also
  break if Strava changes its link domain. Branch documents that changing the
  domain breaks existing short links.
- It makes it easy to deduplicate the same activity pasted in different forms.

Optional: if `share_sig` turns out to matter for viewing Followers-only
activities, the raw resolved URL could be kept alongside the id. Unconfirmed, so
not recommended for now.

## Handling `strava.app.link` in this slice

Options, from simplest to most capable:

1. **Reject with guidance.** Show "Open the activity on strava.com and copy that
   URL". No network. This is a UX cost for mobile users, because the app's share
   sheet gives only the short link.
2. **Resolve on the server at save time.** One `GET` to `strava.app.link` with
   redirects off, read `Location`, then run the offline parser on it. This is
   not the Strava API and touches Branch, not strava.com. Keep in mind: it needs
   a browser-like User-Agent to get a clean 307 (otherwise parse the HTML), it
   is undocumented behaviour, and it needs a timeout and an allowlist of hosts
   (`strava.app.link`, `strava-alternate.app.link`) to avoid SSRF.
3. Defer to the API slice.

Pick option 1 or 2 as a product decision. Option 2 is small and covers what
mobile users will usually paste.

## Unconfirmed / open

- Strava publishes no list of activity URL formats; the variants above are
  observed only.
- What `share_sig` means, and whether it grants access to non-public
  activities.
- Whether Strava ever uses other share domains (for example a custom Branch
  domain). None were seen.
- Whether Android and iOS share sheets produce the same link shape. The sample
  link was `utm_source=ios_share`; no Android sample was checked.
