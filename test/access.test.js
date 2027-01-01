'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const os=require('node:os');
const fs=require('node:fs');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const M=require('../ui/model');
const {storage,serve}=require('../lib/local');
const day='2030-03-04', now=new Date(2030,2,4,12,0);
const item=(params={})=>({...M.fresh(randomUUID(),M.presets[0],day),...params});
const sample=x=>M.update(M.empty(),'Added',x,now);
const dir=t=>{
  const d=fs.mkdtempSync(path.join(os.tmpdir(),'home-access-test-'));
  t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d;
};
test('a new workspace starts empty',()=>assert.equal(M.summary(M.empty()).total,0));
test('every starter has a valid schedule',()=>{
  for(const p of M.presets)assert.equal(M.item(M.fresh(randomUUID(),p)).name,p.name);
});
test('calendar arithmetic spans leap days and DST',()=>{
  assert.equal(M.add('2032-02-28',2),'2032-03-01');
  assert.equal(M.add('2030-03-09',2),'2030-03-11');
  assert.throws(()=>M.dayNum('2030-02-29'));
});
for(const [offset,label] of [[-1,'Expired'],[0,'Expiry today'],[1,'Expiry soon'],[14,'Expiry soon'],[15,'On track']]){
  test('expiry at '+offset+' days',()=>assert.equal(M.status(item({expiry:M.add(day,offset)}),now).label,label));
}
test('earliest date wins and review does not extend provider expiry',()=>{
  const x=item({since:'2029-12-01',interval:60,expiry:'2030-03-03'});
  assert.equal(M.status(x,now).type,'Review');
  const next=M.update(sample(x),'Review recorded',{...x,since:day},now);
  assert.equal(M.status(next.items[0],now).label,'Expired');
});
test('review without a provider date',()=>assert.equal(M.status(item({since:'2030-02-02',interval:30}),now).label,'Review today'));
test('failed check, missing check and overdue check remain distinct',()=>{
  const x=item({hours:6,interval:0});
  assert.equal(M.status(x,now).label,'Awaiting check');
  const fail=M.report(sample(x),x.id,'fail',now);
  assert.equal(M.status(fail.items[0],now).label,'Check failed');
  const ok=M.report(fail,x.id,'ok',now);
  assert.equal(M.status(ok.items[0],now).rank,3);
  assert.equal(M.status(ok.items[0],new Date(+now+21600000)).label,'Check overdue');
  assert.equal(M.status(ok.items[0],new Date(+now-2000)).label,'Check time invalid');
});
test('a healthy job cannot clear an expired service',()=>{
  const x=item({expiry:'2029-01-01',hours:1});
  assert.equal(M.summary(M.report(sample(x),x.id,'ok',now),now).urgent,1);
});
test('only enabled records accept check-ins',()=>{
  const x=item();assert.throws(()=>M.report(sample(x),x.id,'ok'));
  assert.throws(()=>M.report(sample(x),randomUUID(),'ok'));
});
test('rotation steps are sequential and expiry requires a future replacement',()=>{
  let x=item({expiry:'2030-01-02'}),state=sample(x);
  assert.throws(()=>M.update(state,'Completed rotation',x,now));
  state=M.update(state,'Started rotation',{...x,step:0},now);
  assert.throws(()=>M.update(state,'Checked replacement',{...x,step:3},now));
  for(let step=1;step<=4;step++)state=M.update(state,'Checked replacement',{...x,step},now);
  assert.throws(()=>M.update(state,'Completed rotation',x,now));
  state=M.update(state,'Completed rotation',{...x,expiry:'2031-03-01'},now);
  assert.equal(M.summary(state,now).rotating,0);
  assert.equal(state.rev,7);
});
test('stored data rejects unknown fields, malformed dates, common secret patterns and invalid intervals',()=>{
  for(const bad of [{unknown:'x'},{uses:'https://example.org'},{name:'token=example'},{owner:'Bearer example'},{expiry:'2030-02-30'},{interval:-5},{interval:0},{hours:1.1},{step:5},{last:'wrong'},{check:'a\nb'},{name:' '},{name:'x'.repeat(80)}])assert.throws(()=>sample(item(bad)));
  const x=item();assert.throws(()=>M.validate({...M.empty(),items:[x,x]}));
  assert.throws(()=>M.validate({...M.empty(),password:''}));
});
test('history is bounded and restore preserves the current revision sequence',()=>{
  const x=item({hours:2});let db=sample(x);
  for(let i=0;i<260;i++)db=M.report(db,x.id,'ok',now);
  assert.equal(db.history.length,250);
  const next=M.update(db,'Restored backup',M.empty(),now);
  assert.equal(next.rev,262);assert.equal(next.items.length,0);
});
test('calendar exports deadlines, warning dates, escaped labels and valid line widths',()=>{
  const x=item({name:'A, B; kitchen '+'🍇'.repeat(15),expiry:M.add(day,3)});
  const data=M.calendar([x],now);
  assert.equal(data.match(/BEGIN:VEVENT/g).length,4);
  assert.ok(data.includes('A\\, B\\; kitchen'));
  assert.ok(data.includes('DTSTART;VALUE=DATE:20300304'));
  assert.ok(data.split('\r\n').every(l=>Buffer.byteLength(l)<=75));
  assert.throws(()=>M.calendar([],now));
});
test('atomic save, private permissions, stale revision rejected, malformed file untouched',t=>{
  const root=dir(t),db=storage(root),file=path.join(root,'services.json');
  const x=sample(item());
  db.write(x);assert.deepEqual(db.read(),x);
  if(process.platform!=='win32')assert.equal(fs.statSync(file).mode&0o777,0o600);
  assert.throws(()=>db.write(x),/Another window/);
  fs.writeFileSync(file,'{');assert.throws(()=>db.read());assert.throws(()=>db.write(x));
  assert.equal(fs.readFileSync(file,'utf8'),'{');
});
test('local HTTP API requires session, origin, correct host and safe data',async t=>{
  const {url,server}=await serve(storage(dir(t)));
  t.after(()=>{server.closeAllConnections();server.close()});
  const address=new URL(url),base=address.origin,api=base+'/workspace';
  const headers={authorization:'Bearer '+address.hash.slice(1),origin:base,'content-type':'application/json'};
  assert.equal(address.hostname,'127.0.0.1');
  assert.equal((await fetch(base)).status,200);
  assert.equal((await fetch(base+'/package.json')).status,404);
  assert.equal((await fetch(api)).status,403);
  assert.equal((await fetch(api,{headers:{...headers,origin:'https://example.org'}})).status,403);
  const denied=await new Promise((resolve,reject)=>require('node:http').get(api,{headers:{...headers,host:'example.org'}},r=>{r.resume();resolve(r.statusCode)}).on('error',reject));
  assert.equal(denied,403);
  const put=(v,h=headers)=>fetch(api,{method:'PUT',headers:h,body:JSON.stringify(v)});
  const db=sample(item());
  assert.equal((await put(db,{...headers,origin:'null'})).status,403);
  assert.equal((await put({extra:true})).status,400);
  assert.equal((await put(db)).status,200);
  assert.equal((await put(db)).status,409);
  assert.deepEqual(await (await fetch(api,{headers})).json(),db);
});
test('CLI works without a server and summary hides all labels',t=>{
  const root=dir(t),x=item({name:'Sample bridge',interval:0,hours:24});
  storage(root).write(sample(x));
  const run=(...args)=>execFileSync(process.execPath,[path.resolve(__dirname,'../bin/home-lab-access.js'),...args],{env:{...process.env,CLW_ACCESS_DIR:root},encoding:'utf8'}).trim();
  assert.equal(run('--count'),'1');
  assert.equal(JSON.parse(run('--list'))[0].id,x.id);
  run('--report',x.id,'ok');assert.equal(run('--count'),'0');
  run('--report',x.id,'fail');assert.equal(JSON.parse(run('--due'))[0].name,x.name);
  assert.equal(run('--summary').includes(x.name),false);
});

test('held work is operational until another report supersedes it, independently of expiry',()=>{
  const x=item({hours:24,interval:0,expiry:M.add(day,-1)});
  let db=M.report(sample(x),x.id,'held',now);
  assert.equal(M.summary(db,now).held,1);
  assert.equal(M.summary(db,now).attention,1);
  assert.deepEqual(M.history(db),[]);
  const retry=new Date(+now+5000);
  db=M.report(db,x.id,'ok',retry);
  assert.equal(M.summary(db,retry).checkProblems,0);
  assert.equal(M.summary(db,retry).urgent,1);
  assert.equal(M.summary(db,retry).historicalFailures,1);
  assert.equal(M.history(db,retry)[0].outcome,'Later passed');
  assert.equal(M.validate(db).history[1].serviceId,x.id);
});
test('a failed check stays current with an old timestamp and with a truncated history',()=>{
  const x=item({hours:12,interval:0});
  const db=M.report(sample(x),x.id,'fail',now);
  const late=new Date(+now+40*86400000);
  assert.equal(M.summary(db,late).checkProblems,1);
  assert.equal(M.summary({...db,history:[]},late).checkProblems,1);
  assert.equal(M.history(db).length,0);
  assert.equal(M.history(M.report(db,x.id,'fail',late))[0].outcome,'Superseded');
});
test('same names and old backups do not invent recovery',()=>{
  const x=item({hours:24,interval:0}),y={...x,id:randomUUID()};
  let db=M.update(sample(x),'Added',y,now);
  db=M.report(db,x.id,'fail',now);
  db=M.report(db,y.id,'ok',new Date(+now+2000));
  assert.deepEqual(M.history(db),[]);
  db=M.update(db,'Removed',db.items[0],new Date(+now+5000));
  assert.equal(M.history(db)[0].outcome,'Removed');
  delete db.history[2].serviceId;
  assert.equal(M.history(M.validate(db))[0].outcome,'Legacy record');
  db.history[2].serviceId='bad ID';
  assert.throws(()=>M.validate(db));
});
test('only current problems feed live counts, history survives restore and renaming',()=>{
  const x=item({hours:24,interval:0});
  let db=M.report(sample(x),x.id,'fail',now);
  db=M.update(db,'Updated',{...db.items[0],name:'Renamed'},new Date(+now+1));
  assert.equal(M.history(db).length,0);
  const later=new Date(+now+2000);
  db=M.report(db,x.id,'ok',later);
  const restored=M.update(M.empty(),'Restored backup',db,later);
  assert.equal(M.history(restored)[0].name,x.name);
  assert.equal(M.summary(restored,later).attention,0);
  assert.equal(M.summary(restored,later).historicalFailures,1);
  assert.throws(()=>M.report(db,x.id,'skip',now));
});
test('CLI separates live issues and prior failures without exposing names in summary',t=>{
  const root=dir(t),x=item({name:'Workshop sensor',interval:0,hours:24});
  storage(root).write(sample(x));
  const run=(...args)=>JSON.parse(execFileSync(process.execPath,[path.resolve(__dirname,'../bin/home-lab-access.js'),...args],{env:{...process.env,CLW_ACCESS_DIR:root},encoding:'utf8'}));
  assert.equal(run('--summary').awaiting,1);
  run('--report',x.id,'held');
  assert.equal(run('--operational')[0].check,'Work held');
  assert.equal(run('--history').length,0);
  run('--report',x.id,'ok');
  assert.equal(run('--operational').length,0);
  assert.equal(run('--history')[0].action,'Check held');
  assert.equal(run('--count'),0);
  assert.equal(JSON.stringify(run('--summary')).includes(x.name),false);
});

test('a current legacy failure is not counted twice and an invalid future pass cannot prove recovery',()=>{
  const x=item({hours:24,interval:0});
  let db=M.report(sample(x),x.id,'fail',now);
  const earlier=M.report(db,x.id,'ok',new Date(+now+99999));
  assert.notEqual(M.history(earlier,now)[0].outcome,'Later passed');
  delete db.history[0].serviceId;
  assert.deepEqual(M.history(M.validate(db),now),[]);
  assert.equal(M.summary(db,now).checkProblems,1);
});
