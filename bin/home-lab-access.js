#!/usr/bin/env node
'use strict';
const {spawn}=require('node:child_process');
const {storage,serve}=require('../lib/local');
const {status,history,summary,report,calendar}=require('../ui/model');
const help = 'CloudLab Works Home/Lab Access Control\n\n'+
  '  home-lab-access                     Open the local dashboard\n'+
  '  home-lab-access --no-open           Print a private link instead\n'+
  '  home-lab-access --summary           Output JSON counts without labels\n'+
  '  home-lab-access --count             Print number needing attention\n'+
  '  home-lab-access --due               Output due and flagged services as JSON\n'+
  '  home-lab-access --list              List service IDs with status as JSON\n'+
  '  home-lab-access --operational       Current failed, held, invalid or late checks\n'+
  '  home-lab-access --history           Earlier failed or held reports as JSON\n'+
  '  home-lab-access --report ID ok|fail|held  Record the actual outcome\n'+
  '  home-lab-access --calendar          Print future dates in iCalendar format\n'+
  '  home-lab-access --version           Print the installed version\n\n'+
  'Set CLW_ACCESS_DIR to a private absolute folder to change storage.';
function open(url){
  const [cmd,args] = process.platform==='darwin'?['/usr/bin/open',[url]]:
    process.platform==='win32'?['rundll32.exe',['url.dll,FileProtocolHandler',url]]:['xdg-open',[url]];
  const child=spawn(cmd,args,{stdio:'ignore',shell:false,windowsHide:true});
  child.on('error',()=>console.error('Open the link above in your browser.'));
  child.unref();
}
async function main(args){
  const [cmd,id,value]=args;
  if(cmd==='--help'||cmd==='-h')return console.log(help);
  if(cmd==='--version')return console.log(require('../package.json').version);
  if((cmd==='--report'&&args.length!==3)||(cmd!=='--report'&&args.length>1))throw Error(help);
  const db=storage(),state=db.read();
  const now=new Date();
  switch(cmd){
    case '--count':return console.log(summary(state,now).attention);
    case '--summary':return console.log(JSON.stringify(summary(state,now)));
    case '--history':return console.log(JSON.stringify(history(state)));
    case '--operational':
    case '--list':
    case '--due':{
      const rows=state.items.map(x=>({id:x.id,name:x.name,area:x.area,...status(x,now)}))
        .filter(s=>cmd==='--operational'?s.critical:cmd==='--list'||s.rank<3).sort((a,b)=>a.rank-b.rank||(a.days??Infinity)-(b.days??Infinity));
      return console.log(JSON.stringify(rows));
    }
    case '--report':
      db.write(report(state,id,value,now));
      return console.log(JSON.stringify({recorded:true,signal:value}));
    case '--calendar':process.stdout.write(calendar(state.items,now));return;
    case undefined:
    case '--no-open':{
      const {server,url}=await serve(db);
      console.log('CloudLab Works Access • private local link, keep it to yourself\n'+url+'\nPress Ctrl+C to stop.');
      for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>{server.close();server.closeAllConnections()});
      if(!cmd)open(url);
      return;
    }
    default:throw Error(help);
  }
}
main(process.argv.slice(2)).catch(e=>{console.error(e.code?'Local operation failed ('+e.code+'). Check the workspace and permissions.':e.message);process.exitCode=1});
