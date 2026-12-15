# Mobile weekly calendar — 2026-12-15

The shared public schedule used compressed desktop cards; Creator directory pages overrode the generic breakpoint with four particularly narrow columns. The narrow weekly view now uses seven date tiles with today and show markers, then full-width programmed days. An empty week displays one message, not seven placeholders. The ribbon is informational; week navigation, calendar/list switch, channel links and existing calendar exports stay interactive. The container-width breakpoint (560 px) also applies inside Visual Editor previews and narrow desktop columns. Wide calendar layout is unchanged.

Scope: Creator and SANCI authored public pages, the Visual Editor canvas and private page previews, the fixed SANCI schedule (keeps its existing selectable day strip), and the shared Admin calendar (each date retains its Add button; scheduled events get full width). No event, permission, tenant data, timezone, publication or migration changes.

References: [CohhCarnage on Twitch](https://www.twitch.tv/cohhcarnage/schedule) separates week navigation and day context; [TheVR's schedule](https://thevr.hu/menetrend/) uses a dedicated destination and avoids coupling navigation to the schedule interaction. The mobile design follows the existing SANCI day-strip pattern rather than copying outside branding.

Local verification: targeted schedule, cache identity, fixed-shell, shared Admin and public Chromium regressions; 320/390/540 px populated public week, empty week, week navigation and return focus, seven visible desktop dates, 44 px Admin date actions. Source hash crosswalk retained the canonical 396 entries. Installation cache was isolated. No production deployment is asserted by this note.
