import {GENERALS} from '../src/data/generals'; import {CITIES,NEIGHBORS} from '../src/data/map'; import {FACTIONS} from '../src/data/factions'; import {SCENARIOS} from '../src/data/scenarios';
console.log(GENERALS.map(g=>[g.id,g.name,g.arch,g.female?'F':'M',g.age,g.home>=0?CITIES[g.home]!.name:'-',g.debut||''].join(' ')).join('\n'));
console.log(CITIES.map(c=>c.id+c.name+'('+c.region+c.terrain+c.size+')->'+NEIGHBORS[c.id]!.join(',')).join('\n'));
for(const s of SCENARIOS){console.log(s.name);for(const f of FACTIONS){const cs=s.owners.split('').map((c,i)=>[c.charCodeAt(0)-65,i] as const).filter(x=>x[0]===f.id).map(x=>CITIES[x[1]]!.name+x[1]);if(cs.length)console.log('  ',f.id,f.name,cs.join(' '));}}
