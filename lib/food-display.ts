import type {Food} from './nutrition-contracts';
export function orderFoods(foods:Food[],sort:string) {
 return [...foods].sort((a,b)=>(sort==='favorite'?Number(b.favorite===true)-Number(a.favorite===true):0)||(sort!=='name'?(b.lastUsed??'').localeCompare(a.lastUsed??''):0)||a.name.localeCompare(b.name,'ko'));
}
