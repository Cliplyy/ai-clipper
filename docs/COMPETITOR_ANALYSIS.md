# Competitor analysis: what customers get elsewhere, and what Cliply should do

Researched 2026-12-20 by Claude from public product pages, help centres and comparison articles (links at the end). Vendor comparison pages are marketing; claims marked accordingly. We copy **workflow patterns**, never code, artwork, wording or branding.

## The field in one table

| Product | Who it serves | How clips are found | Editing | Output and price signals |
|---|---|---|---|---|
| OpusClip | Podcasts, talking heads, marketers | Multimodal "ClipAnything", prompt search, 0–100 virality score per clip | Text + timeline editing, animated caption templates, AI reframe, brand templates | 9:16 / 1:1 / 16:9, scheduler to TikTok/YT/IG/LinkedIn/X; credit (minutes) plans |
| Eklipse | Gaming streamers (Twitch, Kick, YouTube) | Game-aware event detection; reviewers say it leans on kill events and misses non-kill moments | Vertical templates, AI memes, montage maker | Free tier 720p; premium 1080p (up to 1440p), no watermark, scheduler |
| StreamLadder | Streamers who want control | ClipGPT scans VODs, ~10 clips per stream, virality score | Layout editor that detects facecam and gameplay areas, captions, stickers, safe zones | Content publisher, iOS app; free editor, paid AI |
| Medal | PC/mobile gamers | Records locally; auto-clips game events, laughter, screaming, "clip that" voice command | Trim, text, slow-mo, crop to vertical, multitrack audio | Free, instant share links, no watermark |
| Powder | Gamers on Windows | On-device AI for game moments, emotion, transcripts | Montage templates | Shut down late 2024 (per Eklipse), leaving the on-device niche open |
| Ssemble, Vizard, Submagic, Klap | Mixed | Transcript-driven | "Game mode" facecam-on-top split (Ssemble), caption styling (Submagic) | Credit or hour based |

## What every successful tool converges on (the customer's expected flow)

1. **Bring a long recording**, then the tool finds clips by itself. Nobody makes the user press "analyse".
2. **A gallery of suggested clips**: thumbnail, title, length, a score and the reason. The user picks from results, not from a timeline.
3. **One click to a vertical layout** with facecam on top and gameplay below, chosen from **visual templates**, not a dropdown.
4. **Caption styles** as presets (bold outline, highlighted active word, boxed). Short-form viewers watch muted; captions are a core feature, not an add-on.
5. **Safe zones**: show where TikTok/Reels/Shorts UI covers the video so captions and facecam are not hidden.
6. **1080p export without watermark** is the paid tier elsewhere.
7. Publish/schedule to platforms (needs accounts and a backend: out of scope for the browser studio).

## Where Cliply can win

- **Privacy and cost**: everything runs on the device. No upload of multi-GB recordings, no minutes or credits to buy. Competitors charge per minute/hour analysed. This should be the headline.
- **Free 1080p**: rendering happens on the user's machine, so Cliply can offer what others paywall.
- **Honesty**: Cliply's signals (audio peaks, scene changes, spoken reactions) are estimates. Keep saying so; Eklipse reviewers complain about missed non-kill moments, and Cliply's audio and reaction signals catch exactly those.

## Gaps in Cliply today (customer view)

| Gap | Impact | Plan |
|---|---|---|
| Analysis only starts on click | First-run users see an empty list | Auto-start analysis after a video loads (do not move the cut) |
| Layout is a dropdown | Users don't know what "Facecam above gameplay" looks like | Visual layout cards, synced with the existing control |
| One caption look | Looks dated next to TikTok-style captions | Caption style presets with identical preview and export |
| No safe-zone guide | Captions/facecam hidden by platform UI | Toggle a TikTok/Reels/Shorts overlay in the 9:16 preview |
| Fixed 720p | Below what creators expect | Quality choice: 720p or 1080p |
| Suggestions are plain text rows | Hard to scan | Score badge and clearer cards |
| No publishing | Users download and upload manually | Later: needs OAuth + backend (Codex area) |
| No automatic facecam detection | Users draw the box | Later: face detection where the browser supports it |

## Status
Built on `feature/studio-redesign`: auto-analysis, layout cards, caption style presets, safe-zone guide, 1080p, score badges, privacy line. Not built yet: publishing, automatic facecam detection.

## Sources
- OpusClip product pages: https://www.opus.pro/home , https://opus.pro/ , https://opus.pro/home-page
- Eklipse premium and comparisons: https://eklipse.gg/?p=1830 , https://eklipse.gg/compare/eklipse-vs-streamladder/ , https://eklipse.gg/compare/eklipse-vs-vpe/
- Eklipse hands-on review: https://www.twoaveragegamers.com/eklipse-review-2026-hands-on-testing-for-streamers/
- StreamLadder: https://streamladder.com/alternative/capcut , https://streamladder.com/features/safe-zones , https://listicler.com/tools/streamladder
- Medal: https://medal.tv/learn/best-clipping-software , https://medal.tv/developer/reddit-landing-not-just-streamers , https://medal.tv/learn/clip-editor
- Powder: https://www.amd.com/en/ecosystem/isv/consumer-partners/powder.html , https://blog.eklipse.gg/tools/powder-gg-review-tsai.html
- Ssemble game mode: https://www.ssemble.com/blog/best-ai-clipping-tool-for-gaming-videos-2026
