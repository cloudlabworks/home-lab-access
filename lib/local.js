'use strict';
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const {randomBytes} = require('node:crypto');
const model = require('../ui/model');
const limit=2*1024*1024;
const defaultLocation=()=>process.env.CLW_ACCESS_DIR || path.join(os.homedir(),'.cloudlab-access');
const failure = message=>{throw new Error(message)};
function storage(folder=defaultLocation()){
  if(!path.isAbsolute(folder))failure('CLW_ACCESS_DIR must be an absolute path.');
  const file=path.join(folder,'services.json'), lock=path.join(folder,'write.lock');
  function verify(){
    if(!fs.existsSync(folder))return;
    const s=fs.lstatSync(folder);
    if(!s.isDirectory()||s.isSymbolicLink()||(process.getuid && (s.uid!==process.getuid()||(s.mode&0o077))))failure('Use a private directory owned by you with permissions 0700.');
  }
  function read(){
    verify();
    let s;
    try{s=fs.lstatSync(file)}catch(e){if(e.code==='ENOENT')return model.empty();throw e}
    if(!s.isFile()||s.size>limit||(process.getuid && (s.uid!==process.getuid()||(s.mode&0o077))))failure('Check the file type, size, ownership and permissions of services.json.');
    try{return model.validate(JSON.parse(fs.readFileSync(file,'utf8')))}
    catch{failure('Cannot read services.json. The file has been left untouched. Check your backup.')}
  }
  function write(value){
    const next=model.validate(value);
    const bytes=Buffer.from(JSON.stringify(next));
    if(bytes.length>limit)failure('The workspace exceeds the 2 MB limit.');
    fs.mkdirSync(folder,{recursive:true,mode:0o700});verify();
    let handle;
    try{handle=fs.openSync(lock,'wx',0o600)}catch{failure('Workspace locked. Retry after the other writer finishes.')}
    const temp=file+'.'+randomBytes(12).toString('hex');
    try{
      if(read().rev+1!==next.rev)failure('Another window saved a change. Reload before editing.');
      fs.writeFileSync(temp,bytes,{flag:'wx',mode:0o600,flush:true});
      fs.renameSync(temp,file);
    }finally{
      fs.closeSync(handle);fs.rmSync(lock,{force:true});fs.rmSync(temp,{force:true});
    }
    return next;
  }
  return {read,write};
}
const assets = new Map([['/',['index.html','text/html']],['/mark.svg',['mark.svg','image/svg+xml']],
  ['/style.css',['style.css','text/css']],['/app.js',['app.js','text/javascript']],['/model.js',['model.js','text/javascript']]]);
async function serve(store=storage()){
  const key=randomBytes(32).toString('hex');
  let host;
  const server=http.createServer({requestTimeout:10000,headersTimeout:5000},async (req,res)=>{
    const send=(code,body,type='application/json')=>{
      res.writeHead(code,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store',
        'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
        'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY',
        'Cross-Origin-Resource-Policy':'same-origin','Cross-Origin-Opener-Policy':'same-origin'});
      res.end(body);
    };
    try{
      if(req.headers.host!==host || (req.headers.origin && req.headers.origin!=='http://'+host))return send(403,'{}');
      const asset=assets.get(req.url);
      if(req.method==='GET'&&asset)return send(200,fs.readFileSync(path.join(__dirname,'../ui',asset[0])),asset[1]);
      if(req.url!=='/workspace')return send(404,'{}');
      if(req.headers.authorization!=='Bearer '+key)return send(403,'{}');
      if(req.method==='GET')return send(200,JSON.stringify(store.read()));
      if(req.method!=='PUT'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')return send(403,'{}');
      if(Number(req.headers['content-length'])>limit)return send(413,'{}');
      const chunks=[];let length=0;
      for await(const part of req){
        length+=part.length;
        if(length>limit)return send(413,'{}');
        chunks.push(part);
      }
      const next=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      send(200,JSON.stringify(store.write(next)));
    }catch(e){
      const conflict=e.message.startsWith('Another window')||e.message.startsWith('Workspace locked');
      send(conflict?409:400,JSON.stringify({error:conflict?e.message:'Could not access this workspace. Check the data and folder permissions.'}));
    }
  });
  await new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(0,'127.0.0.1',()=>{host='127.0.0.1:'+server.address().port;resolve()});
  });
  return {server,url:'http://'+host+'/#'+key};
}
module.exports={storage,serve};
