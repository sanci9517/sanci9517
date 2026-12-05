/* Native, editable Page Model templates for the SANCI creator/community pages.
 * Text and links follow the first-party public edition. The catalogue itself
 * performs no requests and never embeds raw HTML or scripts. Dynamic domains
 * remain responsible for real data, eligibility, participation and media.
 */
export function creatorTemplates({C,ASSET,TWITCH,YOUTUBE,TIKTOK,rail,flow,centered,h:heading,p:paragraph,section,link:makeLink}) {
 // The original styles use radial overlays and pseudo-elements. Keep their
 // palette, hierarchy and spacing using editable, bounded Page Model values.
 const textFont='Inter', displayFont='Bricolage Grotesque';
 const palette={surface:'#151317',panel:'#1d1a1d',line:'#48373d',white:'#f5f0f1',muted:'#e1d3d6',pink:'#ffd2d4',accent:'#e57885'};
 const frame={...rail,maxWidth:'1024px'}, readingFrame={...frame,maxWidth:'704px'};
 const h=(name,text,level,style={},responsive={})=>heading(name,text,level,{
  fontFamily:displayFont,fontSize:level===1?'90px':level===2?'48px':'22px',
  fontWeight:'800',letterSpacing:level===1?'-0.05em':'-0.025em',lineHeight:level===1?'0.98':'1.08',
  color:palette.white,textWrap:'balance',overflowWrap:'anywhere',...style
 },{tablet:{fontSize:level===1?'58px':level===2?'36px':'22px',...responsive.tablet},
    mobile:{fontSize:level===1?'46px':level===2?'30px':'20px',...responsive.mobile}});
 const p=(name,text,style={})=>paragraph(name,text,{fontFamily:textFont,color:palette.muted,lineHeight:'1.55',overflowWrap:'anywhere',...style});
 const micro=(name,text)=>p(name,text,{fontSize:'13px',fontWeight:'700',letterSpacing:'0.08em',color:'#ef9aaa'});
 const link=(text,href,primary=false)=>({...makeLink(text,href,primary),style:{
  ...makeLink(text,href,primary).style,fontFamily:textFont,display:'inline-flex',minHeight:'44px',alignItems:'center',alignSelf:'flex-start',backgroundColor:primary?'#e78293':'#151317',
  color:primary?'#151317':'#ffb9c9',border:primary?'1px solid #e78293':'1px solid #4b3b48',
  borderRadius:'6px',padding:'12px 17px',fontSize:'15px',textDecoration:'none',maxWidth:'100%',overflowWrap:'anywhere'
 }});
 const textLink=(text,href,style={})=>({...link(text,href),style:{
  fontFamily:textFont,fontSize:'16px',fontWeight:'700',lineHeight:'1.35',color:'#ffc4d2',
  backgroundColor:'#00000000',display:'inline-flex',alignItems:'center',minHeight:'44px',padding:'5px 0',border:'0px solid #000000',textDecoration:'underline',alignSelf:'flex-start',
  maxWidth:'100%',overflowWrap:'anywhere',...style
 }});
 const wrap=(name,children,style={},responsive={})=>section(name,children,{...frame,...flow,gap:'18px',...style},responsive);
 const panel={backgroundColor:palette.panel,border:'1px solid '+palette.line,borderRadius:'14px',padding:'18px'};
 const divider=(name)=>section(name,[],{height:'1px',width:'100%',minHeight:'1px',backgroundColor:'#4b3b48',margin:'0'});
 const glyph=(name,id,size='18px',responsive={})=>({type:'image',name,props:{src:ASSET+'glyphs/'+id+'.svg',alt:'',decorative:true,fit:'contain',loading:'eager'},style:{width:size,height:size,margin:'0',flexShrink:'0',minWidth:'0'},responsive});
 const grid=(name,children,columns,tablet=columns, mobile='minmax(0, 1fr)',style={})=>section(name,children,
  {...frame,display:'grid',gridTemplateColumns:columns,gap:'18px',alignItems:'stretch',...style},
  {tablet:{gridTemplateColumns:tablet,gap:'16px'},mobile:{gridTemplateColumns:mobile,gap:'12px'}});
 const responsiveCards=(name,items)=>grid(name,items,items.length===3?'repeat(3, minmax(0, 1fr))':'repeat(2, minmax(0, 1fr))','repeat(2, minmax(0, 1fr))');
 const actions=(name,children)=>section(name,children,{display:'flex',flexWrap:'wrap',justifyContent:'center',gap:'12px',alignItems:'center'});
 const anchor=(spec,id)=>({...spec,accessibility:{...spec.accessibility,id}});
 const subtitle=(name,label,title)=>section(name+' · címsáv',[
  ...(label?[micro(name+' · címke',label)]:[]),h(name+' · cím',title,2)
 ],{...flow,...centered,gap:'7px'});
 const lead=(name,text)=>p(name,text,{maxWidth:'590px',fontSize:'18px',textWrap:'pretty',margin:'0 auto'});
 const hero=(label,title,description,style={},headingStyle={},responsive={})=>wrap(title,[
  micro('Szakaszjelölő',label),h('Főcím',title,1,headingStyle,responsive),style.textAlign==='left'?p('Bevezető',description,{maxWidth:'590px',fontSize:'18px',textWrap:'pretty'}):lead('Bevezető',description)
 ],{...centered,padding:'52px 20px',...style},{mobile:{padding:'30px 16px'}});
 const bodyCard=(name,title,copy)=>section(name,[
  section('Felső színjelzés',[],{height:'2px',minHeight:'2px',width:'100%',backgroundColor:'#9a505e'}),
  h(name+' · cím',title,3,{fontSize:'20px',fontWeight:'700'}),p(name+' · leírás',copy)
 ],{...flow,...panel,textAlign:'left',gap:'10px'});
 const nav=(name,items,current)=>wrap(name,[{type:'navbar',name,children:items.map(([id,text,url,icon])=>section(text+' · navigációs elem',[
  glyph(text+' · ikon',icon),textLink(text,url,{textDecoration:'none',padding:'3px 0',fontSize:'15px',color:id===current?palette.pink:'#e6d9db'})
 ],{display:'flex',flexDirection:'row',alignItems:'center',gap:'7px',padding:'0 12px',border:'1px solid '+(id===current?'#b66a7a':'#48373d'),borderRadius:'24px',backgroundColor:id===current?'#37202c':'#00000000'})),
  accessibility:{label:name},style:{display:'flex',flexWrap:'wrap',justifyContent:'center',alignItems:'center',gap:'8px'}}],{gap:'10px',padding:'12px 0'});
 const communityLinks=[
  ['community','Közösség','/kozosseg/','team'],['game','Közös játék','/jatekter/','game'],
  ['giveaway','Nyereményjáték','/nyeremenyjatek/','gift'],['loyalty','Hűség','/huseg/','star']
 ];
 const communityNav=current=>nav('Közösségi aloldalak',communityLinks,current);
 const faq=(questions,extra=[],description='',label='03 / A részletek')=>anchor(wrap('Gyakori kérdések',[
  subtitle('Gyakori kérdések',label,'Gyakori kérdések'),
  ...(description?[lead('Gyakori kérdések · bevezető',description)]:[]),
  {type:'accordion',name:'Lenyitható kérdések és válaszok',props:{ariaLabel:'Gyakori kérdések',appearance:'sanci',singleOpen:false,openFirst:false,items:questions.map(([title,text,ctaLabel,href])=>({title,text,...(href?{ctaLabel,href,target:'_self'}:{})}))},
   style:{...readingFrame,minWidth:'0',width:'100%',backgroundColor:'#00000000',color:palette.white,borderRadius:'14px',textAlign:'left'}},
  ...extra
 ],{alignItems:'center',textAlign:'center',padding:'20px 0 34px'}),'kerdesek');
 const stageHero=(label,title,description,links,status)=>wrap(title,[
  grid('Nyitóblokk és állapot',[
   section('Nyitóblokk',[micro('Oldaljelölő',label),h('Főcím',title,1,{fontSize:'78px',maxWidth:'650px'},
    {tablet:{fontSize:'54px'},mobile:{fontSize:'46px'}}),lead('Bevezető',description),actions('Nyitóblokk hivatkozásai',links)],
    {...flow,...centered,justifyContent:'center',minWidth:'0'}),
   status
  ],'minmax(0, 1.65fr) minmax(0, 1fr)','minmax(0, 1fr)','minmax(0, 1fr)',{alignItems:'center',gap:'36px'})
 ],{border:'1px solid '+palette.line,borderRadius:'14px',backgroundColor:palette.surface,
  backgroundImage:'linear-gradient(125deg, #151316 0%, #271b21 58%, #482328 100%)',padding:'48px 24px'},{mobile:{padding:'26px 16px'}});
 const steps=(title,entries)=>anchor(wrap('Útmutató',[
  subtitle('Útmutató','01 / Menet',title),
  responsiveCards('Lépések',entries.map(([heading,description],i)=>section('Lépés '+(i+1),[
   p('Lépés sorszáma',String(i+1).padStart(2,'0'),{fontWeight:'800',fontSize:'14px',color:palette.pink,letterSpacing:'0.12em'}),
   h('Lépés címe',heading,3,{fontSize:'20px',fontWeight:'700'}),p('Lépés leírása',description)
  ],{...flow,...panel,textAlign:'left',gap:'10px'})))
 ],{padding:'18px 0'}),'lepesek');
 const ideas=(label,title,entries)=>anchor(wrap('Tudnivalók',[
  subtitle('Tudnivalók',label,title),
  responsiveCards('Tudnivalók kártyái',entries.map(([heading,description],i)=>bodyCard('Tudnivaló '+(i+1),heading,description)))
 ],{padding:'18px 0'}),'otletek');
 // State belongs to the public community projection. Author controls are
 // appearance-only; no round/entry/draw write can originate here.
 const statusCard=children=>section('Jelenlegi állapot',[
  section('Állapot · bal oldali színjelzés',[],{width:'4px',backgroundColor:'#d56e7b',margin:'0'}),
  section('Állapot szövege',children,{...flow,padding:'18px',minWidth:'0',textAlign:'left'})
 ],{display:'grid',gridTemplateColumns:'4px minmax(0, 1fr)',gap:'0',overflow:'hidden',border:'1px solid #8a4c55',
  borderTopLeftRadius:'0',borderTopRightRadius:'16px',borderBottomRightRadius:'16px',borderBottomLeftRadius:'0',backgroundColor:'#23191d',width:'100%',maxWidth:'704px',margin:'0 auto',minWidth:'0'});
 const currentParticipation=kind=>statusCard([
  {type:'communitystate',name:'Közösségi program · aktuális állapot',props:{programKind:kind,title:'Jelenlegi állapot',showCount:true,showDeadline:true,showRules:true,showWinner:kind==='giveaway'},style:{width:'100%',minWidth:'0'}},
  p('Állapot tájékoztató',kind==='game'?'A következő adás nem jelent automatikusan közös játékot. A chatparancsot csak a meghirdetett nézői körökben használhatod.':'Az induló játék saját feltételei ezen az oldalon jelennek meg.')
 ]);
 function twitch(){
  return [
   wrap('Twitch nyitóblokk',[
    micro('Márkafelirat','SANCI / Twitch'),
    h('Twitch főcíme','Adásban.',1,{fontSize:'90px',letterSpacing:'-0.06em'},{tablet:{fontSize:'58px'},mobile:{fontSize:'46px'}}),
    lead('Twitch bevezető','Itt találod az élőt és a chatet. Ha épp nincs adás, nézd meg a kiemelt klipet vagy válassz egy korábbi streamet.'),
    actions('Twitch gyorshivatkozások',[link('Megnyitom: Twitch',TWITCH,true),textLink('Korábbi adások','#korabbi-adasok'),textLink('Összes Twitch-klip',TWITCH+'/clips')]),
    {type:'live',name:'Csatlakoztatott Twitch élő állapota',props:{channelLogin:'sanci9517',title:'Élő állapot',showLink:false,showStreamTitle:true,showCategory:true,showStartTime:true},style:{maxWidth:'620px',width:'100%',minWidth:'0'}}
   ],{...centered,backgroundColor:palette.surface,backgroundImage:'linear-gradient(125deg, #151317 0%, #221820 60%, #3b1823 100%)',padding:'52px 24px',borderRadius:'14px'},{mobile:{padding:'28px 16px'}}),
   wrap('Élő adás és chat',[
    subtitle('Élő adás','A csatornán','Élő adás és chat'),
    lead('Külső lejátszó és chat','A Twitch csak akkor töltődik be, ha kéred. Írni a chatbe Twitch-fiókkal tudsz.'),
    grid('Lejátszó és chat',[
     {type:'twitch',name:'Twitch élő lejátszó',props:{source:'sanci9517',title:'SANCI · Élő adás',playerRatio:'landscape'},style:{width:'100%',minWidth:'0'}},
     {type:'twitchchat',name:'Twitch chat · kattintásra',props:{channel:'sanci9517',title:'SANCI · Twitch chat'},style:{width:'100%',minWidth:'0'}}
    ],'minmax(0, 1.65fr) minmax(0, 1fr)','minmax(0, 1fr)'),
    textLink('Megnyitom a Twitchen',TWITCH,{alignSelf:'center'})
   ],{...centered,...panel,padding:'28px',backgroundImage:'linear-gradient(125deg, #2c1d32 0%, #16151c 100%)'},{mobile:{padding:'16px'}}),
   anchor(wrap('Kiemelt klip',[
    subtitle('Kiemelt klip','SANCI válogatása','Kiemelt klip.'),
    grid('Kiemelt klip és leírás',[
     {type:'video',name:'A győztes pillanat',props:{assetId:'7541c4a3-5824-4bc7-9dde-01c7c3b9f2fc',poster:ASSET+'clip-victory.webp',controls:true,muted:false,loop:false,autoplay:false},
      accessibility:{label:'A győztes pillanat'},style:{width:'100%',minWidth:'0',borderRadius:'14px',overflow:'hidden',border:'1px solid #4b3b48'}},
     section('Klip adatai',[h('Klip címe','A kör vége',3,{fontSize:'28px'}),p('Klip adatai','Fortnite · 0:06'),
      textLink('Megnyitom a Twitch felületén',TWITCH+'/clip/PuzzledHappyBeanCeilingCat-HB0y02o5Tcs2fMWa')],{...flow,justifyContent:'center',padding:'12px'})
    ],'minmax(0, 1.65fr) minmax(0, 0.8fr)','minmax(0, 1fr)','minmax(0, 1fr)',{alignItems:'center'})
   ],{padding:'20px 0'}),'kiemelt-klip'),
   wrap('Friss klipek',[
    subtitle('Friss klipek','A Twitchről','Friss klipek'),
    {type:'twitchfeed',name:'Friss Twitch-klipek · adatforrás',props:{feedKind:'clips',title:'Legfrissebb klipek',limit:'3',showThumbnail:true,showDate:true,showDuration:true,showViews:false},style:{width:'100%',minWidth:'0'}}
   ],{padding:'20px 0'}),
   anchor(wrap('Korábbi adások',[
    subtitle('Korábbi adások','Visszanéző','Korábbi adások'),
    lead('Archívum leírása','Itt találod a teljes adásokat, amíg visszanézhetők a Twitchen.'),
    section('Archívum · állapot és betöltés',[
     lead('Archívum · súgószöveg','Nézd meg, van-e visszanézhető adás. Ha nincs, a kiemelt klipet addig is megnézheted.'),
     {type:'twitchfeed',name:'Twitch VOD-archívum · adatforrás',props:{feedKind:'videos',title:'Twitch-archívum',limit:'6',showThumbnail:true,showDate:true,showDuration:true,showViews:true},style:{width:'100%',minWidth:'0'}},
     actions('Archívum hivatkozásai',[textLink('Megnézem a kiemelt klipet','#kiemelt-klip'),textLink('Megnézem az adásokat a Twitchen',TWITCH+'/videos')])
    ],{...flow,...panel,...centered,backgroundColor:'#201c25',padding:'22px'})
   ],{...centered,padding:'20px 0'}),'korabbi-adasok'),
   wrap('Korábbi válogatás',[textLink('Twitch: korábbi kiemelések','/p/twitch',{alignSelf:'center'})],{...centered})
  ];
 }
 function youtube(){
  const tabs=[
   ['Videók','Vágott videók a YouTube-csatornán.','videos'],
   ['Shorts','Rövid jelenetek a YouTube-on.','shorts'],
   ['Teljes adások','Teljes visszanézések a YouTube-csatornán.','streams']
  ];
  return [
   hero('SANCI / YOUTUBE','Vágva és egészben.','Ha csak pár perced van, ott vannak a rövid videók. Ha lemaradtál egy adásról, az egész streamet is visszanézheted a YouTube-on.'),
   wrap('YouTube tartalomformátumok',[
    {type:'tabs',name:'Videók, Shorts és teljes adások',props:{ariaLabel:'YouTube videóformátumok',appearance:'sanci',tabActivation:'automatic',showPanelTitle:true,items:tabs.map(([title,text,path])=>({title,text,ctaLabel:'Megnyitom a YouTube-on',href:YOUTUBE+'/'+path,target:'_blank'}))},
     style:{width:'100%',maxWidth:'768px',minWidth:'0',minHeight:'208px',color:palette.white,textAlign:'center',margin:'0 auto'}}
   ],{...centered,padding:'0 0 34px'})
  ];
 }
 function tiktok(){
  return [
   wrap('TikTok nyitóblokk',[
    micro('Márkafelirat','SANCI / TIKTOK'),h('TikTok főcím','Egy gyors jelenet.',1),
    lead('TikTok bevezető','Rövid pillanatok az adásokból. Ha valamire még másnap is emlékszem, jó eséllyel abból lesz egy rövid videó.'),
    section('TikTok profiljelzés',[glyph('TikTok piktogram','tiktok','24px'),p('TikTok profilnév','@sanci9517twitch',{fontSize:'18px',color:palette.white,fontWeight:'700'})],{display:'flex',flexDirection:'row',gap:'9px',alignItems:'center',justifyContent:'center',flexWrap:'wrap'}),
    {...link('Megnézem a TikTok-profilt',TIKTOK,true),style:{...link('Megnézem a TikTok-profilt',TIKTOK,true).style,alignSelf:'center'}}
   ],{...centered,backgroundColor:'#1d1723',backgroundImage:'linear-gradient(125deg, #1d1723 0%, #2b1d30 56%, #452339 100%)',border:'1px solid #533c51',borderRadius:'16px',padding:'62px 24px'},{mobile:{padding:'32px 16px'}})
  ];
 }
 const formatRow=(name,icon,label,title,description,action)=>section(name,[
  divider(name+' · elválasztó'),
  grid(name+' · ikon és leírás',[
   section(name+' · ikonkeret',[glyph(name+' · ikon',icon,'40px',{mobile:{width:'24px',height:'24px'}})],
    {width:'80px',height:'80px',borderRadius:'50%',display:'flex',alignItems:'center',justifyContent:'center'},
    {mobile:{width:'44px',height:'44px'}}),
   section(name+' · leírás',[micro(name+' · címke',label),h(name+' · címsor',title,2,{fontSize:'64px',lineHeight:'1'},{tablet:{fontSize:'40px'},mobile:{fontSize:'32px'}}),
    p(name+' · szöveg',description,{maxWidth:'590px'}),textLink(...action)],{...flow,gap:'12px'})
  ],'80px minmax(0, 1fr)','80px minmax(0, 1fr)','44px minmax(0, 1fr)',{gap:'36px',alignItems:'start',padding:'30px 0'})
 ],{...flow,gap:'0'});
 function shows(){
  return [
   nav('Bemutatkozás és műsorok',[['about','Rólam','/rolam/','user'],['shows','Műsorok','/musorok/','play']],'shows'),
   hero('Élő tartalmak · SANCI','Műsorok.','A játék címéből nem mindig derül ki, milyen lesz az este. Van, amikor csapatban játszunk, máskor tanulunk, vagy csak kipróbálunk valami újat.',
    {textAlign:'left',alignItems:'flex-start'}, {fontSize:'128px',letterSpacing:'-0.08em',lineHeight:'0.95'},{tablet:{fontSize:'77px'},mobile:{fontSize:'51px'}}),
   wrap('Műsorformátumok',[
    formatRow('Többjátékos','format-team','Többjátékos','Csapatban jobb.','Közös körök, gyors döntések és néha egy elrontott terv. A cél, hogy a következő próbán jobban értsük egymást.',['Három mondat, ami duóban segít','/naplo/duo-jelzes/']),
    formatRow('Gyakorlás','format-learning','Gyakorlás','Tanulós este.','Egy új pakli, egy nehezebb pálya, vagy valami, amit tegnap még nem értettem. Itt annak is van helye, ha nem jön össze elsőre.',['A Hearthstone-jegyzethez','/naplo/hearthstone-elso-pakli/']),
    formatRow('Indie és új játékok','format-compass','Indie és új játékok','Első benyomás.','Belépek egy ismeretlen világba, és megnézem, megfog-e. Nem végigjátszást ígérek: az első estéről derül ki, akarok-e másodikat.',['Mit figyelek az első pályán?','/naplo/indie-elso-este/'])
   ],{gap:'0'}),
   wrap('Menetrendhez vezető blokk',[h('Mikor melyik?','Mikor melyik?',2),lead('Adásrend bevezető','Ha egy ilyen estét meghirdetek, az időpontot és a játékot az Adásrendben találod.'),textLink('Megnézem az Adásrendet','/adasrend/',{alignSelf:'center'})],
    {...centered,border:'1px solid #4c3643',borderRadius:'14px',padding:'28px 18px'})
  ];
 }
 const directoryRow=(index,title,description,href)=>section(title+' · program',[
  divider(title+' · elválasztó'),
  grid(title+' · hivatkozás és leírás',[
   p('Sorszám',index,{fontWeight:'800',fontSize:'18px',color:'#ed9aaa'}),
   section(title+' · tartalom',[
    h(title+' · címsor',title,3,{fontSize:'24px'}),p(title+' · leírás',description)
   ],{...flow,gap:'5px'}),
   {...textLink('→',href,{fontSize:'27px',justifyContent:'center',width:'44px',textDecoration:'none'}),accessibility:{label:title}}
  ],'52px minmax(0, 1fr) 44px','52px minmax(0, 1fr) 44px','32px minmax(0, 1fr) 44px',{alignItems:'start',padding:'20px 12px',gap:'12px'})
 ],{...flow,gap:'0'});
 function community(){
  return [
   communityNav('community'),
   hero('Közösség / SANCI','Jössz a körre?','Van, aki csak nézi az adást, más inkább beszáll egy körre. Itt megtalálod, melyikhez hol érdemes kezdeni.',
    {backgroundColor:'#1a1827',backgroundImage:'linear-gradient(125deg, #211d35 0%, #211923 66%, #4a2336 100%)',borderRadius:'14px'}),
   anchor(wrap('Közösségi programok',[
    subtitle('Közösségi programok','Közösségi programok','Amikor te is beszállnál.'),
    directoryRow('01','Közös játék','A nézői körök menete: mikor és hogyan szállhatsz be a Twitch chaten.','/jatekter/'),
    directoryRow('02','Nyereményjáték','Itt találod az induló játékot, annak szabályait és később az eredményt.','/nyeremenyjatek/'),
    directoryRow('03','Hűség','Hol gyűlnek a Twitch-pontok, és mit kérhetnél értük egy adásban?','/huseg/')
   ],{gap:'0',padding:'20px 0'}),'kozossegi-programok'),
   wrap('Discord szakasz',[
    grid('Közösségi jel és Discord meghívó',[
     section('Közösségi kör',[p('Közösségi jel','KÖR.',{fontFamily:displayFont,fontSize:'72px',lineHeight:'1',fontWeight:'800',letterSpacing:'-0.08em',color:'#eee9f8',textAlign:'center'})],
      {display:'flex',alignItems:'center',justifyContent:'center',aspectRatio:'1 / 1',width:'100%',maxWidth:'255px',margin:'0 auto',backgroundColor:'#232139',border:'1px solid #696285',borderRadius:'50%'}),
     section('Discord szöveg',[micro('Discord címke','Discord'),
      h('Discord címe','Nem kell rögtön játszanod.',2),p('Discord bevezető','Nézz be, köszönj, vagy csak olvass. Ha közös játékra készülsz, az a meghirdetett időpontnál derül ki.'),
      link('Belépek a Discordra','https://discord.gg/RWBCYNMqy',true)],{...flow,justifyContent:'center',textAlign:'left'})
    ],'minmax(0, 0.73fr) minmax(0, 1.27fr)','minmax(0, 1fr)','minmax(0, 1fr)',{alignItems:'center',gap:'36px'})
   ],{padding:'30px 0'}),
   faq([
    ['Kell játszanom, hogy csatlakozzak?','Nem. Akkor is jöhetsz, ha csak olvasnál vagy beszélgetnél.'],
    ['Hogyan kereshetek társat egy körre?','Írd meg, mivel játszanál, mikor érsz rá, és hogy laza kört vagy gyakorlást keresel. Sokkal könnyebb így összeállni.'],
    ['Kinek írjak, ha nem működik a meghívó?','A Kapcsolat oldalon ott van a tartalék útvonal.','A Kapcsolat oldalon','/kapcsolat/']
   ],[],'Akkor is benézhetsz, ha még senkit nem ismersz, vagy csak olvasnál.','')
  ];
 }
 function game(){
  return [
   communityNav('game'),
   stageHero('SANCI / Közös játék','Jössz egy körre?','Ha nézői kört hirdetek, itt látod, hogyan tudsz beszállni. Nem kell profinak lenned, és előfizetés sem kell.',
    [link('Megnézem az Adásrendet','/adasrend/',true),textLink('Irány a Twitch',TWITCH)],currentParticipation('game')),
   steps('Így kerülsz sorra',[
    ['Nézd meg, melyik a nézői adás.','Az Adásrendben külön jelzem, ha lehet csatlakozni. Ott lesz a játék, az időpont és az is, melyik platformról lehet beszállni.'],
    ['Jelentkezz, amikor megnyitom.','Amikor itt nyitva látod a jelentkezést, a Twitch-chatben a !kor paranccsal állhatsz sorba. Egy Twitch-fiókkal egyszer jelentkezhetsz.'],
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
    [link('Mire figyeljek?','#kerdesek',true),textLink('SANCI-elérhetőség','/kapcsolat/')],currentParticipation('giveaway')),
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
    [link('Megnézem a jutalomötleteket','#otletek',true),textLink('SANCI a Twitchen',TWITCH)],
    statusCard([micro('Állapotjelölő','Jelenlegi állapot'),h('Jutalmak címe','A SANCI jutalmak még nem indultak el',2,{fontSize:'28px',color:palette.pink,lineHeight:'1.15'},{tablet:{fontSize:'24px'},mobile:{fontSize:'22px'}}),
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
    ['Hol írja le a Twitch a részleteket?','A Twitch nézői útmutatójában megtalálod a gyűjtés és a beváltás aktuális feltételeit.','Twitch nézői útmutató','https://help.twitch.tv/s/article/viewer-channel-point-guide']
   ])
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
