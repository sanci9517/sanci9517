import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const root=new URL("../",import.meta.url);
const read=p=>readFileSync(new URL(p,root),"utf8");
test("admin site library is mounted outside the visual editor",()=>{const html=read("public/admin-pages.html");assert.match(html,/id="site-library-dialog"/);assert.match(html,/admin-site-library\.js/);assert.doesNotMatch(read("public/editor-v2/index.html"),/admin-site-library\.js/);new vm.Script(read("public/assets/admin-site-library.js"));});
test("navigation writes preserve revision and context guards and distinct publish",()=>{const ui=read("public/assets/admin-site-library.js"),api=read("src/routes/admin/navigation.ts");assert.match(ui,/expectedRevision:revision/);assert.match(ui,/action:"publish"/);assert.match(ui,/NAVIGATION|navigation/);assert.match(api,/body\.expectedOwnerId !== user\.id/);assert.match(api,/body\.expectedSiteId !== siteId/);assert.match(api,/row\.revision !== expectedRevision/);assert.match(ui,/Közzététel megerősítése/);});
test("template mutations reuse scoped backend and no injected markup",()=>{const ui=read("public/assets/admin-site-library.js");assert.match(ui,/expectedRevision:row\.revision/);assert.match(ui,/\/api\/admin\/editor-templates/);assert.doesNotMatch(ui,/innerHTML|outerHTML|insertAdjacentHTML/);});

test("V3 action form is compact, titled, keyboard-focused and returns to list without discarding the draft",()=>{
  const ui=read("public/assets/admin-site-library.js"), css=read("public/assets/admin-site-library.css"), html=read("public/admin-pages.html");
  assert.match(ui,/setView\("form",item\?"Menüpont szerkesztése":"Új menüpont"\)/);
  assert.match(ui,/body\.replaceChildren\(form\);label\.focus\(\)/);
  assert.match(ui,/if\(dialog\.dataset\.libraryView==="form"\)\{render\(\);return\}if\(dirty\)/);
  assert.match(ui,/submit\.className="admin-dialog-primary site-library-primary"/);
  assert.match(css,/dialog\.site-library-dialog\[data-library-view="form"\][\s\S]*?width:min\(590px,/);
  assert.match(css,/\.site-library-primary\s*\{width:100%/);
  assert.match(html,/id="site-library-close" aria-label="Bezárás">×<\/button>/);
  assert.match(html,/admin-site-library\.js\?v=3-v3-dialog/);
});
