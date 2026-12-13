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
  assert.match(ui,/if\(dialog\.dataset\.libraryView==="form"\)\{cancelForm\(\);[\s\S]*?return\}if\(dirty\)/);
  assert.match(ui,/submit\.className="admin-dialog-primary site-library-primary"/);
  assert.match(css,/dialog\.site-library-dialog\[data-library-view="form"\][\s\S]*?width:min\(590px,/);
  assert.match(css,/\.site-library-primary\s*\{width:100%/);
  assert.match(html,/id="site-library-close" aria-label="Bezárás">×<\/button>/);
  assert.match(html,/admin-site-library\.js\?v=7-v3-preview/);
});

test("V3 lists have dedicated URLs while action forms use the existing dialog and authorization",()=>{
  const html=read("public/admin-pages.html"),ui=read("public/assets/admin-site-library.js"),shell=read("public/admin-shell.js"),home=read("public/admin-home.html"),catalog=read("public/admin-pages-catalog.js"),css=read("public/assets/admin-site-library.css");
  assert.match(html,/id="site-library-workspace"[\s\S]*?id="site-library-inline"/);
  for(const name of ["navigation","templates","releases"]){
    assert.ok(shell.includes("/admin/pages?workspace="+name));
    assert.ok(home.includes("/admin/pages?workspace="+name));
  }
  assert.match(ui,/dialogHost\.append\(status,body\)/);
  assert.match(ui,/listHost\.append\(status,body\)/);
  assert.match(ui,/beforeunload/);
  assert.match(catalog,/if\(\["navigation","templates"\]\.includes\(workspace\)\)return/);
  assert.match(css,/#site-library-workspace\[hidden\]/);
  new vm.Script(catalog);new vm.Script(shell);
});

test("V3 semantic menu and template tables retain guarded action paths",()=>{
 const ui=read("public/assets/admin-site-library.js");
 assert.match(ui,/catalogTable\("Menüpontok",\["Felirat","Hely","Cél","Láthatóság","Műveletek"\]\)/);
 assert.match(ui,/catalogTable\("Sablonkönyvtár",\["Sablon neve","Kategória","Hozzáférés","Verzió","Műveletek"\]\)/);
 assert.match(ui,/th\.scope="col"/);
 assert.match(ui,/actionMenu\(navControls\(/);
 assert.match(ui,/actionMenu\(templateControls\(row\),row\.name\)/);
 assert.match(ui,/expectedRevision:revision/);
 assert.match(ui,/expectedRevision:row\.revision/);
});
test("Release pending filter contains new drafts and changed published pages, not current or archived pages",()=>{
 const catalog=read("public/admin-pages-catalog.js");
 const state=catalog.match(/const state = row => [^\n]+/)[0];
 const filter=catalog.match(/const matchesScope=[^\n]+/)[0];
 const matches=new Function("releases",state+"\n"+filter+"\nreturn matchesScope;")(true);
 assert.equal(matches({isPublished:false},"pending"),true);
 assert.equal(matches({isPublished:true,hasUnpublishedChanges:true},"pending"),true);
 assert.equal(matches({isPublished:true,hasUnpublishedChanges:false},"pending"),false);
 assert.equal(matches({isPublished:false,archivedAt:"2026-12-12"},"pending"),false);
 assert.match(catalog,/scope\.value="pending"/);
 assert.match(catalog,/pages\.filter\(row=>matchesScope\(row,key\)\)/);
});
