import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const root=process.argv[2]||'game-meshes';
const input={avatar:'avatar',carsun:'pickup',carsea:'hatchback',carpine:'van',houseWarm:'storefront',houseLilac:'cottage',tree:'tree',streetlamp:'streetlamp'};
const result=Object.fromEntries(Object.entries(input).map(([id,f])=>[id,JSON.parse(readFileSync(resolve(root,f+'.json'),'utf8'))]));
writeFileSync(new URL('models.json',import.meta.url),JSON.stringify(result)+'\n');
