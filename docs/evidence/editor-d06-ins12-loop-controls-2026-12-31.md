# INS-12 audio playback controls: scoped Windows Chrome retest

## Source and scope

Aszi performed this targeted check at 21:17 CET in actual Windows Chrome against runtime anchor `e274848d` and private QA Editor revision `r62`. The QA page originally had no audio element. The existing palette alias `audio` resolved to exactly one `Audio Részleges` command, which inserted a temporary `QA-D06-rovid-hang.wav` test element.

## Observed result

- The Canvas `<audio>` element reached `readyState=4` with duration `1s`, no media error, autoplay disabled, native controls enabled, and playback paused.
- Inspector `Ismétlés` set the element's `loop` property to `true`.
- Native Play changed `paused` to `false` (`currentTime=0.023355`); native Pause changed it back to `true` (`currentTime=0.770961`).
- Turning off the Inspector controls option set `controls=false`; playback remained paused and no page errors appeared.
- Four Undo operations restored the exact original saved page. Search state reset and the original Layers state returned. Reload showed `r62`, 38 page options, the phone viewport at 390px, no audio element, no selection, and zero errors.

No Save, Publish, or page creation occurred. The observation establishes the scoped Canvas and native-control state transitions only; it does not claim that audible output was heard, that public playback works, or that the full INS-12 file-upload and persistence acceptance passed.

## Acceptance status

This targeted observation does not close INS-12. Its register status remains **BLOCKED** pending the separately required own-file upload and complete persistence/public-renderer checks. D-06 and the full Visual Editor remain **OPEN / NOT CERTIFIED**. No production data, Worker deployment, or cost was involved.
