const fs=require('fs');const dir=process.argv[2];const f=fs.readdirSync(dir).filter(x=>x.endsWith('.cpuprofile'))[0];
const p=JSON.parse(fs.readFileSync(dir+'/'+f));
const self=new Map();const dt=p.timeDeltas;const idIdx=new Map(p.nodes.map((n)=>[n.id,n]));
for(let i=0;i<p.samples.length;i++){const n=idIdx.get(p.samples[i]);const k=n.callFrame.functionName+':'+n.callFrame.url.split('/').pop()+':'+n.callFrame.lineNumber;self.set(k,(self.get(k)||0)+dt[i]);}
console.log([...self.entries()].sort((a,b)=>b[1]-a[1]).slice(0,14).map(([k,v])=>(v/1000|0)+'ms '+k).join('\n'));
