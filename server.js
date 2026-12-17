// Servidor de "Construye tu IA": sirve index.html y gestiona el mundo compartido por WebSocket.
const http=require('http'),fs=require('fs'),path=require('path');const {WebSocketServer}=require('ws');
const PORT=process.env.PORT||3000,MAXP=30;const INDEX=path.join(__dirname,'index.html');
const server=http.createServer((req,res)=>{if(req.url.startsWith('/health')){res.end('ok');return}
 fs.readFile(INDEX,(e,d)=>{if(e){res.writeHead(500);res.end('falta index.html');return}res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'});res.end(d)})});
const wss=new WebSocketServer({server,maxPayload:20000});
const players=new Map();let nextId=1;const board=new Map();// pid -> {n,sc,t,q}
const LB_FILE=path.join(__dirname,'lb.json');try{JSON.parse(fs.readFileSync(LB_FILE,'utf8')).forEach(r=>board.set(r.pid,r))}catch(e){}
const clean=s=>String(s||'Jugador').replace(/[<>]/g,'').slice(0,16)||'Jugador';
function lb(){return[...board.values()].sort((a,b)=>b.sc-a.sc).slice(0,20).map(r=>({id:r.pid,n:r.n,sc:r.sc,t:r.t,q:r.q}))}
function bcast(o,except){const s=JSON.stringify(o);for(const p of players.values())if(p!==except&&p.ws.readyState===1)p.ws.send(s)}
function pub(p){return{id:p.id,name:p.name,plot:p.plot,x:p.x,z:p.z,yaw:p.yaw,pub:p.pub}}
function freePlot(){const used=new Set([...players.values()].map(p=>p.plot));for(let i=0;i<200;i++)if(!used.has(i))return i;return 0}
function saveLb(){try{fs.writeFileSync(LB_FILE,JSON.stringify([...board.values()]))}catch(e){}}
function num(v,d){v=+v;return Number.isFinite(v)?v:d}
wss.on('connection',ws=>{let me=null;ws.on('message',raw=>{let m;try{m=JSON.parse(raw)}catch(e){return}
 if(m.t==='hello'&&!me){if(players.size>=MAXP){ws.close();return}
  const plot=freePlot();me={id:'p'+(nextId++),pid:String(m.pid||'').slice(0,16)||Math.random().toString(36).slice(2),name:clean(m.name),plot,x:plot*26,z:-4,yaw:0,pub:sanitizePub(m.pub),ws};players.set(me.id,me);
  ws.send(JSON.stringify({t:'welcome',id:me.id,plot,players:[...players.values()].filter(p=>p!==me).map(pub),lb:lb()}));bcast({t:'join',p:pub(me)},me);updBoard(me)}
 else if(!me)return;
 else if(m.t==='pos'){me.x=num(m.x,me.x);me.z=num(m.z,me.z);me.yaw=num(m.yaw,0);bcast({t:'pos',id:me.id,x:me.x,z:me.z,yaw:me.yaw},me)}
 else if(m.t==='pub'){me.pub=sanitizePub(m.p);bcast({t:'pub',id:me.id,p:me.pub},me);updBoard(me)}
 else if(m.t==='chat'){const s=String(m.m||'').slice(0,120);if(s)bcast({t:'chat',n:me.name,m:s})}});
 ws.on('close',()=>{if(me){players.delete(me.id);bcast({t:'leave',id:me.id})}});ws.on('error',()=>{})});
function sanitizePub(p){p=p||{};const pcs=Array.isArray(p.pcs)?p.pcs.slice(0,24).map(q=>({s:num(q.s,0)|0,on:q.on?1:0,p:q.p&&typeof q.p==='object'?JSON.parse(JSON.stringify(q.p).slice(0,1500)):null})):[];
 return{h:Math.max(0,Math.min(4,num(p.h,0)|0)),door:p.door?1:0,sc:num(p.sc,0),t:Math.max(0,Math.min(5,num(p.t,0)|0)),q:num(p.q,0),inc:num(p.inc,0),pcs,T:num(p.T,22),w:num(p.w,0)}}
function updBoard(p){board.set(p.pid,{pid:p.pid,n:p.name,sc:Math.round(p.pub.sc),t:p.pub.t,q:p.pub.q});if(board.size>500){const a=[...board.values()].sort((x,y)=>y.sc-x.sc).slice(0,300);board.clear();a.forEach(r=>board.set(r.pid,r))}}
setInterval(()=>{bcast({t:'lb',lb:lb()});saveLb()},8000);
server.listen(PORT,()=>console.log('Construye tu IA en puerto '+PORT));
