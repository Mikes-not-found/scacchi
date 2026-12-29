// Motore, bot e revisione. Usa chess.js (window.Chess) e Stockfish in un worker.
(root=>{
const VAL={p:1,n:3,b:3,r:5,q:9,k:0};
const IL={p:'il pedone',n:'il cavallo',b:'l’alfiere',r:'la torre',q:'la donna',k:'il re'};
const pos=f=>f.split(' ').slice(0,4).join(' ');
const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return(h>>>0).toString(36)};
// Percentuale di vittoria del Bianco da un punteggio in centesimi di pedone.
const win=cp=>100/(1+Math.exp(-.00368208*Math.max(-1500,Math.min(1500,cp))));

// Livelli. noise = quanto il bot giudica male le mosse; uci = livello Elo di Stockfish.
// Taratura: centinaia di partite tra livelli, ancorate a UCI_Elo 1400 e 1600. Errore di circa 150 punti.
const BOTS=[
  {id:'p',name:'Pedone',about:'alle prime armi',elo:'300',depth:3,noise:345,book:3},
  {id:'n',name:'Cavallo',about:'principiante',elo:'600',depth:4,noise:240,book:4},
  {id:'b',name:'Alfiere',about:'occasionale',elo:'900',depth:5,noise:165,book:5},
  {id:'r',name:'Torre',about:'amatore',elo:'1200',depth:5,noise:110,book:6},
  {id:'q',name:'Donna',about:'da circolo',elo:'1600',uci:1600,ms:250,book:8},
  {id:'k',name:'Re',about:'esperto',elo:'2000',uci:2000,ms:300,book:9},
  {id:'s',name:'Stockfish',about:'al massimo, imbattibile',elo:'3000+',ms:600,book:9}];

// Coda di richieste UCI: prima le mosse del bot, poi l'analisi in sottofondo.
class Engine{
  constructor(make){this.make=make;this.q=[];this.cur=null;this.opt={};this.ready=null}
  start(){return this.ready||(this.ready=(async()=>{this.port=await this.make(l=>this.line(l));
    await new Promise((ok,no)=>{this.boot=ok;setTimeout(()=>no(Error('Il motore non risponde')),30000);this.port.post('uci')});this.up=true})().catch(e=>{this.ready=null;throw e}))}
  async go(fen,o={},prio=0){await this.start();return new Promise((ok,no)=>{this.q.push({fen,o,prio,ok,no});this.next()})}
  set(n,v){if(this.opt[n]!==v){this.opt[n]=v;this.port.post(`setoption name ${n} value ${v}`)}}
  next(){if(this.cur||!this.q.length)return;let b=0;this.q.forEach((j,i)=>{if(j.prio>this.q[b].prio)b=i});
    const j=this.cur=this.q.splice(b,1)[0],o=j.o;j.lines={};
    this.set('UCI_LimitStrength',!!o.elo);if(o.elo)this.set('UCI_Elo',o.elo);this.set('MultiPV',o.multi||1);
    this.port.post('position fen '+j.fen);this.port.post('go'+(o.depth?' depth '+o.depth:'')+(o.ms?' movetime '+o.ms:''));
    j.dog=setTimeout(()=>{this.cur=null;this.port.kill?.();this.ready=null;this.up=false;this.opt={};j.no(Error('Il motore si è fermato'));const r=this.q;this.q=[];r.forEach(x=>x.no(Error('Il motore si è fermato')))},(o.ms||4000)+20000)}
  line(l){l=String(l);if(l==='uciok')return this.boot?.();const j=this.cur;if(!j)return;
    if(l.startsWith('info')&&l.includes(' pv ')&&!l.includes('bound')){const s=l.match(/ score (cp|mate) (-?\d+)/),m=+(l.match(/ multipv (\d+)/)||[0,1])[1],w=j.fen.split(' ')[1]==='w'?1:-1;
      if(s){const v=+s[2],c=s[1]==='cp'?v:(v>0?1e4-v:-1e4-v);j.lines[m]={cp:c*w,pv:l.split(' pv ')[1].trim().split(' ')}}}
    else if(l.startsWith('bestmove')){clearTimeout(j.dog);this.cur=null;j.ok({best:l.split(' ')[1],lines:Object.values(j.lines)});this.next()}}
}
// Worker del browser: scarica i due file dell'artefatto mostrando l'avanzamento.
const browser=(onp=()=>{})=>async online=>{
  const js=await fetch('stockfish.js'),bin=await fetch('stockfish.wasm');if(!js.ok||!bin.ok)throw Error('Download del motore non riuscito');
  const parts=[];let got=0;const rd=bin.body.getReader();for(;;){const{done,value}=await rd.read();if(done)break;parts.push(value);got+=value.length;onp(Math.min(1,got/7280741))}
  const u=URL.createObjectURL(new Blob(parts,{type:'application/wasm'})),w=new Worker(URL.createObjectURL(new Blob([await js.text()],{type:'text/javascript'}))+'#'+encodeURIComponent(u));
  w.onmessage=e=>online(e.data);return{post:m=>w.postMessage(m),kill:()=>w.terminate()}};

const gauss=()=>Math.sqrt(-2*Math.log(1-Math.random()))*Math.cos(2*Math.PI*Math.random());
const roll=a=>{let r=Math.random()*a.reduce((s,x)=>s+x[1],0);for(const x of a)if((r-=x[1])<=0)return x[0];return a[0][0]};
// Mossa del bot: repertorio scelto, poi libro delle aperture, poi motore.
async function botMove(eng,bot,fen,ply,book,lines){
  if(lines&&lines.length)return{san:lines[Math.random()*lines.length|0]};
  const c=new root.Chess(fen);
  if(book&&ply<bot.book*2){const a=[];for(const m of c.moves({verbose:true})){const e=book.pos[hash(pos(m.after))];if(e)a.push([m,e[1]])}
    const top=Math.max(0,...a.map(x=>x[1])),k=a.filter(x=>x[1]>=top*.08&&x[1]>1);if(k.length)return k.length===1?k[0][0]:roll(k)}
  if(!bot.noise)return uci((await eng.go(fen,{elo:bot.uci,ms:bot.ms},2)).best);
  const s=fen.split(' ')[1]==='w'?1:-1,r=await eng.go(fen,{depth:bot.depth,ms:1500,multi:40},2);
  let best=null,bv=-1e9;for(const l of r.lines){const v=Math.max(-1500,Math.min(1500,l.cp*s))+gauss()*bot.noise;if(v>bv){bv=v;best=l.pv[0]}}
  return uci(best||r.best)}
const uci=u=>({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});

// Valutazione di una posizione: {c punteggio Bianco, b mossa migliore, s seconda scelta, v seguito}
async function judge(eng,fen,prio=0,o0={ms:320,depth:16,multi:2}){const c=new root.Chess(fen);
  if(c.isCheckmate())return{c:c.turn()==='w'?-1e4:1e4};if(c.isStalemate()||c.isInsufficientMaterial())return{c:0};
  const r=await eng.go(fen,o0,prio),a=r.lines[0],o={c:a.cp,b:a.pv[0],v:a.pv.slice(0,8).join(' ')};if(r.lines[1])o.s=r.lines[1].cp;return o}

const CLASS={brill:['Geniale','!!','#0f8f8a'],great:['Ottima','!','#2f6fc0'],best:['Migliore','★','#2f8a3e'],exc:['Eccellente','✓','#2f8a3e'],good:['Buona','✓','#67863f'],book:['Teoria','≡','#96692f'],only:['Obbligata','→','#777'],
  inacc:['Imprecisione','?!','#a87700'],mist:['Errore','?','#cc6410'],miss:['Occasione persa','✕','#cf4a26'],blun:['Errore grave','??','#c81f3a']};
const BAD=['inacc','mist','miss','blun'];
const mat=(c,s)=>{let v=0;for(const r of c.board())for(const p of r)if(p)v+=VAL[p.type]*(p.color===s?1:-1);return v};
function after(fen,pv,s){const c=new root.Chess(fen);let i=0,cap=true;for(const u of (pv||'').split(' ')){if(!u||(i>=5&&!cap))break;try{cap=!!c.move(uci(u)).captured}catch{break}i++}return mat(c,s)}
// Un pezzo offerto davvero: l'avversario può prenderlo guadagnando almeno due punti.
function offered(m){const c=new root.Chess(m.after),got=m.captured?VAL[m.captured]:0;let best=null;
  for(const x of c.moves({verbose:true}))if(x.captured&&x.captured!=='p'){const d=new root.Chess(x.after),back=d.moves({verbose:true}).some(y=>y.to===x.to);
    const g=VAL[x.captured]-(back?VAL[x.piece]:0)-got;if(g>=2&&(!best||g>best.g))best={g,t:x.captured,sq:x.to}}return best}

function review(fens,moves,ev,book){
  const out=[],acc={w:[],b:[]};let inBook=true,name='',prevLoss=0;
  moves.forEach((mv,i)=>{const c=new root.Chess(fens[i]),legal=c.moves().length,m=c.move(mv.san),s=m.color,me=x=>s==='w'?win(x):100-win(x),E=ev[i],F=ev[i+1];
    const e=book&&book.pos[hash(pos(fens[i+1]))];if(inBook&&e){if(e[0]>=0)name=book.names[e[0]]}else inBook=false;
    const isBest=E.b===m.from+m.to+(m.promotion||''),wb=me(E.c),wa=m.san.endsWith('#')?100:me(F.c),loss=isBest?0:Math.max(0,(wb-wa)/100);
    let k=loss<=.002?'best':loss<=.02?'exc':loss<=.05?'good':loss<=.1?'inacc':loss<=.2?'mist':'blun',off=null;
    if(!isBest&&k==='best')k='exc';
    if(inBook&&loss<=.1)k='book';else if(legal===1)k='only';
    else if(loss>.1&&prevLoss>.1&&wa>=42)k='miss';
    else if(loss<=.02&&wa>=50&&(off=offered(m))&&(wb<97||F.c*(s==='w'?1:-1)>9000&&VAL[off.t]>=5))k='brill';
    else if(isBest&&E.s!==undefined&&wb-me(E.s)>=15&&!(i&&moves[i-1].to===m.to)&&wb>25)k='great';
    acc[s].push(k==='book'||k==='only'?100:Math.max(0,Math.min(100,103.1668*Math.exp(-.04354*loss*100)-3.1669)));
    out.push({k,loss,off,name:inBook?name:'',best:E.b,isBest});prevLoss=loss});
  const sc=a=>{if(!a.length)return null;const m=a.reduce((x,y)=>x+y,0)/a.length,h=a.length/a.reduce((x,y)=>x+1/Math.max(y,10),0);return Math.round((m+h)/2*10)/10};
  return{moves:out,acc:{w:sc(acc.w),b:sc(acc.b)},name}}
// Spiegazione di una mossa, dal seguito calcolato dal motore. f = formattatore delle mosse.
function explain(i,fens,moves,ev,rv,f){
  const r=rv.moves[i],m=new root.Chess(fens[i]).move(moves[i].san),s=m.color,E=ev[i],F=ev[i+1],sg=s==='w'?1:-1;
  if(m.san.endsWith('#'))return'Scacco matto.';
  const san=(fen,u)=>{try{return new root.Chess(fen).move(uci(u))}catch{return null}};
  const b=E.b&&san(fens[i],E.b),good=b&&!r.isBest?` La migliore era ${f(b.san)}.`:'',mate=x=>Math.abs(x)>9000?Math.ceil((1e4-Math.abs(x))/2):0;
  if(BAD.includes(r.k)){let t='';const now=mat(new root.Chess(fens[i]),s);
    const re=F.b&&san(fens[i+1],F.b),down=now-after(fens[i+1],F.v,s),up=after(fens[i],E.v,s)-now;
    if(F.c*sg<-9000)t=`Permette il matto${mate(F.c)>1?' in '+mate(F.c)+' mosse':''}${re?', a partire da '+f(re.san):''}.`;
    else if(E.c*sg>9000)return`C’era un matto in ${mate(E.c)===1?'una mossa':mate(E.c)+' mosse'}${b?' con '+f(b.san):''}.`;
    else if(down>=2&&re)t=re.captured&&re.captured!=='p'&&VAL[re.captured]>=down-1?`Lascia in presa ${IL[re.captured]} in ${re.to}: arriva ${f(re.san)}.`:`Dopo ${f(re.san)} costa materiale.`;
    else if(up>=2&&b)return b.captured&&b.captured!=='p'?`Si poteva prendere ${IL[b.captured]} in ${b.to} con ${f(b.san)}.`:`${f(b.san)} guadagnava materiale.`;
    else if(re)t=r.k==='inacc'?`Concede qualcosa: la risposta giusta è ${f(re.san)}.`:`Dopo ${f(re.san)} la posizione peggiora parecchio.`;
    return t+good}
  if(r.k==='brill')return`Sacrificio corretto: offre ${IL[r.off.t]} in ${r.off.sq} e ${F.c*sg>9000?'arriva al matto':'la posizione regge'}.`;
  if(r.k==='great')return'L’unica mossa davvero buona: ogni alternativa era molto peggiore.';
  if(r.k==='book')return r.name||'Mossa di teoria.';
  if(r.k==='only')return'Era l’unica mossa legale.';
  if(r.k==='best')return'È anche la prima scelta del motore.';
  return(r.k==='exc'?'Vale quasi quanto la prima scelta.':'Va bene, ma c’era di meglio.')+(r.k==='good'?good:'')}
// Cosa fa una mossa: scacco, cattura, pezzi attaccati e pezzi dietro di loro sulla stessa linea.
function tells(m){const out=[],en=m.color==='w'?'b':'w',c=new root.Chess(m.after);if(m.san.endsWith('#'))return'Scacco matto.';
  if(m.captured)out.push(`Prende ${IL[m.captured]} in ${m.to}.`);if(m.san.startsWith('O-O'))out.push('Mette il re al sicuro.');if(c.isCheck())out.push('Scacco.');
  const kind=c.get(m.to).type,x=c=>c.charCodeAt(0)-97,at=(f,r)=>f<0||f>7||r<1||r>8?null:'abcdefgh'[f]+r,hits=[];
  for(const row of c.board())for(const p of row){if(!p||p.color!==en||p.type==='k'||!c.attackers(p.square,m.color).includes(m.to))continue;
    const free=!c.attackers(p.square,en).length;if(!(VAL[p.type]>VAL[kind]||free&&p.type!=='p'))continue;
    let t=`${IL[p.type]} in ${p.square}`;
    if('brq'.includes(kind)){const df=Math.sign(x(p.square)-x(m.to)),dr=Math.sign(p.square[1]-m.to[1]);let f=x(p.square)+df,k=+p.square[1]+dr,sq;
      while(sq=at(f,k)){const b=c.get(sq);if(b){if(b.color===en&&b.type!=='p'&&b.type!=='k')t+=` e, dietro, ${IL[b.type]} in ${sq}`;else if(b.color===en&&b.type==='k')t+=', inchiodandolo al re'.replace('lo',{q:'la',r:'la'}[p.type]||'lo');break}f+=df;k+=dr}}
    hits.push([VAL[p.type],t])}
  hits.sort((a,b)=>b[0]-a[0]);if(hits.length)out.push(`Attacca ${hits.slice(0,2).map(h=>h[1]).join(' e ')}.`);
  return out.join(' ')}
root.Motore={tells,BOTS,CLASS,BAD,Engine,browser,botMove,judge,review,explain,win,hash,pos,uci,mat,VAL};
})(globalThis);
