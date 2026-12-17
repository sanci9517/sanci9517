# D-06 X-ray evidence — stable ID mapping correction

## Correction

The 2026-12-09 measured-gap and stacking-context evidence files use the label `EDT-037` for X-ray diagnostics. That label does not match the canonical feature catalog: chapter 24 of `docs/creator-master/part-01-of-12.md` defines `EDT-037` as **Keyboard-accessible canvas alternatives**. The D-06 X-ray diagnostic slice therefore does not establish evidence for `EDT-037`.

The source and exact-release verification for X-ray remains valid as a scoped D-06 implementation slice, documented in [the live-source X-ray evidence](editor-d06-xray-diagnostics-live-2026-12-17.md). It is not assigned a stable feature ID by this correction. `EDT-037` is canonically keyboard-accessible canvas alternatives; a subsequent integrated tenant workflow provides partial automated evidence for keyboard selection, movement, Save/reload, and separate Publish in [the keyboard canvas evidence](editor-d06-keyboard-canvas-tenant-lifecycle-2026-12-17.md). A focused regression now also checks keyboard Pan at mobile and desktop widths [keyboard Pan evidence](editor-d06-keyboard-pan-2026-12-17.md). The register therefore records `PARTIAL`; the complete keyboard contract and full Editor acceptance remain open.

The historical evidence files remain unmodified. This note prevents their old label from being interpreted as current ID-level acceptance.
