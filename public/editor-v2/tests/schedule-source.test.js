import assert from 'node:assert/strict';
import test from 'node:test';

const { normalizeScheduleSyncWindow } = await import('../../../src/core/schedule/types.ts');
const { mapTwitchScheduleSegment } = await import('../../../src/core/schedule/mapper.ts');
const { mapTwitchScheduleResponseStatus } = await import('../../../src/core/schedule/twitch-errors.ts');
const { readPublicSchedule, normalizeScheduleReadConfig } = await import('../../../src/core/schedule-read.ts');
const { syncCanonicalTwitchSchedule } = await import('../../../src/core/schedule/sync.ts');
const { fetchTwitchSchedule } = await import('../../../src/core/schedule/twitch-adapter.ts');
const { encryptTwitchToken } = await import('../../../src/core/twitch-crypto.ts');

test('schedule sync window normalizes to UTC', () => {
  assert.deepEqual(
    normalizeScheduleSyncWindow({
      startAt: '2026-09-24T00:00:00+02:00',
      endAt: '2026-10-01T00:00:00+02:00'
    }),
    {
      startAt: '2026-09-23T22:00:00.000Z',
      endAt: '2026-09-30T22:00:00.000Z'
    }
  );
});

test('schedule sync window rejects invalid ranges', () => {
  assert.throws(() => normalizeScheduleSyncWindow({
    startAt: '2026-10-01T00:00:00Z',
    endAt: '2026-09-24T00:00:00Z'
  }), /INVALID_SCHEDULE_SYNC_WINDOW/);
});

test('Twitch mapper preserves canonical external identity and metadata', () => {
  const mapped = mapTwitchScheduleSegment({
    id: 'segment-1',
    startAt: '2026-09-25T18:00:00Z',
    endAt: '2026-09-25T19:30:00Z',
    title: 'Fortnite ranked',
    canceledUntil: null,
    categoryId: '33214',
    categoryName: 'Fortnite',
    isRecurring: false
  }, '12345', 'sanci9517', '2026-09-24T16:00:00.000Z');

  assert.equal(mapped.source, 'twitch');
  assert.equal(mapped.sourceId, 'segment-1');
  assert.equal(mapped.sourceAccountId, '12345');
  assert.equal(mapped.platform, 'Twitch');
  assert.equal(mapped.status, 'scheduled');
  assert.equal(mapped.sourceCategoryId, '33214');
  assert.equal(mapped.sourceCategoryName, 'Fortnite');
  assert.equal(mapped.url, 'https://www.twitch.tv/sanci9517');
});

test('Twitch mapper preserves identity when an occurrence is canceled', () => {
  const mapped = mapTwitchScheduleSegment({
    id: 'segment-2',
    startAt: '2026-09-26T18:00:00Z',
    endAt: '2026-09-26T19:00:00Z',
    title: 'Canceled stream',
    canceledUntil: '2026-09-26T19:00:00Z',
    categoryId: null,
    categoryName: null,
    isRecurring: true
  }, '12345', 'sanci9517', '2026-09-24T16:00:00.000Z');

  assert.equal(mapped.sourceId, 'segment-2');
  assert.equal(mapped.status, 'cancelled');
  assert.equal(mapped.isRecurring, true);
});

test('Twitch mapper rejects malformed timestamps', () => {
  assert.throws(() => mapTwitchScheduleSegment({
    id: 'segment-3',
    startAt: 'bad',
    endAt: '2026-09-26T19:00:00Z',
    title: 'Broken',
    canceledUntil: null,
    categoryId: null,
    categoryName: null,
    isRecurring: false
  }, '12345', 'sanci9517', '2026-09-24T16:00:00.000Z'), /INVALID_TWITCH_SCHEDULE_SEGMENT/);
});


test('Twitch adapter maps canonical HTTP errors', () => {
  assert.equal(mapTwitchScheduleResponseStatus(401), 'TWITCH_SCHEDULE_REAUTHORIZATION_REQUIRED');
  assert.equal(mapTwitchScheduleResponseStatus(404), 'TWITCH_SCHEDULE_SOURCE_EMPTY');
  assert.equal(mapTwitchScheduleResponseStatus(429), 'TWITCH_SCHEDULE_RATE_LIMITED');
  assert.equal(mapTwitchScheduleResponseStatus(500), 'TWITCH_SCHEDULE_TRANSIENT_FAILURE');
  assert.equal(mapTwitchScheduleResponseStatus(400), 'TWITCH_SCHEDULE_BAD_RESPONSE');
  assert.equal(mapTwitchScheduleResponseStatus(200), null);
});

test('Twitch adapter integration maps live HTTP failure responses through the adapter boundary', async () => {
  const encryptionKey = 'schedule-adapter-integration-key';
  const access = await encryptTwitchToken(encryptionKey, 'adapter-test-token');
  const db = {
    prepare(sql) {
      assert.match(sql, /SELECT broadcaster_id AS broadcasterId,broadcaster_login AS broadcasterLogin/);
      return {
        bind() {
          return {
            first: async () => ({
              broadcasterId: '1144260301',
              broadcasterLogin: 'sanci9517'
            })
          };
        }
      };
    }
  };
  const env = {
    DB: db,
    TWITCH_CLIENT_ID: 'adapter-test-client',
    TWITCH_CLIENT_SECRET: 'adapter-test-secret',
    TWITCH_TOKEN_ENCRYPTION_KEY: encryptionKey
  };
  const tokenDb = {
    prepare(sql) {
      return {
        bind() {
          return {
            first: async () => ({
              id: 'connection-test',
              userId: 'user-test',
              broadcasterId: '1144260301',
              broadcasterLogin: 'sanci9517',
              accessCiphertext: access.ciphertext,
              accessIv: access.iv,
              refreshCiphertext: access.ciphertext,
              refreshIv: access.iv,
              scopesJson: '[\"channel:manage:schedule\"]',
              accessTokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
              status: 'connected',
              lastValidatedAt: new Date().toISOString()
            })
          };
        }
      };
    }
  };
  env.DB = {
    prepare(sql) {
      if (/SELECT broadcaster_id AS broadcasterId/.test(sql)) {
        return {
          bind() {
            return {
              first: async () => ({
                broadcasterId: '1144260301',
                broadcasterLogin: 'sanci9517'
              })
            };
          }
        };
      }
      return tokenDb.prepare(sql);
    }
  };

  for (const [httpStatus, expectedCode] of [
    [401, 'TWITCH_SCHEDULE_REAUTHORIZATION_REQUIRED'],
    [404, 'TWITCH_SCHEDULE_SOURCE_EMPTY'],
    [429, 'TWITCH_SCHEDULE_RATE_LIMITED']
  ]) {
    await assert.rejects(
      fetchTwitchSchedule(
        env,
        'site-default',
        'user-test',
        'connection-test',
        { startAt: '2026-09-25T00:00:00Z', endAt: '2026-10-02T00:00:00Z' },
        { fetchImpl: async () => new Response('{}', { status: httpStatus }) }
      ),
      error => error?.code === expectedCode
    );
  }
});

test('Twitch adapter errors map to canonical sync states without leaking raw HTTP status', async () => {
  const cases = [
    ['TWITCH_SCHEDULE_REAUTHORIZATION_REQUIRED', 'reauthorization_required'],
    ['TWITCH_SCHEDULE_SOURCE_EMPTY', 'source_empty'],
    ['TWITCH_SCHEDULE_RATE_LIMITED', 'rate_limited']
  ];

  for (const [code, expectedStatus] of cases) {
    const updates = [];
    const db = {
      prepare(sql) {
        return {
          bind(...values) {
            return {
              run: async () => {
                updates.push({ sql, values });
                return { meta: { changes: 1 } };
              }
            };
          }
        };
      }
    };

    await assert.rejects(
      syncCanonicalTwitchSchedule(
        db,
        { startAt: '2026-09-25T00:00:00Z', endAt: '2026-10-02T00:00:00Z' },
        async () => {
          throw { code };
        },
        '1144260301'
      ),
      error => error && error.code === code
    );

    const finish = updates.find(entry => entry.sql.includes('last_completed_at=CURRENT_TIMESTAMP'));
    assert.ok(finish);
    assert.equal(finish.values[0], expectedStatus);
    assert.equal(finish.values[3], code);
    assert.equal(finish.values[3].startsWith('HTTP_'), false);
  }
});

test('public schedule DTO does not leak source or sync fields', async () => {
  const row = {
    id: 'public-1',
    title: 'Fortnite',
    platform: 'Twitch',
    starts_at: '2026-09-25T18:00:00.000Z',
    ends_at: '2026-09-25T19:00:00.000Z',
    status: 'scheduled',
    url: 'https://www.twitch.tv/sanci9517',
    notes: '',
    source: 'twitch',
    source_id: 'segment-1',
    source_account_id: '12345',
    source_presence: 'present',
    source_synced_at: '2026-09-24T16:00:00.000Z',
    source_missing_at: null,
    source_category_id: '33214',
    source_category_name: 'Fortnite'
  };

  const db = {
    prepare() {
      return {
        bind() {
          return {
            all: async () => ({ results: [row] })
          };
        }
      };
    }
  };

  const result = await readPublicSchedule(db);
  assert.deepEqual(Object.keys(result[0]).sort(), [
    'endsAt', 'id', 'imageAssetId', 'notes', 'platform', 'startsAt', 'status', 'title', 'url'
  ]);
  assert.equal(result[0].imageAssetId, null, 'no sidecar must not expose a stale image');
  assert.equal(result[0].source, undefined);
  assert.equal(result[0].sourceId, undefined);
  assert.equal(result[0].sourceAccountId, undefined);
  assert.equal(result[0].sourcePresence, undefined);
  assert.equal(result[0].sourceSyncedAt, undefined);
  assert.equal(result[0].sourceMissingAt, undefined);
  assert.equal(result[0].sourceCategoryId, undefined);
  assert.equal(result[0].sourceCategoryName, undefined);
});


test('week query accepts Monday and rejects malformed, Sunday and arbitrary ranges', () => {
  const config=normalizeScheduleReadConfig({mode:'week',weekStart:'2026-11-09',limit:50});
  assert.equal(config.mode,'week');
  assert.equal(config.weekStart,'2026-11-09');
  assert.throws(()=>normalizeScheduleReadConfig({mode:'week',weekStart:'2026-11-08'}),/Monday/);
  assert.throws(()=>normalizeScheduleReadConfig({mode:'week',weekStart:'2026-11-99'}),/Monday/);
  assert.throws(()=>normalizeScheduleReadConfig({mode:'week'}),/week start/);
  assert.throws(()=>normalizeScheduleReadConfig({mode:'all',weekStart:'2026-11-09'}),/requires week mode/);
});

test('public weekly schedule filters by actual Europe/Budapest day, including UTC midnight crossover', async () => {
  let executedSql='',binds=[];
  const rows=[
    {id:'monday-utc-edge',title:'Hétfő',platform:'Twitch',starts_at:'2026-11-08T23:30:00Z',ends_at:null,status:'scheduled',url:null,notes:''},
    {id:'monday-local',title:'Kedd előtt',platform:'Twitch',starts_at:'2026-11-09T18:00',ends_at:null,status:'scheduled',url:null,notes:''},
    {id:'sunday-local',title:'Vasárnap',platform:'Twitch',starts_at:'2026-11-15T20:30',ends_at:null,status:'scheduled',url:null,notes:''},
    {id:'next-week',title:'Következő hét',platform:'Twitch',starts_at:'2026-11-16T10:00',ends_at:null,status:'scheduled',url:null,notes:''}
  ];
  const db={prepare(sql){executedSql=sql;return{bind(...args){binds=args;return{all:async()=>({results:rows})}}}}};
  const result=await readPublicSchedule(db,{mode:'week',weekStart:'2026-11-09',limit:10});
  assert.deepEqual(result.map(x=>x.id),['monday-utc-edge','monday-local','sunday-local']);
  assert.match(executedSql,/substr\(e\.starts_at, 1, 10\)/);
  assert.ok(binds.includes('2026-11-08'));
  assert.ok(binds.includes('2026-11-17'));
  assert.ok(!result.some(x=>x.source||x.sourceId));
});

test('public next stream selects the actual future event, not a stale Budapest-time item',async()=>{
 const now=Date.now();
 let sql='',binds=[];
 const row=(id,start)=>({id,title:id,platform:'Twitch',starts_at:start,
  ends_at:null,status:'scheduled',url:null,notes:'',image_asset_id:null});
 const past=row('previous',new Date(now-15*60000).toISOString());
 const future=row('next-stream',new Date(now+65*60000).toISOString());
 const db={prepare(query){sql=query;return{bind(...args){binds=args;return{
  all:async()=>({results:[past,future]})}}}}};
 const result=await readPublicSchedule(db,{mode:'next',siteId:'site-default',statuses:['scheduled']});
 assert.deepEqual(result.map(x=>x.id),['next-stream']);
 assert.match(sql,/datetime\(e\.starts_at\) >= datetime\('now','-3 hours'\)/);
 assert.match(sql,/LIMIT 100/);
 assert.deepEqual(binds.slice(0,2),['site-default','scheduled']);
});

// Editor-owned placement/config versus owner-owned public projections (EDT-020).
const {domainBlockSource,DOMAIN_BLOCK_SOURCES,scheduleSourceQuery,scheduleSourceKey,projectScheduleItems,fetchPublicSchedule,renderScheduleList,formatScheduleSourceDate}=await import('../core/domain-source.js');
const ownerFixture={id:'owner-item',title:'Valódi <img onerror="x"> adás',platform:'Twitch',startsAt:'2026-12-03T08:30:00Z',endsAt:'2026-12-03T10:00:00Z',status:'scheduled',notes:'Saját jegyzet',url:'https://www.twitch.tv/sanci9517',imageAssetId:'6B1C2E65-E46E-4764-B234-123456789ABC'};
test('domain source registry exposes only actual fixed public projections; schedule keys only depend on read filters',()=>{
 assert.deepEqual(Object.keys(DOMAIN_BLOCK_SOURCES),['schedule','live','streamcount','followers','subs']);
 assert.equal(domainBlockSource('schedule').owner,'SCHEDULE');assert.equal(domainBlockSource('live').endpoint,'/api/public/creator-live');
 for(const type of ['tiktok','constructor',null])assert.equal(domainBlockSource(type),null);
 const a={mode:'week',statuses:['scheduled','live'],platforms:['Twitch','YouTube'],showArtwork:true};
 const b={...a,statuses:['live','scheduled'],platforms:['YouTube','Twitch'],showArtwork:false,showTitle:false,emptyText:'Más üres szöveg'};
 const query=scheduleSourceQuery(a,'2026-12-07');assert.equal(query,scheduleSourceKey(b,'2026-12-07'));
 assert.notEqual(query,scheduleSourceKey(a,'2026-12-14'));assert.notEqual(query,scheduleSourceKey({...a,order:'desc'},'2026-12-07'));
 const params=new URLSearchParams(query);assert.deepEqual([...params.keys()],['mode','limit','statuses','order','platforms','weekStart']);assert.equal(params.get('weekStart'),'2026-12-07');
 assert.throws(()=>scheduleSourceQuery(a,'2026-12-08'),/INVALID_SCHEDULE_WEEK/);assert.throws(()=>scheduleSourceQuery({limit:51}),/Schedule limit/);
});
test('schedule owner projection validates rows, keeps only public DTO fields and safely degrades optional fields',()=>{
 const raw={...ownerFixture,sourceAccountId:'secret',access_token:'SECRET-token',providerHtml:'<script>unsafe</script>'};
 const [item]=projectScheduleItems([raw]);assert.deepEqual(Object.keys(item).sort(),['endsAt','id','imageAssetId','notes','platform','startsAt','status','title','url']);
 assert.equal(item.imageAssetId,ownerFixture.imageAssetId.toLowerCase());assert.equal(item.title,ownerFixture.title);assert.equal(item.providerHtml,undefined);
 for(const url of ['javascript:alert(1)','https://example.test/api/admin/media?id=secret','/%252fapi%252fadmin%252fmedia','//example.test/a','https://user:pw@example.test/a']){
  const [clean]=projectScheduleItems([{...raw,url,endsAt:'2026-02-31T12:00:00Z',notes:{private:'secret'},imageAssetId:'../secret'}]);
  assert.deepEqual([clean.url,clean.endsAt,clean.notes,clean.imageAssetId],[null,null,'',null]);
 }
 assert.deepEqual(projectScheduleItems([]),[]);
 for(const invalid of [null,{},[{...raw,id:null}],[{...raw,startsAt:'2026-02-31T12:00:00Z'}],[{...raw,startsAt:'2026-03-29T02:30:00'}],[{...raw,status:'completed'}],[raw,raw]])assert.throws(()=>projectScheduleItems(invalid),/INVALID_SCHEDULE_PROJECTION/);
 assert.throws(()=>projectScheduleItems([raw],{platforms:['YouTube']}),/INVALID_SCHEDULE_PROJECTION/);
 assert.throws(()=>projectScheduleItems([raw,{...raw,id:'second'}],{mode:'next'}),/INVALID_SCHEDULE_PROJECTION/);
});
test('schedule source read is an explicit fixed-origin bounded projection, with truthful failures',async()=>{
 let request;
 const items=await fetchPublicSchedule({mode:'all'},undefined,{fetchImpl:async(url,options)=>{request={url,options};return new Response(JSON.stringify({ok:true,data:[ownerFixture]}),{status:200})}});
 assert.match(request.url,/^\/api\/public\/schedule\?mode=all/);assert.equal(request.options.credentials,'omit');assert.equal(request.options.cache,'no-store');assert.equal(request.options.signal.aborted,false);assert.equal(items.length,1);
 for(const payload of [{ok:false,error:{message:'do not surface'}},{ok:true,data:{malformed:true}}])await assert.rejects(()=>fetchPublicSchedule({},undefined,{fetchImpl:async()=>new Response(JSON.stringify(payload),{status:200})}));
 await assert.rejects(()=>fetchPublicSchedule({},undefined,{fetchImpl:async()=>new Response('private failure',{status:403})}),/UNAVAILABLE_SCHEDULE_SOURCE/);
});
test('list projection uses Budapest wall time, artwork toggles, escaped owner text and inert Canvas links',()=>{
 assert.equal(formatScheduleSourceDate('2026-12-03T08:30:00Z'),formatScheduleSourceDate('2026-12-03T09:30:00'));
 assert.match(formatScheduleSourceDate('2026-12-03T08:30:00Z'),/09:30/);assert.match(formatScheduleSourceDate('2026-07-03T08:30:00Z'),/10:30/);
 assert.equal(formatScheduleSourceDate('2026-03-29T02:30:00'),'');
 const items=projectScheduleItems([ownerFixture]),cfg={showEndTime:true,showStatus:true,showNotes:true};
 const markup=renderScheduleList(items,cfg);assert.match(markup,/09:30/);assert.match(markup,/11:00/);assert.match(markup,/Tervezett/);assert.match(markup,/&lt;img onerror=&quot;x&quot;&gt;/);assert.match(markup,/src="\/media\/6b1c2e65-e46e-4764-b234-123456789abc"/);assert.match(markup,/href="https:\/\/www.twitch.tv\/sanci9517"/);
 assert.doesNotMatch(renderScheduleList(items,{...cfg,showArtwork:false,showLink:false}),/<img |<a /);
 const canvas=renderScheduleList(items,cfg,{editor:true});assert.match(canvas,/schedule-preview-card/);assert.doesNotMatch(canvas,/<a |href=/);
 assert.match(renderScheduleList([],cfg),/visual-schedule-empty.*Nincs tervezett stream/);
});
test('next layout is opt-in, preserves schedule projection and places actual portrait artwork alongside safe content',()=>{
 const cfg={mode:'next',nextCardLayout:'horizontal',showCalendarExport:false};
 const item={id:'event-one',title:'Real <stream>',platform:'Twitch',startsAt:'2026-12-29T13:00:00+01:00',status:'scheduled',imageAssetId:'6b1c2e65-e46e-4764-b234-123456789abc',url:'https://www.twitch.tv/example'};
 const markup=renderScheduleList([item],cfg);
 assert.match(markup,/data-schedule-next-layout="horizontal"/);assert.match(markup,/aspect-ratio:2\/3/);assert.match(markup,/Real &lt;stream&gt;/);
 assert.ok(markup.indexOf('<img')<markup.indexOf('<strong'));
 assert.equal(scheduleSourceKey(cfg),scheduleSourceKey({...cfg,nextCardLayout:'classic'}));
 assert.doesNotMatch(renderScheduleList([item],{...cfg,mode:'upcoming'}),/data-schedule-next-layout/);
 assert.doesNotMatch(renderScheduleList([item],{...cfg,showArtwork:false}),/<img/);
 assert.doesNotMatch(renderScheduleList([item],cfg,{editor:true}),/<a /);
 assert.throws(()=>renderScheduleList([item],{...cfg,nextCardLayout:'bogus'}));
});
