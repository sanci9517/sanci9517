# Creator calendar day picker — 2026-12-15

Reference: SANCI's public `/adasrend/` has seven interactive days, one selected day, a detail panel below, and a separate weekly list. Mobile tiles keep their day/date and event indicator; desktop tiles also preview a title. Creator public and private preview renderers now follow that interaction in Naptár mode, without changing the saved initial view, themes or published schedule records. The fixed SANCI calendar itself stays unchanged.

Choosing a day filters the already loaded week, never writes or fetches a new endpoint, and preserves focus. Left/Right and Home/End follow SANCI; Enter and touch use native buttons. Before any explicit choice, select the next published future event in the visible week, then today, then the first date. Switching back from Lista retains the selection; moving to another week chooses a new valid date. Empty days have their own explanation. No migrations, event writes or settings changes.

Chromium fixture uses the Creator snapshot path, scoped public schedule, mobile touch, keyboard focus, two events on separate days, empty-day selection, list round trip, and week changes. Checked 320/390/540/1280 px. Scope and publication behavior remain covered by existing tests. No production deployment is asserted by this note.
