const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');let e=0;const vc=new VirtualConsole();vc.on('jsdomError',x=>{e++;console.log(x.message.slice(0,200))});
let cb=null;const d=new JSDOM(fs.readFileSync('index.html','utf8'),{runScripts:'dangerously',virtualConsole:vc,beforeParse(w){w.matchMedia=()=>({matches:false});w.setInterval=f=>(cb=f,1);w.clearInterval=()=>{cb=null}}});
const w=d.window,$=i=>w.document.getElementById(i),n=i=>+$(i).textContent;
$('play').click();for(let i=0;i<30;i++)cb();$('play').click();console.log('start again gives',n('n0'),n('n1'));
let bad=0,same=0,less=0;for(let m=0;m<300;m++){$('fresh').click();let g=0;while(cb&&g++<400)cb();
 const a=$('r0').querySelector('.way')?.getAttribute('d'),b=$('r1').querySelector('.way')?.getAttribute('d');
 if(!a||a!==b||n('n1')>n('n0')||!/Both found/.test($('say').textContent)||$('play').textContent!=='Play again')bad++;n('n1')<n('n0')?less++:same++}
console.log('300 new maps played to the end, wrong',bad,'fewer on the right',less,'equal',same,'script errors',e);
