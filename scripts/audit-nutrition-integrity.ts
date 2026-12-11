// Read-only owner audit. No apply mode, no mutations, no personal details on stdout.
import {writeFile} from 'node:fs/promises';
import {foodFields,foodSource,intakeFields,intakeSource,projectFood,projectIntakes,validateFoodSchema} from '../lib/food-store';
import {queryNotion,notion} from '../lib/notion';
import {auditNutrition} from '../lib/nutrition-integrity';
export async function nutritionIntegrityAudit(){
 await validateFoodSchema(foodSource(),foodFields);
 await validateFoodSchema(intakeSource(),intakeFields);
 const [foods,intakes,foodSchema,intakeSchema]=await Promise.all([
  queryNotion(foodSource(),foodFields,undefined),queryNotion(intakeSource(),intakeFields,undefined),
  notion('/data_sources/'+foodSource()),notion('/data_sources/'+intakeSource()),
 ]);
 const mealIds=[...new Set(intakes.flatMap(page=>page.properties['관련 식단']?.relation?.map(r=>r.id)||[]))];
 // Projection refuses ambiguous/truncated relations; unlinked records stay in raw snapshot.
 const issues:{id:string;action:string;risk:string;after:Record<string,unknown>;preserveQuantities:boolean}[]=[];
 const projected=intakes.flatMap(page=>{try{return projectIntakes([page],mealIds);}catch{issues.push({id:page.id,action:'invalid_relation',risk:'review',after:{},preserveQuantities:true});return [];}});
 const summary={inventory:intakes.length,unlinkedFood:projected.filter(i=>!i.foodId).length,missingGroups:projected.filter(i=>!i.groups.length).length,missingKeys:projected.filter(i=>!i.key).length,missingBasis:projected.filter(i=>!i.basis.trim()).length,unknownIntake:projected.filter(i=>i.accuracy==='미확인').length,unknownNutrition:projected.filter(i=>i.nutritionAccuracy==='미확인').length,invalidRelations:issues.length};
 const unbound=intakes.filter(page=>!page.properties['관련 식단']?.relation?.length).map(page=>({id:page.id,action:'unbound_meal',risk:'review',after:{},preserveQuantities:true}));
 return {summary,dryRun:true,persisted:false,fetchedAt:new Date().toISOString(),snapshot:{foods,intakes,foodSchema,intakeSchema},
  plan:[...auditNutrition(projected,foods.map(projectFood)),...unbound,...issues],
  approval:'No changes are authorized by this audit. Review page/property-level proposals separately.'};
}
async function main(){
 const [output,...extra]=process.argv.slice(2);
 if(!output||extra.length||!output.startsWith('/'))throw Error('Usage: audit-nutrition-integrity /private/absolute/output.json (read only)');
 const result=await nutritionIntegrityAudit();
 await writeFile(output,JSON.stringify(result,null,2),{encoding:'utf8',mode:0o600,flag:'wx'});
 console.log('Read-only audit saved to a private file. No Notion mutations performed.');
}
if(process.argv[1]?.endsWith('audit-nutrition-integrity.ts'))main().catch(()=>{console.error('Audit incomplete. Check credentials, schema, pagination and duplicate relations; no changes performed.');process.exitCode=1;});
