const MINIMUM_REST_SECONDS=30;
const REGULAR_BASELINE_COUNT=15;

const average=(values)=>values.length?values.reduce((sum,value)=>sum+value,0)/values.length:0;
const numeric=(value)=>Number.isFinite(Number(value))?Math.max(0,Number(value)):0;

/**
 * Derive a stable challenge benchmark from the latest 15 completed regular
 * sessions and every retained challenge attempt. Challenge attempts influence
 * the active/rest averages, but never replace regular sessions in the cycle
 * count baseline.
 */
export function buildAbilityChallenge(regularSessions=[],challengeAttempts=[]){
 const regular=[...regularSessions]
  .filter(item=>item?.kind==="session"&&Number.isFinite(Number(item.completedAt?Date.parse(item.completedAt):NaN)))
  .sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt))
  .slice(0,REGULAR_BASELINE_COUNT);
 const attempts=[...challengeAttempts]
  .filter(item=>item?.kind==="challenge-attempt");
 const measured=[...regular,...attempts];
 if(regular.length<REGULAR_BASELINE_COUNT){
  return {available:false,required:REGULAR_BASELINE_COUNT,regularCount:regular.length,attemptCount:attempts.length,targets:null};
 }
 const activeAverage=average(measured.map(item=>numeric(item.activeSeconds)));
 const restAverage=average(measured.map(item=>numeric(item.restSeconds)));
 const cyclesAverage=average(regular.map(item=>numeric(item.cycles)));
 return {
  available:true,
  required:REGULAR_BASELINE_COUNT,
  regularCount:regular.length,
  attemptCount:attempts.length,
  targets:{
   activeSeconds:Math.round(activeAverage)+5,
   restSeconds:Math.max(MINIMUM_REST_SECONDS,Math.round(restAverage)-2),
   cycles:Math.max(1,Math.round(cyclesAverage))
  }
 };
}

export function summarizeChallengeAttempt(attempt,targets){
 const activeSeconds=numeric(attempt?.activeSeconds);
 const restSeconds=numeric(attempt?.restSeconds);
 const cycles=Math.round(numeric(attempt?.cycles));
 const activeMet=activeSeconds>=targets.activeSeconds;
 const restMet=restSeconds<=targets.restSeconds;
 const cyclesMet=cycles>=targets.cycles;
 return {
  activeSeconds,restSeconds,cycles,
  targets:{...targets},
  results:{activeMet,restMet,cyclesMet},
  completedTargets:Number(activeMet)+Number(restMet)+Number(cyclesMet),
  completedAt:attempt?.completedAt||new Date().toISOString()
 };
}
