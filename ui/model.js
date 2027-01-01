/* Shared by the desktop app, local browser and CLI. Dates are local calendar days. */
'use strict';
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object') module.exports = api;
  else root.AccessModel = api;
})(globalThis, function () {
  const areas = ['Home','Lab','Shared'];
  const kinds = ['API token','OAuth client','Certificate','Password','Access key','Subscription','Access review','Scheduled job'];
  const actions = ['Added','Updated','Started rotation','Checked replacement','Completed rotation','Cancelled rotation','Review recorded','Check passed','Check failed','Check held','Renewed','Removed','Restored backup'];
  const steps = [
    'Make a recovery plan and confirm who uses this service.',
    'Prepare the replacement in the provider and store it in your vault.',
    'Update each dependent and verify a real run with the replacement.',
    'Confirm the old access is retired or no longer in use.'
  ];
  const presets = [
    ['Home Assistant','Home','API token','Dashboards, automations','Check a dashboard and trigger a harmless test automation.','home'],
    ['MQTT broker','Home','Password','Bridge, sensors','Confirm a subscriber receives a new reading after reconnecting.','radio'],
    ['Smart home cloud','Home','OAuth client','Device integration','Check both a fresh device event and the scheduled refresh.','cloud'],
    ['Reverse proxy','Lab','Certificate','HTTPS services','Confirm a client sees the new certificate on each hostname.','shield'],
    ['Backup storage','Lab','Access key','Nightly backup','Verify the next upload and restore a test file.','drive'],
    ['DNS provider','Shared','API token','DNS updater, certificate renewal','Verify the updater and the next renewal check.','globe'],
    ['Domain registration','Shared','Subscription','Public services','Confirm the new expiry with your registrar.','calendar'],
    ['Scheduled backup','Lab','Scheduled job','Backup destination','Confirm completion and test a sample restore.','pulse']
  ].map(([name,area,kind,uses,check,icon]) => ({name,area,kind,uses,check,icon}));
  const issue = message => {throw new Error(message)};
  const DAY = 86400000;
  const pad = n => String(n).padStart(2,'0');
  const localDay = (now=new Date()) => [now.getFullYear(),pad(now.getMonth()+1),pad(now.getDate())].join('-');
  const dayNum = value => {
    if(typeof value !== 'string' || !/^(?:19|20|21)\d\d-\d\d-\d\d$/.test(value)) issue('Enter a date between 1900 and 2199.');
    const d = new Date(value+'T00:00:00Z');
    if(!Number.isFinite(+d) || d.toISOString().slice(0,10)!==value) issue('Check the calendar date.');
    return +d/DAY;
  };
  const add = (date,n) => new Date((dayNum(date)+n)*DAY).toISOString().slice(0,10);
  const num = (v,min,max,what) => {
    if(!Number.isInteger(v)||v<min||v>max) issue(what+' must be a whole number from '+min+' to '+max+'.');
    return v;
  };
  function text(value,max,required=false){
    if(typeof value!=='string' || value.length>max || (required && !value.trim()) || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value)) issue('Check the field length and remove line breaks.');
    if(/(?:-----BEGIN|(?:https?|mqtts?):\/\/|bearer\s+\S+|(?:password|secret|token|key)\s*[:=]\s*\S|(?:gh[pousr]_|npm_|sk-|AKIA|eyJ)[\w.-]{10,}|[A-Za-z0-9_+\/=-]{32,})/i.test(value)) issue('Use short labels only. Remove links, keys, tokens and passwords.');
    return value.trim();
  }
  function keys(value, allowed){
    if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!allowed.includes(k))) issue('Unexpected data. Use a backup created by this app.');
  }
  function choice(v,list){
    if(!list.includes(v)) issue('Select a valid option.');
    return v;
  }
  function stamp(v){
    if(v==='')return '';
    if(typeof v!=='string'||!Number.isFinite(Date.parse(v))||new Date(v).toISOString()!==v) issue('Invalid timestamp.');
    return v;
  }
  function ident(v){
    if(typeof v!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v)) issue('Invalid record identifier.');
    return v;
  }
  function item(v){
    keys(v,['id','name','kind','area','uses','check','owner','expiry','since','interval','lead','step','hours','last','signal']);
    const row = {
      id:ident(v.id),name:text(v.name,64,true),area:choice(v.area,areas),kind:choice(v.kind,kinds),
      owner:text(v.owner,40),uses:text(v.uses,140),check:text(v.check,180),
      expiry:v.expiry, since:v.since,interval:num(v.interval,0,3650,'Review interval'),
      lead:num(v.lead,0,365,'Warning time'), step:num(v.step,-1,steps.length,'Progress'),
      hours:num(v.hours,0,8760,'Check interval'),last:stamp(v.last),signal:choice(v.signal,['','ok','fail','held'])
    };
    dayNum(row.since);
    if(row.expiry!=='')dayNum(row.expiry);
    if(!row.expiry&&!row.interval&&!row.hours) issue('Set an expiry date, review interval or check-in interval.');
    if(row.interval)dayNum(add(row.since,row.interval));
    if(!!row.signal!==!!row.last)issue('Incomplete check-in.');
    return row;
  }
  const empty = () => ({format:1,rev:0,items:[],history:[]});
  function validate(v){
    keys(v,['format','rev','items','history']);
    if(v.format!==1||!Array.isArray(v.items)||v.items.length>500||!Array.isArray(v.history)||v.history.length>250) issue('Use a version 1 backup with up to 500 services and 250 events.');
    const ids=new Set();
    const items=v.items.map(x=>{
      const row=item(x);
      if(ids.has(row.id))issue('Duplicate service identifier.');
      ids.add(row.id);
      return row;
    });
    const history=v.history.map(x=>{
      keys(x,['at','name','action','serviceId']);
      if(!x.at)issue('Missing event time.');
      const event={at:stamp(x.at),name:text(x.name,64,true),action:choice(x.action,actions)};
      if(x.serviceId!==undefined)event.serviceId=ident(x.serviceId);
      return event;
    });
    return {format:1,rev:num(v.rev,0,2147483646,'Revision'),items,history};
  }
  const fresh = (id,template={},today=localDay())=>({
    id,name:template.name||'',area:template.area||'Home',kind:template.kind||'API token',uses:template.uses||'',
    check:template.check||'',owner:'',expiry:'',since:today,interval:template.kind==='Scheduled job'?0:90,
    lead:14,step:-1,hours:template.kind==='Scheduled job'?26:0,last:'',signal:''
  });
  function update(state, action, row, now=new Date()){
    const copy=validate(state);
    let name;
    if(action==='Restored backup'){
      const from=validate(row);
      copy.items=from.items;
      copy.history=from.history;
      name='Workspace';
    }else{
      const x=item(row);
      const index=copy.items.findIndex(r=>r.id===x.id);
      if(index===-1&&action!=='Added')issue('Service no longer exists.');
      if(index!==-1&&action==='Added')issue('Service already exists.');
      const old=copy.items[index];
      if(old){
        if(action==='Started rotation'&&(old.step!==-1||x.step!==0))issue('Rotation already in progress.');
        if(action==='Checked replacement'&&(old.step<0||x.step!==old.step+1))issue('Check the steps in order.');
        if(action==='Completed rotation'&&(old.step!==steps.length||x.step!==-1))issue('Finish the checklist first.');
        if(action==='Review recorded'&&old.step>=0)issue('Finish the rotation first.');
        if(['Renewed','Completed rotation'].includes(action) && old.expiry && (!x.expiry||x.expiry<=localDay(now)))issue('Enter the new future expiry date.');
        if(action==='Removed')copy.items.splice(index,1);
        else copy.items[index]=x;
      } else copy.items.push(x);
      name=x.name;
    }
    const event={at:now.toISOString(),name,action};
    if(['Check failed','Check held','Check passed'].includes(action))event.serviceId=row.id;
    copy.history.unshift(event);
    copy.history.length=Math.min(250,copy.history.length);
    copy.rev++;
    return validate(copy);
  }
  function report(state,id,value,now=new Date()){
    const row=state.items.find(x=>x.id===id);
    if(!row||!row.hours) issue('Select a service with check-ins enabled.');
    choice(value,['ok','fail','held']);
    return update(state,{ok:'Check passed',fail:'Check failed',held:'Check held'}[value],{...row,last:now.toISOString(),signal:value},now);
  }
  function status(x,now=new Date()){
    const today=localDay(now);
    const review=x.interval?add(x.since,x.interval):'';
    const date=[review,x.expiry].filter(Boolean).sort()[0]||'';
    const days=date?dayNum(date)-dayNum(today):null;
    const type=!date?'':date===x.expiry?'Expiry':'Review';
    const age=x.last?(+now-Date.parse(x.last))/3600000:null;
    const check=!x.hours?'':x.signal==='fail'?'Check failed':x.signal==='held'?'Work held':!x.last?'Awaiting check':age<0?'Check time invalid':age>=x.hours?'Check overdue':'Check passed';
    const critical=!!check&&!['Check passed','Awaiting check'].includes(check);
    const overdue=!!date&&days<=0;
    const soon=!!date&&days>0&&days<=x.lead;
    const working=x.step>=0;
    const rank=critical||overdue?0:working||check==='Awaiting check'?1:soon?2:3;
    const timing=!date?'':days===0?'Today':days<0?(-days)+'d overdue':days===1?'Tomorrow':'In '+days+' days';
    const label=critical?check:overdue?(days===0?type+' today':type==='Expiry'?'Expired':'Review overdue'):working?'Rotating':check==='Awaiting check'?check:soon?type+' soon':'On track';
    return {date,days,type,review,timing,check,rank,label,working,overdue,critical,soon};
  }
  // Current problems come only from the latest service state. The bounded log
  // can be truncated, restored, or contain old names, so it never drives alerts.
  function history(state,now=new Date()){
    const byId=new Map(state.items.map(x=>[x.id,x]));
    const seen=new Set(),old=[];
    // An exact, unique match lets us avoid listing the current report a second
    // time on upgrade. Never join older events to a service just by its name.
    const key=(name,at,signal)=>JSON.stringify([name,at,signal]);
    const last=new Map();
    for(const x of state.items)if(x.hours&&x.last){
      const k=key(x.name,x.last,x.signal);
      last.set(k,last.has(k)?null:x);
    }
    for(const event of state.history){
      if(!['Check failed','Check held'].includes(event.action))continue;
      const kind=event.action==='Check failed'?'fail':'held';
      const row=event.serviceId?byId.get(event.serviceId):last.get(key(event.name,event.at,kind));
      if(row?.hours && row.signal===kind && row.last===event.at && !seen.has(row.id)){
        seen.add(row.id);
        continue;
      }
      // Version 0.1 events have no stable ID. Do not infer a recovery from a name.
      const passed=row?.hours && row.signal==='ok' && row.last>event.at && Date.parse(row.last)<=+now;
      const outcome=!event.serviceId?'Legacy record':!row?'Removed':!row.hours?'Monitoring off':
        passed?'Later passed':row.last>event.at?'Superseded':'Earlier report';
      old.push({...event,outcome});
    }
    return old;
  }
  function summary(state,now=new Date()){
    const all=state.items.map(x=>status(x,now));
    const count=fn=>all.filter(fn).length;
    return {total:all.length,attention:count(s=>s.rank<3),urgent:count(s=>s.rank===0),upcoming:count(s=>s.soon),rotating:count(s=>s.working),checkProblems:count(s=>s.critical),
      held:count(s=>s.check==='Work held'),awaiting:count(s=>s.check==='Awaiting check'),
      historicalFailures:history(state,now).length,onTrack:count(s=>s.rank===3)};
  }
  function calendar(items,now=new Date()){
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//CloudLab Works//Access//EN','CALSCALE:GREGORIAN'];
    const safe = value => value.replace(/[\\,;]/g,c=>'\\'+c);
    const iso = d=>d.replace(/-/g,'');
    let count=0;
    for(const x of items){
      const {review}=status(x,now);
      for(const [kind,day] of [['Expiry',x.expiry],['Review',review]]){
        if(!day||day<localDay(now))continue;
        const alert=add(day,-x.lead);
        const start=alert<localDay(now)?localDay(now):alert;
        const event=(date,prefix)=> {
          count++;
          lines.push('BEGIN:VEVENT','UID:'+x.id+'-'+kind+'-'+prefix+'-'+iso(day)+'@access.cloudlabworks.dev',
            'DTSTAMP:'+now.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,''),
            'DTSTART;VALUE=DATE:'+iso(date),'DTEND;VALUE=DATE:'+iso(add(date,1)),
            'SUMMARY:'+safe((prefix==='lead'?'Plan '+kind.toLowerCase()+' for '+day:kind)+' • '+x.name),'TRANSP:TRANSPARENT','END:VEVENT');
        };
        if(start<day)event(start,'lead');
        event(day,'due');
      }
    }
    if(!count)issue('No current or future dates to export.');
    lines.push('END:VCALENDAR');
    return lines.map(l=>{
      let res='',bytes=0;
      for(const char of l){
        const n=new TextEncoder().encode(char).length;
        if(bytes+n>75){res+='\r\n ';bytes=1}
        res+=char;bytes+=n;
      }return res;
    }).join('\r\n')+'\r\n';
  }
  return {areas,kinds,steps,presets,localDay,dayNum,add,empty,fresh,item,validate,status,history,summary,update,report,calendar};
});
