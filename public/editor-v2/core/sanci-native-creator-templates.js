/* Native, editable Page Model templates for the SANCI creator/community pages.
 * Text and links follow the first-party public edition. The catalogue itself
 * performs no requests and never embeds raw HTML or scripts. Dynamic domains
 * remain responsible for real data, eligibility, participation and media.
 */
export function creatorTemplates({C,ASSET,TWITCH,YOUTUBE,TIKTOK,rail,flow,centered,card,mobilePad,h,p,micro,section,link,grid,innerCard,top,info}) {
 const wrap=(name,children,style={},responsive={})=>section(name,children,{...rail,...flow,...style},responsive);
 const responsiveCards=(name,items)=>grid(name,items,items.length===3?'repeat(3, minmax(0, 1fr))':'repeat(2, minmax(0, 1fr))','repeat(2, minmax(0, 1fr))');
 const actions=(name,children)=>section(name,children,{display:'flex',flexWrap:'wrap',gap:'10px',alignItems:'center'});
 const anchor=(spec,id)=>({...spec,accessibility:{...spec.accessibility,id}});
 const subtitle=(name,label,title)=>[micro(name+' · címke',label),h(name+' · cím',title,2)];
 const bodyCard=(name,title,copy)=>innerCard(name,[h(name+' · cím',title,3,{fontSize:'22px'}),p(name+' · leírás',copy)]);
 const nav=(name,items,current)=>wrap(name,[{type:'navbar',name,children:items.map(([id,text,url])=>link(text,url,id===current)),
  accessibility:{label:name},style:{display:'flex',flexWrap:'wrap',justifyContent:'center',gap:'8px'}}]);
 const communityLinks=[
  ['community','Közösség','/kozosseg/'],['game','Közös játék','/jatekter/'],
  ['giveaway','Nyereményjáték','/nyeremenyjatek/'],['loyalty','Hűség','/huseg/']
 ];
 const communityNav=current=>nav('Közösségi aloldalak',communityLinks,current);
 const faq=(questions,extra=[],description='')=>anchor(wrap('Gyakori kérdések',[
  ...subtitle('Gyakori kérdések','03 / A részletek','Gyakori kérdések'),
  ...(description?[p('Gyakori kérdések · bevezető',description)]:[]),
  {type:'accordion',name:'Lenyitható kérdések és válaszok',props:{ariaLabel:'Gyakori kérdések',singleOpen:false,openFirst:false,items:questions.map(([title,text])=>({title,text}))},
   style:{minWidth:'0',width:'100%',backgroundColor:C.card,color:C.white,borderRadius:'12px',padding:'12px'}},
  ...extra
 ],card,mobilePad),'kerdesek');
 const stageHero=(label,title,description,links,status)=>wrap(title,[
  grid('Nyitóblokk és állapot',[
   section('Nyitóblokk',[micro('Oldaljelölő',label),h('Főcím',title,1,{fontSize:'50px'},{tablet:{fontSize:'42px'},mobile:{fontSize:'38px'}}),
    p('Bevezető',description,{maxWidth:'650px'}),actions('Nyitóblokk hivatkozásai',links)],
    {...flow,justifyContent:'center',padding:'12px',minWidth:'0'}),
   status
  ],'minmax(0, 6fr) minmax(0, 4fr)','minmax(0, 1fr)')
 ],{...card,backgroundColor:C.ink,padding:'36px 24px'},{mobile:{padding:'18px'}});
 const steps=(title,entries)=>anchor(wrap('Útmutató',[
  ...subtitle('Útmutató','01 / Menet',title),
  responsiveCards('Lépések',entries.map(([heading,description],i)=>innerCard('Lépés '+(i+1),[
   micro('Lépés sorszáma',String(i+1).padStart(2,'0')),h('Lépés címe',heading,3,{fontSize:'22px'}),p('Lépés leírása',description)
  ])))
 ]),'lepesek');
 const ideas=(label,title,entries)=>anchor(wrap('Tudnivalók',[
  ...subtitle('Tudnivalók',label,title),
  responsiveCards('Tudnivalók kártyái',entries.map(([heading,description],i)=>bodyCard('Tudnivaló '+(i+1),heading,description)))
 ]),'otletek');
 // The state is owned by the public community projection. Author controls
 // are appearance-only; no round/entry/draw write can originate here.
 const currentParticipation=kind=>innerCard('Jelenlegi állapot',[
  {type:'communitystate',name:'Közösségi program · aktuális állapot',props:{programKind:kind,title:'Jelenlegi állapot',showCount:true,showDeadline:true,showRules:true,showWinner:kind==='giveaway'},style:{width:'100%',minWidth:'0'}},
  p('Állapot tájékoztató',kind==='game'?'A következő adás nem jelent automatikusan közös játékot. A chatparancsot csak a meghirdetett nézői körökben használhatod.':'Az induló játék saját feltételei ezen az oldalon jelennek meg.')
 ]);
 function twitch(){
  return [
   wrap('Twitch nyitóblokk',[
    micro('Márkafelirat','SANCI / Twitch'),
    h('Twitch főcíme','Adásban.',1,{fontSize:'68px',letterSpacing:'-0.045em'},{tablet:{fontSize:'56px'},mobile:{fontSize:'42px'}}),
    p('Twitch bevezető','Itt találod az élőt és a chatet. Ha épp nincs adás, nézd meg a kiemelt klipet vagy válassz egy korábbi streamet.',{maxWidth:'600px'}),
    actions('Twitch gyorshivatkozások',[link('Megnyitom: Twitch',TWITCH,true),link('Korábbi adások','#korabbi-adasok'),link('Összes Twitch-klip',TWITCH+'/clips')]),
    {type:'live',name:'Csatlakoztatott Twitch élő állapota',props:{channelLogin:'sanci9517',title:'Élő állapot',showLink:false,showStreamTitle:true,showCategory:true,showStartTime:true},style:{maxWidth:'620px',width:'100%',minWidth:'0'}}
   ],{...card,backgroundColor:C.ink,...centered,padding:'44px 24px'},{mobile:{padding:'24px 18px'}}),
   wrap('Élő adás és chat',[
    ...subtitle('Élő adás','A csatornán','Élő adás és chat'),
    p('Külső lejátszó és chat','A Twitch csak akkor töltődik be, ha kéred. Írni a chatbe Twitch-fiókkal tudsz.'),
    {type:'twitch',name:'Twitch élő lejátszó',props:{source:'sanci9517',title:'SANCI · Élő adás',playerRatio:'landscape'},style:{width:'100%',minWidth:'0'}},
    {type:'twitchchat',name:'Twitch chat · kattintásra',props:{channel:'sanci9517',title:'SANCI · Twitch chat'},style:{width:'100%',minWidth:'0'}},
    link('Megnyitom a Twitchen',TWITCH)
   ],card,mobilePad),
   anchor(wrap('Kiemelt klip',[
    ...subtitle('Kiemelt klip','SANCI válogatása','Kiemelt klip.'),
    grid('Kiemelt klip és leírás',[
     {type:'video',name:'A győztes pillanat',props:{assetId:'7541c4a3-5824-4bc7-9dde-01c7c3b9f2fc',poster:ASSET+'clip-victory.webp',controls:true,muted:false,loop:false,autoplay:false},
      accessibility:{label:'A győztes pillanat'},style:{width:'100%',minWidth:'0',borderRadius:'16px'}},
     innerCard('Klip adatai',[h('Klip címe','A kör vége',3,{fontSize:'25px'}),p('Klip adatai','Fortnite · 0:06'),
      link('Megnyitom a Twitch felületén',TWITCH+'/clip/PuzzledHappyBeanCeilingCat-HB0y02o5Tcs2fMWa',true)])
    ],'minmax(0, 7fr) minmax(0, 4fr)','minmax(0, 1fr)')
   ],card,mobilePad),'kiemelt-klip'),
   wrap('Friss klipek',[
    ...subtitle('Friss klipek','A Twitchről','Friss klipek'),
    {type:'twitchfeed',name:'Friss Twitch-klipek · adatforrás',props:{feedKind:'clips',title:'Legfrissebb klipek',limit:'3',showThumbnail:true,showDate:true,showDuration:true,showViews:false},style:{width:'100%',minWidth:'0'}}
   ],card,mobilePad),
   anchor(wrap('Korábbi adások',[
    ...subtitle('Korábbi adások','Visszanéző','Korábbi adások'),
    p('Archívum leírása','Itt találod a teljes adásokat, amíg visszanézhetők a Twitchen.'),
    {type:'twitchfeed',name:'Twitch VOD-archívum · adatforrás',props:{feedKind:'videos',title:'Twitch-archívum',limit:'6',showThumbnail:true,showDate:true,showDuration:true,showViews:true},style:{width:'100%',minWidth:'0'}},
    link('Megnézem a kiemelt klipet','#kiemelt-klip')
   ],card,mobilePad),'korabbi-adasok'),
   wrap('Korábbi válogatás',[link('Twitch: korábbi kiemelések','/p/twitch')])
  ];
 }
 function youtube(){
  const tabs=[
   ['Videók','Vágott videók a YouTube-csatornán.','videos'],
   ['Shorts','Rövid jelenetek a YouTube-on.','shorts'],
   ['Teljes adások','Teljes visszanézések a YouTube-csatornán.','streams']
  ];
  return [
   top('SANCI / YouTube','Vágva és egészben.','Ha csak pár perced van, ott vannak a rövid videók. Ha lemaradtál egy adásról, az egész streamet is visszanézheted a YouTube-on.'),
   wrap('YouTube tartalomformátumok',[
    {type:'tabs',name:'Videók, Shorts és teljes adások',props:{ariaLabel:'YouTube tartalomformátumok',tabActivation:'automatic',items:tabs.map(([title,text,path])=>({title,text,ctaLabel:'Megnyitom a YouTube-on',href:YOUTUBE+'/'+path,target:'_blank'}))},style:{width:'100%',minWidth:'0',backgroundColor:C.card,color:C.white,borderRadius:'12px',padding:'12px'}}
   ],{...card,...centered},mobilePad)
  ];
 }
 function tiktok(){
  return [
   wrap('TikTok nyitóblokk',[
    micro('Márkafelirat','SANCI / TikTok'),h('TikTok főcím','Egy gyors jelenet.',1,{fontSize:'55px'},{mobile:{fontSize:'38px'}}),
    p('TikTok bevezető','Rövid pillanatok az adásokból. Ha valamire még másnap is emlékszem, jó eséllyel abból lesz egy rövid videó.',{maxWidth:'650px'}),
    p('TikTok profilnév','@sanci9517twitch',{fontSize:'20px',color:C.white,fontWeight:'700'}),
    {type:'tiktok',name:'Hivatalos TikTok profil',props:{source:TIKTOK,title:'Megnézem a TikTok-profilt',newWindow:true},style:{maxWidth:'500px',width:'100%',minWidth:'0'}}
   ],{...card,...centered,backgroundColor:C.ink,padding:'44px 24px'},{mobile:{padding:'28px 18px'}})
  ];
 }
 function shows(){
  return [
   nav('Rólam és műsorok',[['about','Rólam','/rolam/'],['shows','Műsorok','/musorok/']],'shows'),
   top('Élő tartalmak · SANCI','Műsorok.','A játék címéből nem mindig derül ki, milyen lesz az este. Van, amikor csapatban játszunk, máskor tanulunk, vagy csak kipróbálunk valami újat.'),
   wrap('Műsorformátumok',[
    info('Többjátékos','Többjátékos','Csapatban jobb.','Közös körök, gyors döntések és néha egy elrontott terv. A cél, hogy a következő próbán jobban értsük egymást.',['Három mondat, ami duóban segít','/naplo/duo-jelzes/']),
    info('Gyakorlás','Gyakorlás','Tanulós este.','Egy új pakli, egy nehezebb pálya, vagy valami, amit tegnap még nem értettem. Itt annak is van helye, ha nem jön össze elsőre.',['A Hearthstone-jegyzethez','/naplo/hearthstone-elso-pakli/']),
    info('Indie és új játékok','Indie és új játékok','Első benyomás.','Belépek egy ismeretlen világba, és megnézem, megfog-e. Nem végigjátszást ígérek: az első estéről derül ki, akarok-e másodikat.',['Mit figyelek az első pályán?','/naplo/indie-elso-este/'])
   ]),
   wrap('Menetrendhez vezető blokk',[h('Mikor melyik?','Mikor melyik?',2),p('Adásrend bevezető','Ha egy ilyen estét meghirdetek, az időpontot és a játékot az Adásrendben találod.'),link('Megnézem az Adásrendet','/adasrend/',true)],{...card,...centered},mobilePad)
  ];
 }
 function community(){
  return [
   communityNav('community'),
   top('Közösség / SANCI','Jössz a körre?','Van, aki csak nézi az adást, más inkább beszáll egy körre. Itt megtalálod, melyikhez hol érdemes kezdeni.'),
   wrap('Közösségi programok',[
    ...subtitle('Közösségi programok','Közösségi programok','Amikor te is beszállnál.'),
    info('Közös játék','01','Közös játék','A nézői körök menete: mikor és hogyan szállhatsz be a Twitch chaten.',['Közös játék','/jatekter/']),
    info('Nyereményjáték','02','Nyereményjáték','Itt találod az induló játékot, annak szabályait és később az eredményt.',['Nyereményjáték','/nyeremenyjatek/']),
    info('Hűség','03','Hűség','Hol gyűlnek a Twitch-pontok, és mit kérhetnél értük egy adásban?',['Hűség','/huseg/'])
   ]),
   wrap('Discord szakasz',[
    p('Közösségi jel','KÖR.',{fontSize:'48px',fontWeight:'700',color:C.red}),micro('Discord címke','Discord'),
    h('Discord címe','Nem kell rögtön játszanod.',2),p('Discord bevezető','Nézz be, köszönj, vagy csak olvass. Ha közös játékra készülsz, az a meghirdetett időpontnál derül ki.'),
    {type:'discord',name:'SANCI Discord meghívó',props:{source:'https://discord.gg/RWBCYNMqy',title:'Belépek a Discordra',newWindow:true},style:{maxWidth:'500px',width:'100%',minWidth:'0'}}
   ],{...card,backgroundColor:C.ink,...centered},mobilePad),
   faq([
    ['Kell játszanom, hogy csatlakozzak?','Nem. Akkor is jöhetsz, ha csak olvasnál vagy beszélgetnél.'],
    ['Hogyan kereshetek társat egy körre?','Írd meg, mivel játszanál, mikor érsz rá, és hogy laza kört vagy gyakorlást keresel. Sokkal könnyebb így összeállni.'],
    ['Kinek írjak, ha nem működik a meghívó?','A Kapcsolat oldalon ott van a tartalék útvonal.']
   ],[link('Kapcsolat','/kapcsolat/')],'Akkor is benézhetsz, ha még senkit nem ismersz, vagy csak olvasnál.')
  ];
 }
 function game(){
  return [
   communityNav('game'),
   stageHero('SANCI / Közös játék','Jössz egy körre?','Ha nézői kört hirdetek, itt látod, hogyan tudsz beszállni. Nem kell profinak lenned, és előfizetés sem kell.',
    [link('Megnézem az Adásrendet','/adasrend/',true),link('Irány a Twitch',TWITCH)],currentParticipation('game')),
   steps('Így kerülsz sorra',[
    ['Nézd meg, melyik a nézői adás.','Az Adásrendben külön jelzem, ha lehet csatlakozni. Ott lesz a játék, az időpont és az is, melyik platformról lehet beszállni.'],
    ['Jelentkezz, amikor megnyitom.','Amikor nyitva látod a jelentkezést, a Twitch-chatben a !kor paranccsal állhatsz sorba. Egy Twitch-fiókkal egyszer jelentkezhetsz.'],
    ['Várd meg, amíg szólok.','Ha rád kerül a sor, a chaten jelzem, hogyan lépj be a játékba. A tervezett !kilep paranccsal lemondhatod a helyed; így beférhet a következő.']
   ]),
   ideas('02 / Tudnivalók','Milyen körökre számíthatsz?',[
    ['Csapatban','Duo, squad vagy más kooperatív játék. Előre szólok, melyik játék kell hozzá, és hogy működik-e a keresztplatformos csatlakozás.'],
    ['A chat is játszik','Lehet olyan kör is, amihez nem kell telepítened semmit. Szavazással vagy egy közös kihívással a chat is alakíthatja az adást.']
   ]),
   faq([
    ['Kell előfizetés vagy csatornapont?','Nem. A közös játék nem fizetős helyfoglalás. A nézői kör és a nyereményjáték két külön dolog.'],
    ['Mi van, ha többen jelentkeznek, mint ahány hely van?','Az adott adás előtt jelzem, hogy sorrendben vagy rotációval játszunk. Egy jelentkezés nem garantál helyet.'],
    ['Hol írjam meg a játékosnevemet?','Csak a kiválasztás után add meg a kért játékosnevet ott, ahol ezt a moderátor jelzi. E-mailt vagy jelszót ne írj a chatbe.']
   ])
  ];
 }
 function giveaway(){
  return [
   communityNav('giveaway'),
   stageHero('SANCI / Nyereményjáték','Nyereményjáték','Ha lesz nyereményjáték, itt találod a nyereményt, a feltételeket, a határidőt és később az eredményt.',
    [link('Mire figyeljek?','#kerdesek',true),link('SANCI-elérhetőség','/kapcsolat/')],currentParticipation('giveaway')),
   steps('A nevezéstől az eredményig',[
    ['Nézd meg, mire nevezel.','A játéknál feltüntetem a nyereményt, a részvételi feltételeket, a határidőt és azt, hogyan lehet átvenni.'],
    ['A meghirdetett módon nevezz.','A részvételhez az adott játék leírását kövesd. Egy közös meccsre küldött jelentkezés nem nevezés.'],
    ['Itt keresd az eredményt.','Az adott játéknál teszem közzé az eredményt és az átvétel módját. A határidőt és az esetleges újrasorsolás feltételeit előre leírom.']
   ]),
   ideas('02 / Tudnivalók','Két dolog, amit érdemes tudni',[
    ['A pont nem sorsjegy','A SANCI hűségpont nem növeli a nyerési esélyt. A nézői körökben való részvétel sem jelent nevezést.'],
    ['Vigyázz az álprofilokra','Nyeremény miatt ne küldj jelszót, belépési kódot vagy kártyaadatot. Ha gyanús üzenetet kapsz, a hivatalos SANCI-elérhetőségen ellenőrizd.']
   ]),
   faq([
    ['Hol lesznek a teljes feltételek?','Az aktív játéknál, még a nevezés előtt. A korhatárt, a jogosult országokat és a kiválasztás módját mindig az adott szabályzat rögzíti.'],
    ['Mikor kértek szállítási adatot?','Csak akkor lehet rá szükség, ha nyertél, a nyereményt küldeni kell, és az átvételi tájékoztató ezt előírja. Címet ne írj nyilvános chatbe.'],
    ['Mi történik, ha a nyertes nem jelentkezik?','Az adott játék szabályzata mondja meg, meddig lehet visszajelezni és mikor kerülhet sor újrasorsolásra.']
   ])
  ];
 }
 function loyalty(){
  return [
   communityNav('loyalty'),
   stageHero('SANCI / Hűség','Beleszólhatsz, mi legyen a következő kör','Ha a Twitch-csatornapont elérhető, a nézéssel gyűjtött pontokért beleszólhatsz, mi legyen egy következő körben. Az itteni jutalmak egyelőre ötletek.',
    [link('Megnézem a jutalomötleteket','#otletek',true),link('SANCI a Twitchen',TWITCH)],
    innerCard('Jelenlegi állapot',[micro('Állapotjelölő','Jelenlegi állapot'),h('Jutalmak címe','A SANCI jutalmak még nem indultak el',2,{fontSize:'24px'}),
     p('Jutalmak állapota','Az alábbiak tervezett jutalmak. Most nincs itt pontszámla, pontár, beváltás vagy nyerhető tárgy.')])),
   steps('Hol gyűlik és hol használhatod?',[
    ['A Twitch csatornán nézd az élőt.','Ha a Csatornapont elérhető és engedélyezett, bejelentkezve a Twitch oldalán vagy alkalmazásában gyűjthetsz. A SANCI-oldalon beágyazott lejátszóban nem gyűlik pont.'],
    ['Keresd a chat alján a pontikont.','A saját egyenlegedet és az elérhető opciókat is ott látod. Nem kell új fiókot létrehoznod ezen az oldalon.'],
    ['A Twitchen váltsd be.','Ott derül ki, mi érhető el az adott adásban. A pontért itt nem jár előny sem a közös játékban, sem a nyereményjátékban.']
   ]),
   ideas('02 / Terv','Mit kérhetnél a pontjaidért?',[
    ['Mi legyen a következő játék?','Bedobhatsz egy játékot a következő szavazásra. A chat a műsorba beleférő ötletekből választ.'],
    ['Adj egy szabályt a következő körre.','Például próbáljak meg egy pályát rövidítés nélkül, vagy menjek egy meccset egy szokatlan összeállítással.'],
    ['Nézzünk vissza egy jelenetet.','Kiválaszthatsz egy friss pillanatot, és elmondom, mit láttam játék közben, meg mit csinálnék másképp.']
   ]),
   faq([
    ['Akkor is gyűlhet pont, ha nem írok a chatbe?','Igen, ha a Twitch Csatornapont elérhető. A nézés is számít. Külön SANCI chatpontokat nem osztunk az elküldött üzenetekért.'],
    ['Felhasználhatom a pontokat a Shopban?','Nem. A pont nem pénz, nem váltható át, és nem lehet vele nevezni a nyereményjátékra.'],
    ['Hol írja le a Twitch a részleteket?','A Twitch nézői útmutatójában megtalálod a gyűjtés és a beváltás aktuális feltételeit.']
   ],[link('Twitch nézői útmutató','https://help.twitch.tv/s/article/viewer-channel-point-guide')])
  ];
 }
 return [
  ['twitch','Twitch','Élő Twitch állapot és lejátszó, kiemelt klip, klipek és VOD-archívum.',['Élő adás','Kiemelt klip','Korábbi adások'],twitch,6],
  ['youtube','YouTube','Videók, Shorts és teljes adások külön lapfüleken.',['Videók','Shorts','Teljes adások'],youtube,2],
  ['tiktok','TikTok','TikTok-profil, rövid jelenetek és hivatalos hivatkozás.',['Egy gyors jelenet.','TikTok profil'],tiktok,1],
  ['shows','Műsorok','Többjátékos, gyakorló és indie esték.',['Csapatban jobb.','Tanulós este.','Első benyomás.'],shows,4],
  ['community','Közösség','Közösségi programok, Discord és gyakori kérdések.',['Közös játék','Nyereményjáték','Discord'],community,5],
  ['game','Közös játék','Nézői játék, jelentkezés útmutatója és részvételi FAQ.',['Jössz egy körre?','Így kerülsz sorra','Gyakori kérdések'],game,5],
  ['giveaway','Nyereményjáték','Nevezési és biztonsági útmutató, eredmény és FAQ.',['Nyereményjáték','A nevezéstől az eredményig','Gyakori kérdések'],giveaway,5],
  ['loyalty','Hűség','Twitch-csatornapont tájékoztató és tervezett jutalmak.',['Jutalomötletek','Gyűjtés és beváltás','Gyakori kérdések'],loyalty,5]
 ].map(([key,label,description,preview,sections,sectionCount])=>({id:'sanci-native-'+key,key,label:'SANCI · '+label,description,preview,sections,sectionCount}));
}
