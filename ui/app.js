'use strict';
(() => {
const M=window.AccessModel, $=id=>document.getElementById(id);
const native=window.webkit?.messageHandlers?.localAccess;
const paths={
  home:'M3 11 12 3l9 8M5 10v10h14V10M10 20v-6h4v6',
  lab:'M5 3h14v7H5zM5 14h14v7H5zM8 6.5h1M8 17.5h1',
  pulse:'M2 12h4l3-8 5 16 3-8h5',
  all:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  history:'M3 11a9 9 0 1 1 2.6 7M3 5v6h6M12 7v5l3 2',
  data:'M3 6c0-5 18-5 18 0s-18 5-18 0v12c0 5 18 5 18 0V6M3 12c0 5 18 5 18 0',
  lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3M12 15v2',
  cloud:'M8 19a5 5 0 0 1-1-10A6 6 0 0 1 19 11a4 4 0 0 1 0 8H8Z',
  calendar:'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4',
  plus:'M5 12h14M12 5v14',right:'m9 5 7 7-7 7',x:'M6 6l12 12M6 18 18 6',
  edit:'m4 16 13-13 4 4-13 13-5 1zM14 6l4 4',
  arrow:'M4 12h16m-6-6 6 6-6 6',warn:'M12 3 2 20h20L12 3Z M12 9v4m0 3v.1',
  done:'M4 12l5 5 11-11',search:'M18 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 5 6',
  shield:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5zM9 12l2 2 4-5',
  drive:'m3 13 3-9h12l3 9v7H3zM3 13h18m-5 3.5h1',
  radio:'M8 8a6 6 0 0 0 0 8M16 8a6 6 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14M11 12a1 1 0 1 0 2 0 1 1 0 0 0-2 0',
  globe:'M2 12a10 10 0 1 1 20 0 10 10 0 1 1-20 0M2 12h20M12 2q-8 10 0 20 8-10 0-20',
  rotate:'M20 10a8 8 0 0 0-14-4L3 10m0-5v5h5M4 14a8 8 0 0 0 14 4l3-4m0 5v-5h-5',
  bell:'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 20q2 3 4 0',
  export:'M4 16v5h16v-5M12 3v13m-5-5 5 5 5-5'
};
function icon(k,n=18){
  const ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
  for(const [a,b] of Object.entries({width:n,height:n,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':true}))s.setAttribute(a,b);
  p.setAttribute('d',paths[k]||paths.lock);s.append(p);return s;
}
function el(tag,cls,...xs){
  const e=document.createElement(tag);if(cls)e.className=cls;
  for(const x of xs.flat())if(x!==null&&x!==false&&x!==undefined)e.append(x);
  return e;
}
const d=(c,...x)=>el('div',c,...x),p=(...x)=>el('p','',...x), b=t=>el('strong','',t),span=(c,...x)=>el('span',c,...x), h=t=>el('h2','',t);
const badge=(t,n=3)=>span('badge level'+n,t);
function btn(title,action,cls='',symbol){
  const v=el('button',cls,symbol?icon(symbol,17):null,title);v.type='button';v.onclick=action;return v;
}
const $modal=$('dialog');
let timer,busy=false,workspace,example,tab='Overview',query='',area='All',filter='All',selected='',ready=false;
const current=()=>example||workspace;
const uuid=()=>crypto.randomUUID();
const displayDate=s=>s?new Date(s+'T12:00:00Z').toLocaleDateString(undefined,{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'}):'None';
const time=s=>new Date(s).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const explain=s=>p(s);
function notify(message){
  const out=$modal.open?$('error'):$('toast');
  clearTimeout(timer);out.textContent=message;out.hidden=false;
  if(out===$('toast'))timer=setTimeout(()=>out.hidden=true,4700);
}
function close(){if(!busy&&$modal.open)$modal.close()}
function dialog(title,...xs){
  const dismiss=btn('',close,'bare','x');dismiss.setAttribute('aria-label','Close');
  const err=d('error');err.id='error';err.hidden=true;err.setAttribute('role','alert');
  const head=el('h2','',title);head.id='modalTitle';
  $modal.replaceChildren(d('line',head,dismiss),...xs,err);
  if(!$modal.open)$modal.showModal();
  $modal.scrollTop=0;
}
$modal.oncancel=e=>{if(busy)e.preventDefault()};
function session(){
  if(native)return null;
  if(location.hash){
    const k=location.hash.substring(1);
    history.replaceState(null,'',location.pathname);
    if(/^[a-f0-9]{64}$/.test(k))sessionStorage.setItem('access-session',k);
  }
  return sessionStorage.getItem('access-session');
}
let key;
async function exchange(value){
  if(native)return M.validate(JSON.parse(await native.postMessage(value?{op:'save',data:JSON.stringify(value)}:{op:'read'})));
  if(!key)throw Error('Use the private link printed by home-lab-access.');
  const r=await fetch('/workspace',{method:value?'PUT':'GET',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:value?JSON.stringify(value):undefined,cache:'no-store',redirect:'error'});
  const data=await r.json();
  if(!r.ok)throw Error(data.error||'Reopen the private link from your terminal.');
  return M.validate(data);
}
async function commit(create,message,id){
  if(busy)return;
  busy=true;
  try{
    const next=create();
    if(example)example=next;
    else workspace=await exchange(next);
    if(id!==undefined)selected=id;
    busy=false;close();render();notify(example?'Example only • '+message:message);
    if(native&&!example)reminders('refresh');
  }catch(e){notify(e.message||'Could not save this change.')}finally{busy=false}
}
function change(action,x,message=action){return commit(()=>M.update(current(),action,x),message,action==='Removed'?'':x.id)}
function mark(x,signal){return commit(()=>M.report(current(),x.id,signal),'Check-in recorded',x.id)}
function go(to,scope='All'){
  tab=to;area='All';filter=scope;selected='';query='';render();window.scrollTo(0,0);$('main').scrollTop=0;
}
function sample(){
  if(example){example=null;go('Overview');return}
  const today=M.localDay();example=M.empty();
  for(const [i,a,c,r] of [[3,-2,0,-1],[0,6,0,2],[2,11,0,-1],[7,null,26,-1],[1,45,0,-1],[4,71,0,-1],[6,133,0,-1]]){
    const row={...M.fresh(uuid(),M.presets[i]),expiry:a===null?'':M.add(today,a),hours:c,interval:0,step:r,owner:['Household','Workshop','Operations'][i%3]};
    if(c){row.signal='ok';row.last=new Date(Date.now()-1800000).toISOString()}
    example=M.update(example,'Added',row,new Date(Date.now()-(i+1)*3600000));
  }
  const backup=example.items.find(x=>x.kind==='Scheduled job');
  const storage=example.items.find(x=>x.name==='Backup storage');
  example=M.update(example,'Updated',{...storage,hours:26},new Date(Date.now()-30*3600000));
  example=M.report(example,storage.id,'fail',new Date(Date.now()-27*3600000));
  example=M.report(example,storage.id,'ok',new Date(Date.now()-2*3600000));
  example=M.report(example,backup.id,'held',new Date(Date.now()-15*60000));
  example.history.sort((a,b)=>b.at.localeCompare(a.at));go('Overview');
}
function render(){
  if(!current())return;
  const nav=[['Overview','all'],['Rotations','rotate'],['Check-ins','pulse'],['Activity','history'],['Data & privacy','data']];
  $('nav').replaceChildren(...nav.map(([name,glyph])=>{
    const v=btn(name,()=>go(name),name===tab?'active':'',glyph);
    v.setAttribute('aria-label',name);
    if(name===tab)v.setAttribute('aria-current','page');
    if(name==='Check-ins'){
      const count=M.summary(current()).checkProblems;
      if(count)v.append(span('bubble',count));
    }
    if(name==='Rotations'&&current().items.some(x=>x.step>=0))v.append(span('bubble',current().items.filter(x=>x.step>=0).length));
    return v;
  }));
  $('private').replaceChildren(btn(example?'Close example':'Try example',sample,'try',example?'x':'lab'),d('local',icon('lock',14),'Stored on this device'));
  $('demo').replaceChildren(...(example?[d('demo',span('',b('Example workspace'),'  •  Changes disappear when you exit.'),btn('Exit example',sample,'small'))]:[]));
  const headings={'Overview':'Service overview','Rotations':'Rotations','Check-ins':'Service check-ins','Activity':'Activity','Data & privacy':'Data & privacy'};
  const sub={'Overview':'Keep track of renewals and access reviews.','Rotations':'Work through each replacement before you retire old access.','Check-ins':'Current issues count services. History keeps earlier failed and held reports.','Activity':'The last 250 changes saved in this workspace.','Data & privacy':'Your workspace stays on this device.'};
  $('heading').replaceChildren(d('',el('h1','',headings[tab]),p(sub[tab])));
  if(!['Data & privacy','Activity'].includes(tab))$('heading').append(btn('Add service',()=>edit(), 'primary','plus'));
  $('body').replaceChildren();
  if(tab==='Data & privacy'){privacy();return}
  if(tab==='Activity'){
    const list=current().history;
    $('body').append(list.length?d('card events',list.map(r=>d('event',span('tile',icon('history')),d('',b(r.action),p(r.name)),span('muted',time(r.at))))):empty('No activity yet','Changes and check-ins will appear here.'));return;
  }
  if(!current().items.length&&tab!=='Check-ins'){start();return}
  if(tab==='Overview'){
    const s=M.summary(current());
    const chips=[['All','Services',s.total,'lab'],['Urgent','Urgent',s.urgent,'warn'],['Upcoming','Due soon',s.upcoming,'calendar'],['On track','On track',s.onTrack,'shield']];
    $('body').append(d('metrics',chips.map(([key,label,n,glyph])=>{
      const v=btn('',()=>{filter=key;selected='';render()},'metric m'+glyph+(filter===key?' chosen':''));
      v.setAttribute('aria-pressed',filter===key);v.append(d('metricLabel',icon(glyph),label),b(n));return v;
    })));
  }
  const counts=M.summary(current());
  const tracked=current().items.filter(x=>x.hours).length;
  if(tab==='Overview'&&(tracked||counts.historicalFailures)){
    const strip=d('checkStrip',d('checkIntro',icon('pulse'),b('Check-ins')),
      btn('Current issues · '+counts.checkProblems,()=>go('Check-ins','Current'),'checkLink'+(counts.checkProblems?' attention':'')),
      btn('History · '+counts.historicalFailures,()=>go('Check-ins','History'),'checkLink','history'));
    if(counts.awaiting)strip.append(btn('Awaiting first report · '+counts.awaiting,()=>go('Check-ins'),'checkLink'));
    $('body').append(strip);
  }
  if(tab==='Check-ins'){
    const nav=d('checkFilters');
    for(const [key,title,n] of [['All','All checks',tracked],['Current','Current issues',counts.checkProblems],['History','History',counts.historicalFailures]]){
      const button=btn('',()=>go('Check-ins',key),key===filter?'chosen':'');
      button.append(title,span('count',n));button.setAttribute('aria-pressed',String(key===filter));nav.append(button);
    }
    $('body').append(nav);
    if(filter==='History'){
      const rows=M.history(current());
      const stamp=at=>new Date(at).toLocaleString(undefined,{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
      $('body').append(p('Earlier problems in the last 250 events. A later pass records a recovery at that time. Older backups may lack a service ID.'),
        rows.length?d('card pastList',rows.map(event=>d('pastRow',span('tile',icon('history')),
          d('pastName',b(event.name),p(event.action+' · '+stamp(event.at))),span('pastOutcome',event.outcome)))) :
          empty('No earlier problems','When a new check replaces a failed or held report, the earlier event appears here.'));
      return;
    }
    if(filter==='Current'&&!counts.checkProblems){
      $('body').append(empty('No current check issues',counts.awaiting?counts.awaiting+' awaiting a first report. Check dates separately in Overview.':
        'Expiry dates and access reviews remain in Overview.',btn('View all checks',()=>go('Check-ins'),'primary')));
      return;
    }
  }
  const text=el('input','search'); text.type='search';text.placeholder='Find a service or owner';text.value=query;text.setAttribute('aria-label','Find a service or owner');
  text.oninput=()=>{query=text.value;selected='';listView()};
  const tabs=d('areas', ['All',...M.areas].map(name=>btn(name,()=>{area=name;selected='';render()},name===area?'sel':'')));
  const target=d('content');target.id='results';
  $('body').append(d('tools',tabs,d('searchbox',icon('search',17),text)),target);
  listView();
}
function empty(title,message,cta){return d('card empty',span('tile',icon('all',24)),h(title),p(message),cta)}
function start(){
  $('body').append(d('start',d('intro',span('eyebrow','FIRST SERVICE'),el('h2','','What keeps your setup running?'),p('Choose a starting point, then enter a date and the automations that rely on it. Keep passwords and keys in your vault.'),btn('Explore an example',sample,'ghost','arrow')),d('art',icon('home',54),icon('rotate',34),icon('lab',54))),
    d('line',h('Service templates'),btn('Start blank',()=>edit(),'link','plus')),d('templates',M.presets.map(t=>{
      const v=btn('',()=>edit(undefined,t),'template');v.append(span('tile '+t.area,icon(t.icon,21)),d('caption',b(t.name),p(t.kind+' · '+t.area)),icon('right',16));return v;
    })));
}
function listView(){
  const now=new Date();
  const rows=current().items.map(x=>({x,s:M.status(x,now)})).filter(({x,s})=>
    (!query||[x.name,x.kind,x.uses,x.owner].join(' ').toLowerCase().includes(query.toLowerCase()))&&(area==='All'||area===x.area)
    && (tab!=='Rotations'||x.step>=0)&&(tab!=='Check-ins'||x.hours)
    && (filter==='All'||(filter==='Current'&&s.critical)||(filter==='Urgent'&&s.rank===0)||(filter==='Upcoming'&&s.soon)||(filter==='On track'&&s.rank===3)))
    .sort((a,b)=>a.s.rank-b.s.rank||(a.s.days??Infinity)-(b.s.days??Infinity)||a.x.name.localeCompare(b.x.name));
  const dest=$('results');
  if(!rows.length){
    const reset=area!=='All'||query||filter!=='All';
    dest.replaceChildren(empty(reset?'No matching services':tab==='Rotations'?'No rotations in progress':'No check-ins configured',
      reset?'Try a different search or filter.':tab==='Rotations'?'Choose a service in Overview and start its rotation.':'Edit a service and set the maximum hours between check-ins.',
      btn(reset?'Clear filters':'Open overview',()=>go(reset?tab:'Overview'),'primary')));return;
  }
  const active=rows.find(o=>o.x.id===selected)||rows[0];
  selected=active.x.id;
  const list=d('card list',d('listHead',span('',tab==='Check-ins'?'Monitored services':'Services',span('count',rows.length)),span('muted',tab==='Check-ins'?'Latest check':'Next action')));
  for(const {x,s} of rows){
    const v=btn('',()=>{selected=x.id;listView();if(innerWidth<950)$('details').scrollIntoView({block:'nearest'})},'service '+(x.id===selected?'selected':''));
    v.setAttribute('aria-pressed',String(x.id===selected));
    const glyph=M.presets.find(t=>t.name===x.name)?.icon||({Home:'home',Lab:'lab',Shared:'globe'})[x.area];
    const check=tab==='Check-ins';
    v.append(span('tile '+x.area,icon(glyph,19)),d('caption',b(x.name),p(x.area+' · '+x.kind)),
      d('status',badge(check?s.check:s.label,check?(s.critical?0:x.last?3:1):s.rank),span('muted',check?(x.last?time(x.last):'No report'):s.date?s.type+' · '+s.timing:s.check)));
    list.append(v);
  }
  const panel=details(active.x,active.s);panel.id='details';
  dest.replaceChildren(list,panel);
}
function details(x,s){
  const panel=d('card details',d('line',span('eyebrow',x.area+' / '+x.kind),btn('Edit',()=>edit(x),'bare','edit')),h(x.name),badge(s.label,s.rank));
  const fact=(name,value)=>d('fact',span('muted',name),b(value));
  panel.append(d('facts',fact('Expires',displayDate(x.expiry)),fact('Next review',displayDate(s.review)),fact('Owner',x.owner||'Unassigned')));
  if(x.uses)panel.append(d('note',span('muted','Used by'),p(x.uses)));
  if(x.check)panel.append(d('note',span('muted','How to verify'),p(x.check)));
  if(x.hours){
    panel.append(d('note',span('muted','Expected every '+x.hours+'h'),p(s.check+(x.last?' · '+time(x.last):'')),
      d('group checkButtons',btn('Passed',()=>mark(x,'ok'),'small','done'),btn('Failed',()=>mark(x,'fail'),'small','x'),btn('Held',()=>mark(x,'held'),'small','lock'))));
  }
  const actions=d('actions');
  if(x.step<0){
    actions.append(btn('Start rotation',()=>change('Started rotation',{...x,step:0}),'primary','rotate'));
    if(x.expiry)actions.append(btn('Record renewal',()=>finish(x,false)));
    if(x.interval)actions.append(btn('Record review',()=>confirmAction('Record a review?', 'This moves the review date to '+displayDate(M.add(M.localDay(),x.interval))+'. The provider expiry stays unchanged.', 'Record review',()=>change('Review recorded',{...x,since:M.localDay()}))));
  }else{
    const block=d('steps',d('line',b('Rotation checklist'),span('muted',x.step+' / '+M.steps.length)));
    M.steps.forEach((t,i)=>block.append(d('step '+(i<x.step?'checked':i===x.step?'next':''),span('index',i<x.step?icon('done',14):String(i+1)),span('',t))));
    panel.append(block);
    if(x.step<M.steps.length)actions.append(btn('Confirm step '+(x.step+1),()=>change('Checked replacement',{...x,step:x.step+1},'Step recorded'),'primary','done'));
    else actions.append(btn('Finish rotation',()=>finish(x,true),'primary','done'));
    actions.append(btn('Cancel rotation',()=>confirmAction('Cancel this rotation?','Clears local checklist progress. Changes you made at the provider must be handled there.','Cancel rotation',()=>change('Cancelled rotation',{...x,step:-1})),'bare'));
  }
  panel.append(actions,p('You make changes at the provider. This app records your progress.'));
  return panel;
}
function field(label,type,value,opts={}){
  const v=el(type==='select'?'select':'input','');
  if(type==='select')for(const k of opts.list)v.append(new Option(k,k));
  else v.type=type;
  v.autocomplete='off';v.spellcheck=false;
  for(const key of ['required','min','max','placeholder','maxLength'])if(opts[key]!==undefined)v[key]=opts[key];
  v.value=String(value);
  const wrap=el('label',opts.wide?'full':'',span('',label),v);
  return {v,wrap};
}
function confirmAction(title,msg,call,fn,danger=false){
  dialog(title,p(msg),d('footer',btn('Go back',close),btn(call,fn,danger?'danger':'primary')));
}
function finish(x,rotation){
  const f=field('New expiry date','date','',{required:!!x.expiry,min:M.add(M.localDay(),1)});
  const save=()=>{
    if(!f.v.reportValidity())return;
    change(rotation?'Completed rotation':'Renewed',{...x,step:-1,since:rotation?M.localDay():x.since,expiry:f.v.value});
  };
  dialog(rotation?'Finish rotation':'Record renewal',p(rotation?'Record the new date after you have verified the change. This also restarts the review interval.':'Use the new date shown by your provider. Your review interval stays unchanged.'),f.wrap,d('footer',btn('Cancel',close),btn('Save dates',save,'primary')));
}
function edit(existing,template){
  const row=existing||M.fresh(uuid(),template);
  const form=el('form','fields'),inputs={};
  function bind(key,label,type,opts={}){
    const {v,wrap}=field(label,type,row[key],opts);inputs[key]=v;v.name=key;form.append(wrap);
  }
  bind('name','Service name','text',{required:true,maxLength:64,wide:true,placeholder:'Example: greenhouse sensor bridge'});
  bind('area','Workspace','select',{list:M.areas});
  bind('kind','Access type','select',{list:M.kinds});
  bind('expiry','Provider expiry, if known','date',{min:'1900-01-01',max:'2199-12-31'});
  bind('lead','Warn this many days ahead','number',{required:true,min:0,max:365});
  bind('since','Last review or start date','date',{required:true,min:'1900-01-01',max:M.localDay()});
  bind('interval','Review every N days','number',{required:true,min:0,max:3650});
  bind('hours','Hours between check-ins','number',{required:true,min:0,max:8760});
  bind('owner','Owner or team','text',{maxLength:40,placeholder:'Optional'});
  bind('uses','Which devices or jobs rely on it?','text',{wide:true,maxLength:140,placeholder:'Short labels, separated by commas'});
  bind('check','How will you verify the replacement?','text',{wide:true,maxLength:180,placeholder:'Example: confirm a fresh reading arrived'});
  form.append(d('full muted','Set an interval to 0 to turn it off. Set at least one expiry, review interval or check-in interval.'));
  if(!existing&&!template){
    const pick=field('Start with a template','select','Blank',{wide:true,list:['Blank',...M.presets.map(t=>t.name)]});
    pick.v.onchange=()=>{
      const t=M.fresh(row.id,M.presets.find(p=>p.name===pick.v.value));
      for(const key of ['name','area','kind','uses','check','interval','hours'])inputs[key].value=t[key];
    };
    form.prepend(pick.wrap);
  }
  const save=el('button','primary',existing?'Save changes':'Add service');save.type='submit';
  const remove=existing?btn('Remove',()=>confirmAction('Remove '+row.name+'?','Removes the service from this workspace. Its name remains in recent activity until cleared.','Remove service',()=>change('Removed',row),true),'bare red'):null;
  form.append(d('footer full',remove,btn('Cancel',close),save));
  form.onsubmit=e=>{
    e.preventDefault();
    const item={...row};
    for(const [name,v] of Object.entries(inputs))item[name]=v.type==='number'?Number(v.value):v.value;
    if(!item.hours){item.last='';item.signal=''}
    if(!existing){tab='Overview';filter=area='All';query=''}
    change(existing?'Updated':'Added',item,'Saved '+item.name);
  };
  dialog(existing?'Edit service':'Add a service',p('Enter labels and dates only. Leave keys, passwords and URLs out.'),form);
  inputs.name.focus();
}
async function download(ext){
  try{
    const data=ext==='json'?JSON.stringify(current()):M.calendar(current().items);
    if(native){await native.postMessage({op:'export',ext,data});return}
    const a=el('a','');a.download='cloudlab-access-'+M.localDay()+'.'+ext;
    a.href=URL.createObjectURL(new Blob([data],{type:ext==='json'?'application/json':'text/calendar'}));
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  }catch(e){notify(e.message||'Export failed.')}
}
async function restore(input){
  try{
    let raw;
    if(native){raw=await native.postMessage({op:'import'});if(!raw)return}
    else {
      const file=input.files[0];if(!file)return;
      if(file.size>2097152)throw Error('Choose a backup under 2 MB.');
      raw=await file.text();input.value='';
    }
    const backup=M.validate(JSON.parse(raw));
    confirmAction('Replace this workspace?', 'This backup contains '+backup.items.length+' services. It will replace all '+current().items.length+' current services and their history. Export a backup first if you want to keep them.', 'Replace workspace',()=>commit(()=>M.update(current(),'Restored backup',backup),'Backup restored',''),true);
  }catch{notify('Choose an intact CloudLab Works Access JSON backup under 2 MB.')}
}
async function reminders(mode){
  try{
    const dates=[];
    for(const row of workspace.items){
      for(const date of [row.expiry,M.status(row).review].filter(Boolean)){
        dates.push(date,M.add(date,-row.lead));
      }
    }
    const result=await native.postMessage({op:'reminders',mode,dates:[...new Set(dates)].sort()});
    if($('reminderStatus'))$('reminderStatus').textContent=result;
  }catch{if($('reminderStatus'))$('reminderStatus').textContent='Check notification permissions in System Settings.'}
}
function privacy(){
  const file=el('input','');file.type='file';file.accept='.json';file.hidden=true;file.onchange=()=>restore(file);
  const page=d('settings',d('card setting',h('Move or back up your data'),p('Backup files include service labels, dates, check-ins and activity in plain text. Store them privately. Restoring replaces this workspace.'),
    d('group',btn('Export backup',()=>download('json'),'','export'),btn('Restore backup',()=>native?restore():file.click()),file)),
    d('card setting',h('Calendar reminders'),p('Export a snapshot of upcoming deadlines and warning dates. Calendar entries include service names. Replace old entries after dates change.'),btn('Export calendar',()=>download('ics'),'','calendar')));
  if(native&&!example){
    const status=p('Checking reminders…');status.id='reminderStatus';
    page.append(d('card setting',h('Mac notifications'),p('Schedule generic reminders for the next 60 distinct warning and due dates at 9 AM. Reopen the app to refill the schedule. Check-ins appear in the dashboard only.'),status,d('group',btn('Enable',()=>reminders('enable'),'','bell'),btn('Turn off',()=>reminders('disable')))));
    reminders('refresh');
  }
  if(!native)page.append(d('card setting',h('Local automation'),p('Use the installed command on this computer. The count can feed a dashboard or a Home Assistant sensor. Report a job result using its ID from the list.'),el('pre','','home-lab-access --count\nhome-lab-access --list\nhome-lab-access --report ID ok\nhome-lab-access --report ID fail')));
  page.append(d('card setting',h('Privacy policy'),p('CloudLab Works Access stores labels, dates and activity on this computer. There is no account, telemetry or provider connection. CloudLab Works receives none of this data. Exported files and calendars follow the privacy settings of the destinations you choose.'),
    p('Never enter credentials. Service names and operational details can still be sensitive. Remove individual services in Edit or clear this workspace. Clearing it leaves external backups and calendar entries alone.'),
    p('CloudLab Works · cloudlabworks.dev/contact · Version 0.2.0'),
    btn('Clear workspace',()=>confirmAction('Clear this workspace?','All local services and activity will be removed. Export a backup first if you need to restore them.', 'Clear everything',()=>commit(()=>({...M.empty(),rev:current().rev+1}),'Workspace cleared',''),true),'red')));
  $('body').append(page);
}
async function refresh(){
  if(busy||example||$modal.open||document.hidden)return;
  const before=workspace;
  try{
    const next=await exchange();
    if(busy||example||$modal.open||workspace!==before)return;
    if(!ready||next.rev!==workspace.rev||!document.activeElement?.matches('input,select')){
      workspace=next;ready=true;render();
    }
  }catch(e){notify(e.message||'Reopen the workspace.')}
}
async function init(){
  try{
    key=session();workspace=await exchange();ready=true;render();if(native)reminders('refresh');
    setInterval(refresh,60000);
    document.addEventListener('visibilitychange',refresh);
  }catch(e){
    $('heading').replaceChildren(el('h1','','Workspace unavailable'));
    $('body').replaceChildren(empty('Unable to load local data',e.message||'Check your workspace permissions.',btn('Retry',init,'primary')));
  }
}
document.addEventListener('keydown',e=>{
  if(ready&&(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='n'&&!$modal.open){e.preventDefault();edit()}
});
window.newService=()=>{if(ready&&!$modal.open)edit()};
window.showSettings=()=>{if(ready&&!$modal.open)go('Data & privacy')};
init();
})();
