/* Shared, self-contained icon set. Unicode glyphs avoid third-party asset and font dependencies. */
export const ICON_CHOICES=Object.freeze([
 {id:'star',label:'Csillag',category:'Kiemelés',glyph:'★'},
 {id:'heart',label:'Szív',category:'Kiemelés',glyph:'♥'},
 {id:'check',label:'Pipa',category:'Kiemelés',glyph:'✓'},
 {id:'bolt',label:'Villám',category:'Kiemelés',glyph:'⚡'},
 {id:'sparkles',label:'Ragyogás',category:'Kiemelés',glyph:'✦'},
 {id:'trophy',label:'Trófea',category:'Kiemelés',glyph:'🏆'},
 {id:'play',label:'Lejátszás',category:'Média',glyph:'▶'},
 {id:'video',label:'Videó',category:'Média',glyph:'▣'},
 {id:'music',label:'Zene',category:'Média',glyph:'♫'},
 {id:'camera',label:'Kamera',category:'Média',glyph:'📷'},
 {id:'calendar',label:'Naptár',category:'Kapcsolat',glyph:'▦'},
 {id:'chat',label:'Üzenet',category:'Kapcsolat',glyph:'☏'},
 {id:'mail',label:'E-mail',category:'Kapcsolat',glyph:'✉'},
 {id:'link',label:'Hivatkozás',category:'Kapcsolat',glyph:'↗'},
 {id:'globe',label:'Webhely',category:'Kapcsolat',glyph:'◎'},
 {id:'user',label:'Alkotó',category:'Kapcsolat',glyph:'●'},
 {id:'arrow',label:'Nyíl',category:'Felület',glyph:'➜'},
 {id:'menu',label:'Menü',category:'Felület',glyph:'☰'},
 {id:'settings',label:'Beállítások',category:'Felület',glyph:'⚙'},
 {id:'search',label:'Keresés',category:'Felület',glyph:'⌕'},
 {id:'download',label:'Letöltés',category:'Felület',glyph:'↓'},
 {id:'upload',label:'Feltöltés',category:'Felület',glyph:'↑'},
 {id:'location',label:'Helyszín',category:'Felület',glyph:'⌖'},
 {id:'clock',label:'Idő',category:'Felület',glyph:'◷'}
]);
export const iconById=id=>ICON_CHOICES.find(icon=>icon.id===id)||ICON_CHOICES[0];
export const isSupportedIcon=id=>ICON_CHOICES.some(icon=>icon.id===id);
