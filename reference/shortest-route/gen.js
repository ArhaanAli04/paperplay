const fs=require('fs');const src=fs.readFileSync('index.html','utf8').split('/*ENGINE*/')[1].split('/*END*/')[0];
const {town,every,toward,dist}=new Function(src+';return{town,every,toward,dist}')();
const o=[];for(let s=1;s<=5000;s++){const T=town(s),a=every(T),b=toward(T);o.push({s,P:T.P,E:T.E,home:T.home,goal:T.goal,a,b})}
fs.writeFileSync('maps.json',JSON.stringify(o));
const ok=o.filter(x=>x.a),q=ok.map(x=>x.b.checked.length/x.a.checked.length).sort((x,y)=>x-y);
console.log('with route',ok.length,'ratio min/median/90%/max',q[0],q[q.length>>1],q[Math.floor(q.length*.9)],q.at(-1));
console.log(ok.slice(0,60).map(x=>[x.s,x.a.checked.length,x.b.checked.length].join(':')).join(' '));
