// Production check: never log credentials, private prompts, examples or feedback.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {parseEnv} from 'node:util';
import {writingIds,wordCount} from '../lib/writing';
import {validateExamples} from '../lib/examples';
import {estimateTimeoutMs,validEstimate,writingEstimateModel} from '../lib/estimate';
const base='http://127.0.0.1:18893';
async function main(){
 const env=parseEnv(await readFile('.env','utf8'));
 for(const endpoint of ['examples','estimate'])assert.equal((await fetch(`${base}/api/c19-writing-1/${endpoint}`,{method:'POST',body:JSON.stringify({submitted:true})})).status,401);
 const login=await fetch(`${base}/api/login`,{method:'POST',body:new URLSearchParams({password:env.SITE_PASSWORD!}),redirect:'manual'});assert.equal(login.status,303);
 const cookie=login.headers.get('set-cookie')!.split(';')[0];
 const api=(path:string,body?:unknown)=>fetch(`${base}${path}`,{method:body===undefined?'GET':'POST',headers:{cookie,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const counts:Record<string,number[]>={};
 for(const id of writingIds){
  const response=await api(`/api/${id}/examples`,{submitted:true});assert.equal(response.status,200,`${id} examples availability`);assert.equal(response.headers.get('cache-control'),'private, no-store');
  const examples:unknown=await response.json();validateExamples(examples);assert(examples.id===id,'Examples id mismatch');counts[id]=examples.tasks.map(t=>t.wordCount);
  for(const task of examples.tasks){assert(task.paragraphs.length===5&&task.notes.length===5,'Structure count mismatch');assert(task.wordCount===wordCount(task.paragraphs.join('\n')),'Example word count mismatch');}
  assert.equal((await api(`/api/${id}/examples`,{submitted:false})).status,403);
  const writing=await api(`/api/${id}/writing-content`);assert.equal(writing.status,200);const payload=await writing.text();
  for(const task of examples.tasks)assert(!payload.includes(task.paragraphs[0].slice(0,70)),'Example leaked into writing content');
 }
 assert.equal((await api('/api/unknown/examples',{submitted:true})).status,404);
 console.log('PASS: guests 401; all eight examples 200/validated; unsubmitted 403; unknown 404; writing-content isolation.');
 console.log('Example words (Task 1 / Task 2):',JSON.stringify(counts));
 const secret=parseEnv(await readFile('/root/ielts-scoring/scoring.env','utf8'));
 const health=await fetch(`http://127.0.0.1:${secret.SCORING_PORT||18894}/health`,{headers:{'X-Scoring-Secret':secret.SCORING_SECRET!}});assert.equal(health.status,200);assert((await health.json()).ok===true);
 assert.equal((await fetch(`http://127.0.0.1:${secret.SCORING_PORT||18894}/health`)).status,401);
 // Invented learner writing, intentionally independent of all private prompts.
 const texts={1:`Dear Manager,
I am writing to explain a problem with a bicycle which I bought from your shop last week. I use it every day for going to my work, so this problem is making my journey difficult.
When I first tried the bicycle, everything seem fine. However, after two days the front light stopped working and the brake make a loud noise. Yesterday I nearly fell when a car stopped suddenly in front of me. I was very worry about this situation.
I would like you to check the bicycle and repair these problems without extra cost. I still have the receipt and can bring it on Saturday morning. If the repair need several days, could you please lend me another bicycle?
Your staff were helpful when I visited, and I hope we can solve this quickly. Please tell me a suitable time by email because I cannot answer calls during working hours.
Yours faithfully,
Alex Practice`,2:`In many towns, people are using cars for almost every journey. Some people think local government should spend more money on public transport, while others prefer better roads. I believe buses and trains should receive more support, although roads also need regular repairs.
The first reason is that public transport can carry many people in a small amount of space. In my town, there are long traffic queues every morning and it take a lot of time to reach work. If buses arrived more often, some drivers would leave their cars at home. This could make travelling easier for everyone, including people who still need to drive.
Another benefit is the lower cost for families. Buying a car, paying insurance and buying fuel is expensive. Students and older people sometimes cannot afford these costs. A reliable bus service would help them to visit friends, attend classes and reach shops without asking relatives for help. Last year my neighbour missed several appointments because the only bus was cancelled.
However, spending money on buses alone will not solve every problem. Some villages are far away from the town and few people lives there. Running empty buses all day would waste money. Smaller vehicles and services at busy times might be more useful in these areas. Roads should also remain safe for bicycles and emergency vehicles.
In conclusion, I would give public transport the larger share of the budget. The government should study local needs first and explain its plans clearly. Better services can reduce traffic and give more people a fair opportunity to travel.`};
 const started=Date.now(),created=await api('/api/c19-writing-1/estimate',{submitted:true,texts});assert.equal(created.status,202,'Live estimate creation');const {jobId}=await created.json();assert(/^[a-f0-9]{32}$/.test(jobId));
 console.log('Real dummy estimate started; candidate word counts:',wordCount(texts[1]),wordCount(texts[2]));
 let last='',deadline=started+estimateTimeoutMs;
 while(Date.now()<deadline){
  await new Promise(r=>setTimeout(r,3000));const response=await api(`/api/c19-writing-1/estimate?job=${jobId}`);assert.equal(response.status,200);const job=await response.json();
  if(job.status!==last){console.log('Estimate status:',job.status);last=job.status;}
  if(job.status==='queued')deadline=Date.now()+estimateTimeoutMs;
  assert(job.status!=='error','Real estimate job failed');
  if(job.status==='done'){
   const result:unknown=job.result;
   assert(validEstimate(result),'Invalid live result');
   for(const task of result.tasks)assert(task.wordCount===wordCount(texts[task.task]),'Result word count mismatch');
   assert.equal(result.model,writingEstimateModel,'Unexpected live model');
   assert(result.advice&&result.tasks.every(task=>task.advice),'Incomplete live advice');
   const report={model:result.model,advice:true,exampleWordCounts:counts,durationSeconds:Math.round((Date.now()-started)/1000),serviceElapsedSeconds:job.elapsedSeconds,bands:{overall:result.overall,task1:result.tasks[0].band,task2:result.tasks[1].band},dummyWordCounts:[wordCount(texts[1]),wordCount(texts[2])]};
   await writeFile('.checks/live-results.json',JSON.stringify(report,null,2));console.log('PASS: real estimate',JSON.stringify(report));return;
  }
 }
 throw new Error('Real estimate timed out');
}
main().catch(error=>{console.error(error instanceof Error?error.message:'Live check failed');process.exitCode=1;});
