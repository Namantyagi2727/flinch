# Feed filler clips — SUPERSEDED

> **Not part of the build any more.** Under `docs/SPEC-FINAL.md` a tester watches the four
> generated formats in random order, with no filler videos around them. Kept only for the
> record of what the stock URLs do, which is still useful if anything ever fetches a remote
> clip server-side.


The viewer sees one cut of our ad among ordinary filler videos, so the feed behaves like a
short-video app and the ad is not the only thing on screen. Fillers are never our ad and are
never counted in any result.

## Candidates (vertical 9:16, free for commercial use, no attribution required)
| # | What it is | Direct URL | Source page | Stated length |
|---|---|---|---|---|
| 1 | Colourful pinwheel, sky, no people | `https://cdn.coverr.co/videos/coverr-vertical-colorful-pinwheel-6296/1080p.mp4` | https://coverr.co/videos/vertical-colorful-pinwheel-ikp9iogmwk | 10.1s |
| 2 | Girl at an outdoor cafe | `https://cdn.coverr.co/videos/coverr-a-girl-spends-time-at-an-outdoor-caf-1287/1080p.mp4` | https://coverr.co/videos/a-girl-spends-time-at-an-outdoor-cafe-rc6nfdyjsf | 23.2s |
| 3 | Orange cat crossing a street, slow motion | `https://videos.pexels.com/video-files/15386749/15386749-hd_1080_1920_60fps.mp4` | https://www.pexels.com/video/an-orange-cat-crossing-the-street-in-slow-motion-15386749/ | 0:14 |

Licences as stated by each site: Coverr — "Free Commercial Rights", no attribution required.
Pexels — "All photos and videos on Pexels are free to use", "Attribution is not required."

## Checked live, 13:35
All three return real video to a browser. One trap:

| # | Plain request, no browser headers | Browser-style request (UA + Range) |
|---|---|---|
| 1, 2 (Coverr) | **200 `text/html`, 0 bytes — a bot wall, not the video** | 206 `video/mp4` ✅ |
| 3 (Pexels) | 200 `video/mp4`, 9.9 MB ✅ | ✅ |

So the Coverr clips play fine in the viewer's `<video>` tag, because a browser sends a
browser user agent and a range request. **Anything fetching them server-side — a Base44
function, the render worker, a download script — gets HTML instead of video, with a 200
status that looks like success.** If the feed ever starts dropping those two clips, this is
why. Pexels has no such filter.

## Hot-linking vs self-hosting
These URLs work as a stopgap so the feed is not empty. **For the demo they should be
self-hosted**: downloaded once, trimmed to 6–8 seconds, and uploaded to Base44 so the feed
does not depend on someone else's CDN on venue wifi, and so a clip cannot change under us.
Neither site's licence requires attribution; neither explicitly permits hot-linking.

Trim command once the files are local:

```powershell
node render/shots.mjs <downloaded.mp4> assets/fillers 0-7
```

## Better, if there is time
Shoot three filler clips on a phone at the venue: rights-clean, genuinely "built on the day",
and they look like what a real feed holds. Ten minutes of shooting covers it.
