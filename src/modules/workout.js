import { getAllRecords, getRecord, putRecord, putRecords, deleteRecord } from "../core/database.js";
import { playTrainingCue, prepareTrainingAudio } from "./training-cues.js";
import { keepScreenAwake, allowScreenToSleep } from "./screen-wake.js";
import { renderWeeklyPlanner } from "./weekly-planner.js";
import { createOfficialExerciseMediaLoader } from "./official-exercise-media.js";
import { buildIntelligentWorkoutAdjustment } from "./intelligent-workout-adjustments.js";

const officialExerciseMediaFor = createOfficialExerciseMediaLoader({ target: "original" });

export const EXERCISES = [
{id:"push-up",name:"Push-up",category:"Calisthenics",muscles:"Chest, triceps, shoulders, core",technique:"Hands slightly wider than shoulders. Keep head, hips and heels aligned. Lower under control and press the floor away.",breathing:"Inhale lowering; exhale pressing up.",mistakes:"Sagging hips, flared elbows, shortened range.",safety:"Use a pain-free range. Stop for sharp wrist, shoulder or back pain.",easier:"Wall or elevated push-up.",harder:"Feet-elevated or slow-tempo push-up."},
{id:"squat",name:"Bodyweight squat",category:"Calisthenics",muscles:"Quadriceps, glutes, trunk",technique:"Stand about shoulder width. Sit hips down and back, keep knees tracking with toes, then stand smoothly.",breathing:"Inhale down; exhale standing.",mistakes:"Heels lifting, knees collapsing inward, forcing depth.",safety:"Use comfortable depth and stable footing.",easier:"Sit-to-stand from a chair.",harder:"Pause squat or split squat."},
{id:"reverse-lunge",name:"Reverse lunge",category:"Calisthenics",muscles:"Glutes, quadriceps, balance",technique:"Step one foot back, lower within a comfortable range, keep front foot planted, then return smoothly.",breathing:"Inhale lowering; exhale returning.",mistakes:"Narrow stance, unstable foot, dropping quickly.",safety:"Use support if needed; keep movement pain-free.",easier:"Supported shallow split squat.",harder:"Controlled longer range or pause."},
{id:"pull-up",name:"Pull-up",category:"Calisthenics",muscles:"Lats, upper back, biceps, grip",technique:"Use a secure bar and controlled grip. Pull until chin clears the bar, then lower smoothly.",breathing:"Exhale pulling; inhale lowering.",mistakes:"Kipping, shrugging excessively, dropping rapidly.",safety:"Verify bar security and avoid painful shoulder positions.",easier:"Foot-assisted or band-assisted pull-up.",harder:"Pause at top or slow eccentric."},
{id:"dead-bug",name:"Dead bug",category:"Calisthenics",muscles:"Deep abdominals, trunk stabilizers",technique:"Lie on your back with hips and knees bent. Brace gently and extend opposite arm and leg only as far as your back remains comfortable.",breathing:"Breathe steadily; exhale during extension.",mistakes:"Arching lower back or reaching beyond control.",safety:"Keep range small and pain-free.",easier:"Move one heel at a time.",harder:"Longer lever extension with control."},
{id:"band-row",name:"Resistance-band row",category:"Gym Equipment",muscles:"Mid-back, lats, biceps",technique:"Anchor band securely at chest height. Sit or stand tall, pull elbows toward ribs, then return with control.",breathing:"Exhale pulling; inhale returning.",mistakes:"Shrugging, leaning back, snapping band back.",safety:"Check band and anchor before each set.",easier:"Use a lighter band.",harder:"Increase resistance or slow return."},
{id:"dumbbell-row",name:"Dumbbell row",category:"Gym Equipment",muscles:"Lats, upper back, rear shoulders, biceps",technique:"Support one hand on a stable bench. Hinge with a neutral spine, row weight toward hip, lower slowly.",breathing:"Exhale rowing; inhale lowering.",mistakes:"Twisting, rounding back, jerking weight.",safety:"Choose a load you can control without back strain.",easier:"Lighter weight and stable support.",harder:"Pause at top or increase load gradually."},
{id:"glute-bridge",name:"Glute bridge",category:"Calisthenics",muscles:"Glutes, hamstrings",technique:"Lie with knees bent. Brace gently, press through feet and lift hips without arching the back.",breathing:"Exhale rising; inhale lowering.",mistakes:"Overarching back or pushing only through toes.",safety:"Use a comfortable range; stop if back pain occurs.",easier:"Short-range bridge.",harder:"Single-leg bridge when stable and pain-free."},
{id:"hip-hinge",name:"Hip-hinge drill",category:"Mobility & Recovery",muscles:"Hip extensors, trunk control",technique:"Stand with knees soft. Push hips back with a neutral spine, then return upright.",breathing:"Breathe naturally.",mistakes:"Turning it into a squat or rounding the back.",safety:"Keep range small and comfortable.",easier:"Practice facing a wall.",harder:"Use a dowel to check spine position."},
{id:"cat-cow",name:"Cat-cow mobility",category:"Mobility & Recovery",muscles:"Gentle spinal mobility",technique:"On hands and knees, slowly round your back, then gently move toward a comfortable extended position.",breathing:"Inhale into gentle extension; exhale rounding.",mistakes:"Forcing end ranges or moving quickly.",safety:"Keep it gentle and stop if symptoms worsen.",easier:"Smaller range or seated.",harder:"Pause briefly at each comfortable position."}
];
// Complete exercise additions from the FITNESS & PERFORMANCE PROGRAM.
export const EXPANDED_PROGRAM_EXERCISES = [
  {
    "id": "underhand-inverted-row",
    "name": "Underhand inverted row",
    "category": "Arms & Shoulders",
    "muscles": "Upper back, biceps",
    "technique": "Lie beneath a secure low bar with palms facing you. Keep your body straight, pull chest toward bar, then lower slowly.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "bench-dip",
    "name": "Bench dip",
    "category": "Arms & Shoulders",
    "muscles": "Triceps, chest, front shoulders",
    "technique": "Place hands on a stable bench. Move hips forward, bend elbows only as far as comfortable, then press up.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "close-grip-push-up",
    "name": "Close-grip push-up",
    "category": "Arms & Shoulders",
    "muscles": "Triceps, chest, shoulders",
    "technique": "Set hands just inside shoulder width. Keep elbows close, lower chest under control, then press up.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "diamond-push-up",
    "name": "Diamond push-up",
    "category": "Arms & Shoulders",
    "muscles": "Triceps, chest",
    "technique": "Place hands close beneath chest in a diamond shape if wrists allow. Keep body aligned, lower and press.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "pike-push-up",
    "name": "Pike push-up",
    "category": "Arms & Shoulders",
    "muscles": "Shoulders, triceps",
    "technique": "Start in an inverted V. Bend elbows and lower head between hands, then press away.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "elevated-pike-push-up",
    "name": "Elevated pike push-up",
    "category": "Arms & Shoulders",
    "muscles": "Shoulders, triceps",
    "technique": "Place feet on a stable low platform, lift hips high, lower head between hands, then press up.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "abdominal-crunch",
    "name": "Abdominal crunch",
    "category": "Abs & Core",
    "muscles": "Rectus abdominis",
    "technique": "Lie with knees bent. Curl shoulder blades off the floor toward pelvis, then lower slowly.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "tuck-crunch",
    "name": "Tuck crunch",
    "category": "Abs & Core",
    "muscles": "Upper and lower abs",
    "technique": "With knees lifted, curl shoulders toward pelvis while drawing knees slightly toward chest, then return slowly.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "reverse-crunch",
    "name": "Reverse crunch",
    "category": "Abs & Core",
    "muscles": "Lower abdominals",
    "technique": "With knees bent above hips, curl pelvis gently off the floor toward ribs, then lower without swinging.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "bent-knee-leg-raise",
    "name": "Bent-knee leg raise",
    "category": "Abs & Core",
    "muscles": "Lower abs, hip flexors",
    "technique": "Lie on back, brace, raise bent knees toward vertical, then lower only as far as your back stays comfortable.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "side-plank",
    "name": "Side plank",
    "category": "Abs & Core",
    "muscles": "Obliques, deep core",
    "technique": "With elbow under shoulder, lift hips into a straight side line and hold while breathing steadily.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "bicycle-crunch",
    "name": "Bicycle crunch",
    "category": "Abs & Core",
    "muscles": "Abs, obliques",
    "technique": "Rotate ribs toward opposite knee while extending the other leg; alternate smoothly without pulling your neck.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "bird-dog",
    "name": "Bird dog",
    "category": "Abs & Core",
    "muscles": "Deep core, back extensors, glutes",
    "technique": "On hands and knees, extend opposite arm and leg while keeping hips level; return and switch.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "walking-lunge",
    "name": "Walking lunge",
    "category": "Legs & Glutes",
    "muscles": "Quadriceps, glutes",
    "technique": "Step forward into a comfortable lunge, lower under control, then push through front foot to step through.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "split-squat",
    "name": "Split squat",
    "category": "Legs & Glutes",
    "muscles": "Quadriceps, glutes",
    "technique": "Use a staggered stance with both feet planted. Lower straight down comfortably, then press through front foot.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "single-leg-glute-bridge",
    "name": "Single-leg glute bridge",
    "category": "Legs & Glutes",
    "muscles": "Glutes, hamstrings",
    "technique": "With one foot planted and other leg lifted, raise hips without rotating, then lower slowly and switch.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "donkey-kick",
    "name": "Donkey kick",
    "category": "Legs & Glutes",
    "muscles": "Glutes, core",
    "technique": "On hands and knees, lift one bent leg toward ceiling without arching back; lower and switch.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "hamstring-walkout",
    "name": "Hamstring walkout",
    "category": "Legs & Glutes",
    "muscles": "Hamstrings, glutes",
    "technique": "Start in a bridge. Take small alternating heel steps away while hips stay lifted, then walk feet back.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "single-leg-hip-hinge",
    "name": "Single-leg hip hinge",
    "category": "Legs & Glutes",
    "muscles": "Glutes, hamstrings, balance",
    "technique": "Stand on one leg, hinge at hip as free leg reaches back, keep spine long and hips square, then rise.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "standing-calf-raise",
    "name": "Standing calf raise",
    "category": "Legs & Glutes",
    "muscles": "Calves",
    "technique": "Rise onto balls of both feet, pause, then lower heels slowly.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "single-leg-calf-raise",
    "name": "Single-leg calf raise",
    "category": "Legs & Glutes",
    "muscles": "Calves, ankle stabilizers",
    "technique": "Holding support, rise onto one forefoot, pause and lower slowly; switch sides.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "feet-elevated-push-up",
    "name": "Feet-elevated push-up",
    "category": "Chest Development",
    "muscles": "Upper chest, shoulders, triceps",
    "technique": "Place feet on stable low platform, keep body aligned, lower chest under control, then press up.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "wide-grip-push-up",
    "name": "Wide-grip push-up",
    "category": "Chest Development",
    "muscles": "Chest, shoulders, triceps",
    "technique": "Set hands wider than shoulders without forcing range. Keep body straight, lower chest, then press.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "incline-push-up",
    "name": "Incline push-up",
    "category": "Chest Development",
    "muscles": "Chest, triceps, shoulders",
    "technique": "Place hands on a secure bench or counter, keep body straight, lower chest toward edge, then press away.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "chest-dip",
    "name": "Chest-focused dip",
    "category": "Chest Development",
    "muscles": "Chest, triceps, front shoulders",
    "technique": "On stable parallel bars, lean slightly forward, lower elbows to comfortable depth, then press up.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "wide-grip-pull-up",
    "name": "Wide-grip pull-up",
    "category": "Back Development",
    "muscles": "Lats, upper back, biceps",
    "technique": "Grip a secure bar wider than shoulders, pull upward without swinging, then lower smoothly.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "chin-up",
    "name": "Chin-up",
    "category": "Back Development",
    "muscles": "Lats, biceps, upper back",
    "technique": "Grip secure bar with palms facing you. Pull until chin reaches bar height, then lower under control.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "inverted-row",
    "name": "Inverted row",
    "category": "Back Development",
    "muscles": "Mid-back, lats, biceps",
    "technique": "Lie beneath a secure low bar with overhand grip. Keep body straight, pull chest to bar, then lower.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "scapular-pull-up",
    "name": "Scapular pull-up",
    "category": "Back Development",
    "muscles": "Lower traps, lats",
    "technique": "Hang with elbows straight. Draw shoulder blades down to lift slightly, then relax to a controlled hang.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "reverse-snow-angel",
    "name": "Reverse snow angel",
    "category": "Back Development",
    "muscles": "Rear shoulders, upper back",
    "technique": "Lie face down, lift hands slightly and sweep arms from sides toward overhead, then return slowly.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "modified-superman-hold",
    "name": "Modified superman hold",
    "category": "Back Development",
    "muscles": "Back extensors, glutes, shoulders",
    "technique": "Lie face down. Lift one arm and opposite leg a small distance, hold, lower and alternate.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  },
  {
    "id": "hanging-knee-raise",
    "name": "Hanging knee raise",
    "category": "Back Development",
    "muscles": "Abs, hip flexors, grip",
    "technique": "Hang from secure bar, raise bent knees without swinging, then lower slowly.",
    "breathing": "Breathe steadily; exhale during the effort and inhale on the return.",
    "mistakes": "Using momentum, losing alignment, or rushing the movement.",
    "safety": "Use stable equipment and a comfortable, pain-free range. Stop if you feel sharp pain.",
    "easier": "Use a shorter range or supported version.",
    "harder": "Increase range or control gradually while maintaining form."
  }
];
EXERCISES.push(...EXPANDED_PROGRAM_EXERCISES);

export const getWorkoutExerciseCatalog=()=>EXERCISES.map(({id,name,category,muscles})=>({id,name,category,muscles}));

export const buildWorkoutSequence=(entries,format="straight")=>{
 const steps=[],mode=["superset","circuit"].includes(format)?format:"straight";
 const add=(entryIndex,round,restAfter)=>steps.push({entryIndex,round,restAfter,restSeconds:Math.max(0,Number(entries[entryIndex]?.settings?.restSeconds)||0)});
 if(mode==="straight"){
  entries.forEach((entry,index)=>{for(let round=0;round<Math.max(1,Number(entry.settings?.sets)||1);round++)add(index,round,true);});
 }else if(mode==="superset"){
  const hasExplicitGroups=entries.some(entry=>Object.hasOwn(entry.settings||{},"supersetGroup"));
  const groups=[];
  if(hasExplicitGroups){
   const byGroup=new Map();
   entries.forEach((entry,index)=>{const key=String(entry.settings?.supersetGroup||"none");if(key==="none"){groups.push([index]);return;}if(!byGroup.has(key)){const group=[];byGroup.set(key,group);groups.push(group);}byGroup.get(key).push(index);});
  }else for(let start=0;start<entries.length;start+=2)groups.push([start,start+1].filter(index=>index<entries.length));
  for(const group of groups){
   const rounds=Math.max(...group.map(index=>Math.max(1,Number(entries[index].settings?.sets)||1)));
   for(let round=0;round<rounds;round++){
    const activeGroup=group.filter(index=>round<Math.max(1,Number(entries[index].settings?.sets)||1));
    activeGroup.forEach((index,position)=>add(index,round,position===activeGroup.length-1));
   }
  }
 }else{
  const rounds=Math.max(1,...entries.map(entry=>Number(entry.settings?.sets)||1));
  for(let round=0;round<rounds;round++){
   const activeRound=entries.map((entry,index)=>({entry,index})).filter(({entry})=>round<Math.max(1,Number(entry.settings?.sets)||1));
   activeRound.forEach(({index},position)=>add(index,round,position===activeRound.length-1));
  }
 }
 if(steps.length)steps[steps.length-1].restAfter=false;
 return steps;
};
export const summarizeExerciseProgressHistory=(history)=>{
 const valid=(Array.isArray(history)?history:[]).filter(item=>item&&Number.isFinite(Number(item.bestSet))&&Number(item.bestSet)>0);
 if(!valid.length)return null;
 const chronological=[...valid].sort((a,b)=>new Date(a.date)-new Date(b.date));
 const latest=chronological[chronological.length-1],first=chronological[0];
 const sameMode=chronological.filter(item=>item.mode===latest.mode);
 return {sessions:valid.length,firstDate:first.date,latestDate:latest.date,firstBest:first.bestSet,latestBest:latest.bestSet,best:Math.max(...sameMode.map(item=>item.bestSet)),averageBest:Math.round(sameMode.reduce((sum,item)=>sum+item.bestSet,0)/sameMode.length*10)/10,change:first.mode===latest.mode?latest.bestSet-first.bestSet:null,unit:latest.unit,mode:latest.mode};
};
export const buildWorkoutRecoveryInsights=(sessions,checkins=[],now=Date.now())=>{
 const end=Number(now),start=end-7*24*60*60*1000;
 const recent=(Array.isArray(sessions)?sessions:[]).filter(item=>item?.kind==="session"&&Number.isFinite(new Date(item.completedAt).getTime())&&new Date(item.completedAt).getTime()>=start&&new Date(item.completedAt).getTime()<=end).sort((a,b)=>new Date(b.completedAt)-new Date(a.completedAt));
 const effortValues=recent.map(item=>Number(item.effortRating)).filter(value=>Number.isFinite(value)&&value>=1&&value<=10);
 const hardSessions=recent.filter(item=>Number(item.effortRating)>=8&&Number(item.effortRating)<=10).length;
 const totalSets=recent.reduce((sum,item)=>sum+(Number(item.totalSets)||item.entries?.reduce((count,entry)=>count+(entry.sets?.length||0),0)||0),0);
 const latest=recent[0]||null;
 const hoursSinceLast=latest?(end-new Date(latest.completedAt).getTime())/3600000:null;
 const checkin=(Array.isArray(checkins)?checkins:[]).filter(item=>item?.kind==="workout-recovery-checkin"&&Number.isFinite(new Date(item.recordedAt).getTime())&&new Date(item.recordedAt).getTime()>=end-48*60*60*1000&&new Date(item.recordedAt).getTime()<=end).sort((a,b)=>new Date(b.recordedAt)-new Date(a.recordedAt))[0]||null;
 let recommendation="planned",reason="Your recent recorded training and check-in do not currently suggest an extra recovery adjustment. Keep effort comfortable and respond to how you feel.";
 if(checkin?.recovery==="need-rest"){recommendation="rest";reason="Your latest check-in says you need more recovery. A recovery day is a reasonable choice; resume when you feel ready.";}
 else if(checkin?.soreness==="high"||checkin?.energy==="low"){recommendation="light";reason="Your latest check-in reports high soreness or low energy. Consider a lighter session or recovery activity, and avoid movements that feel uncomfortable.";}
 else if(hardSessions>=3||recent.length>=5){recommendation="rest";reason="Your recent log shows several demanding sessions or a high training frequency in seven days. Consider a recovery day or gentle activity.";}
 else if(hardSessions>=2||recent.length>=4||(hoursSinceLast!==null&&hoursSinceLast<20&&Number(latest?.effortRating)>=7)){recommendation="light";reason="Your recent training includes repeated demanding sessions or limited time since a hard session. Consider reducing volume or choosing a lighter session.";}
 return {recommendation,reason,sessions:recent.length,totalSets,hardSessions,averageEffort:effortValues.length?Math.round(effortValues.reduce((sum,value)=>sum+value,0)/effortValues.length*10)/10:null,effortRated:effortValues.length,latestSessionAt:latest?.completedAt||null,hoursSinceLast:hoursSinceLast===null?null:Math.max(0,Math.round(hoursSinceLast*10)/10),checkin};
};
export const buildWorkoutRecoveryHistory=(sessions=[],records=[],limit=14)=>{
 const days=new Map();
 const ensure=key=>{if(!days.has(key))days.set(key,{dateKey:key,checkin:null,choice:null,sessions:0,effortTotal:0,effortRated:0});return days.get(key);};
 for(const session of Array.isArray(sessions)?sessions:[]){
  if(session?.kind!=="session"||!Number.isFinite(new Date(session.completedAt).getTime()))continue;
  const day=ensure(localWorkoutDateKey(new Date(session.completedAt)));
  day.sessions++;
  const effort=Number(session.effortRating);
  if(Number.isFinite(effort)&&effort>=1&&effort<=10){day.effortTotal+=effort;day.effortRated++;}
 }
 for(const record of Array.isArray(records)?records:[]){
  if(!record||!["workout-recovery-checkin","workout-recovery-choice"].includes(record.kind))continue;
  const timestamp=record.recordedAt||record.updatedAt;
  const date=timestamp?new Date(timestamp):new Date(String(record.dateKey||"")+"T12:00:00");
  if(!Number.isFinite(date.getTime()))continue;
  const key=String(record.dateKey||localWorkoutDateKey(date));
  const day=ensure(key);
  if(record.kind==="workout-recovery-checkin"&&(!day.checkin||new Date(record.recordedAt)>new Date(day.checkin.recordedAt)))day.checkin=record;
  if(record.kind==="workout-recovery-choice"&&(!day.choice||new Date(record.updatedAt)>new Date(day.choice.updatedAt)))day.choice=record;
 }
 return [...days.values()].sort((a,b)=>b.dateKey.localeCompare(a.dateKey)).slice(0,Math.max(1,Math.min(90,Number(limit)||14))).map(day=>({...day,averageEffort:day.effortRated?Math.round(day.effortTotal/day.effortRated*10)/10:null}));
};
export const localWorkoutDateKey=(date=new Date())=>{
 const value=date instanceof Date?date:new Date(date);
 return [value.getFullYear(),String(value.getMonth()+1).padStart(2,"0"),String(value.getDate()).padStart(2,"0")].join("-");
};
export const buildExerciseProgressHistory=(exerciseId,sessions,limit=8)=>{
 const valid=(Array.isArray(sessions)?sessions:[]).filter(x=>x?.kind==="session"&&Number.isFinite(new Date(x.completedAt).getTime())).sort((a,b)=>new Date(a.completedAt)-new Date(b.completedAt));
 const history=[];
 for(const session of valid){
  const entry=(session.entries||[]).find(x=>x.exerciseId===exerciseId);
  if(!entry||!Array.isArray(entry.sets)||!entry.sets.length)continue;
  const timed=entry.settings?.mode==="timed";
  const values=entry.sets.map(set=>Number(timed?set.seconds:set.reps)).filter(x=>Number.isFinite(x)&&x>0);
  if(!values.length)continue;
  const bestSet=Math.max(...values);
  const loadValues=entry.sets.map(x=>Number(x.load)).filter(x=>Number.isFinite(x)&&x>0);
  history.push({sessionId:session.id,date:session.completedAt,planName:session.planName||"Workout",mode:timed?"timed":"reps",unit:timed?"sec":"reps",sets:entry.sets.length,total:values.reduce((sum,x)=>sum+x,0),bestSet,maxLoad:loadValues.length?Math.max(...loadValues):null,loadUnit:entry.sets.find(x=>Number(x.load)===Math.max(...loadValues))?.unit||""});
 }
 return history.slice(-Math.max(1,Math.min(500,Number(limit)||8))).reverse();
};
export const buildExerciseProgressTrend=(history=[],limit=6)=>{
 const valid=(Array.isArray(history)?history:[]).filter(item=>Number.isFinite(Number(item.bestSet))&&Number(item.bestSet)>0&&Number.isFinite(new Date(item.date).getTime())).sort((a,b)=>new Date(a.date)-new Date(b.date));
 const points=valid.slice(-Math.max(1,Math.min(20,Number(limit)||6)));
 const max=Math.max(1,...points.map(item=>Number(item.bestSet)));
 return points.map(item=>({...item,barPercent:Math.max(8,Math.round(Number(item.bestSet)/max*100))}));
};
export const filterWorkoutHistorySessions=(sessions,filters={})=>{
 const from=String(filters.from||"");const to=String(filters.to||"");
 const plan=String(filters.plan||"");const exercise=String(filters.exercise||"");
 return (Array.isArray(sessions)?sessions:[]).filter(session=>{
  if(session?.kind!=="session"||!session.completedAt)return false;
  const date=new Date(session.completedAt);if(!Number.isFinite(date.getTime()))return false;
  const day=date.toISOString().slice(0,10);
  if(from&&day<from)return false;if(to&&day>to)return false;
  if(plan&&String(session.planName||"")!==plan)return false;
  if(exercise&&!(session.entries||[]).some(entry=>String(entry.exerciseId||"")===exercise))return false;
  return true;
 }).sort((a,b)=>new Date(b.completedAt)-new Date(a.completedAt));
};
export const buildWorkoutHistoryInsights=(sessions,now=Date.now())=>{
 const valid=(Array.isArray(sessions)?sessions:[]).filter(item=>item?.kind==="session"&&Number.isFinite(new Date(item.completedAt).getTime()));
 const current=new Date(now);current.setHours(0,0,0,0);const weekday=(current.getDay()+6)%7;current.setDate(current.getDate()-weekday);
 const weeks=[];
 for(let offset=3;offset>=0;offset--){
  const start=new Date(current);start.setDate(start.getDate()-offset*7);
  const end=new Date(start);end.setDate(end.getDate()+7);
  const items=valid.filter(item=>{const date=new Date(item.completedAt);return date>=start&&date<end;});
  weeks.push({start:start.toISOString().slice(0,10),label:start.toLocaleDateString(undefined,{month:"short",day:"numeric"}),sessions:items.length,sets:items.reduce((sum,item)=>sum+(Number(item.totalSets)||0),0),minutes:items.reduce((sum,item)=>sum+(Number(item.durationMinutes)||0),0)});
 }
 const byExercise=new Map();
 for(const session of valid.sort((a,b)=>new Date(b.completedAt)-new Date(a.completedAt))){
  for(const entry of session.entries||[]){
   const key=entry.exerciseId||entry.exerciseName||"unknown";if(!byExercise.has(key))byExercise.set(key,[]);
   const timed=entry.settings?.mode==="timed";
   const values=(entry.sets||[]).map(set=>Number(timed?set.seconds:set.reps)).filter(value=>Number.isFinite(value)&&value>0);
   if(!values.length)continue;
   const history=byExercise.get(key);
   if(history.length<2)history.push({exerciseId:key,name:entry.exerciseName||key,unit:timed?"sec":"reps",best:Math.max(...values),date:session.completedAt,planName:session.planName||"Workout"});
  }
 }
 const comparisons=[...byExercise.values()].filter(history=>history.length===2).map(([latest,previous])=>({exerciseId:latest.exerciseId,name:latest.name,unit:latest.unit,latest:latest.best,previous:previous.best,change:latest.unit===previous.unit?latest.best-previous.best:null,latestDate:latest.date,previousDate:previous.date})).slice(0,6);
 return {weeks,comparisons,totalSessions:valid.length};
};
export const updateCompletedWorkoutNotes=(session,notes)=>{
 if(!session||session.kind!=="session")throw new Error("Only completed workouts can be annotated.");
 return {...session,notes:String(notes??"").trim().slice(0,1000),notesUpdatedAt:new Date().toISOString()};
};
export const restoreActiveWorkoutState=(record,now=Date.now())=>{
 const restored={...record,guidedState:record?.guidedState&&typeof record.guidedState==="object"?{...record.guidedState}:record?.guidedState,entries:(Array.isArray(record?.entries)?record.entries:[]).map(entry=>({...entry,settings:{...(entry.settings||{})},sets:Array.isArray(entry.sets)?entry.sets:[]}))};
 const sequence=buildWorkoutSequence(restored.entries,restored.workoutFormat||"straight");
 const nextIndex=sequence.findIndex(step=>(restored.entries[step.entryIndex]?.sets?.length||0)<=step.round);
 restored.sequenceIndex=nextIndex<0?sequence.length:nextIndex;
 const restEnd=Number(restored.restEndsAt);
 if(!Number.isFinite(restEnd)||restEnd<=now){restored.restEndsAt=null;restored.restExerciseIndex=null;}
 if(restored.guidedRoutine&&restored.guidedState){
  restored.guidedState.saving=false;
  if(!["paused","complete"].includes(restored.guidedState.stage)){
  const state=restored.guidedState;
  state.pausedFromStage=state.stage;
  state.pausedRemainingMs=Math.max(0,Number(state.stageEndsAt||now)-now);
  state.stage="paused";
  }
 }
 if(!restored.startedAt||!Number.isFinite(new Date(restored.startedAt).getTime()))restored.startedAt=new Date(now).toISOString();
 restored.recoveredAt=new Date(now).toISOString();
 return restored;
};
export const upcomingWorkoutSteps=(sequence,currentIndex,entries,exerciseNames={},limit=3)=>{
 return sequence.slice(Math.max(0,currentIndex)+1,Math.max(0,currentIndex)+1+Math.max(0,limit)).map((step,index)=>{
  const entry=entries[step.entryIndex]||{};
  return {stepNumber:Math.max(0,currentIndex)+index+2,entryIndex:step.entryIndex,exerciseName:exerciseNames[entry.exerciseId]||entry.exerciseId||"Exercise",round:step.round+1,totalSets:Math.max(1,Number(entry.settings?.sets)||1),mode:entry.settings?.mode==="timed"?"timed":"reps",target:entry.settings?.mode==="timed"?(Number(entry.settings?.durationSeconds)||30)+" sec hold":(Number(entry.settings?.reps)||10)+" reps",restAfter:!!step.restAfter};
 });
};
export const formatWorkoutExerciseResult=(entry,exerciseName="Exercise")=>{
 const timed=entry?.settings?.mode==="timed";
 const sets=Array.isArray(entry?.sets)?entry.sets:[];
 const results=sets.map((set,index)=>{
  const amount=timed?(Number(set.seconds)||0)+" sec hold":(Number(set.reps)||0)+" reps";
  const load=!timed&&Number(set.load)>0?" at "+set.load+" "+(set.unit||"kg"):"";
  return "Set "+(index+1)+": "+amount+load;
 });
 return (exerciseName||"Exercise")+": "+(results.length?results.join(", "):"No sets logged");
};
export const workoutStructureLabel=format=>({straight:"Straight sets",superset:"Supersets",circuit:"Circuit"})[format]||"Straight sets";
export const buildWorkoutPhaseProgress=(completedSteps=[],totalSteps=0)=>{
 const total=Math.max(0,Math.floor(Number(totalSteps)||0));
 const completed=[...new Set((Array.isArray(completedSteps)?completedSteps:[]).map(Number).filter(index=>Number.isInteger(index)&&index>=0&&index<total))].sort((a,b)=>a-b);
 return {completedSteps:completed,completedCount:completed.length,totalSteps:total,isComplete:total>0&&completed.length===total};
};
export const buildWorkoutPhaseHistorySummary=(session)=>{
 const describe=(phase)=>{
  if(session?.[phase+"Skipped"])return "Skipped";
  if(session?.[phase+"Completed"])return "Completed";
  const steps=session?.[phase+"StepsCompleted"];
  if(Array.isArray(steps)&&steps.length){
   const progress=buildWorkoutPhaseProgress(steps,4);
   return progress.isComplete?"Completed":"In progress ("+progress.completedCount+"/4)";
  }
  return "Not recorded";
 };
 return {warmup:describe("warmup"),cooldown:describe("cooldown")};
};


export const estimateWorkoutDuration=(plan,options={})=>{
 const warmup=Math.max(0,Number(options.warmupMinutes??5)||0),cooldown=Math.max(0,Number(options.cooldownMinutes??5)||0);
 const ids=Array.isArray(plan?.exerciseIds)?plan.exerciseIds:[];
 if(!ids.length)return {minutes:0,workMinutes:0,restMinutes:0,transitionMinutes:0,warmupMinutes:warmup,cooldownMinutes:cooldown,availableMinutes:Number(plan?.timeLimitMinutes)||null,fits:null};
 let workSeconds=0,restSeconds=0;
 for(const exerciseId of ids){
  const cfg=plan?.exerciseSettings?.[exerciseId]||{};
  const sets=Math.max(1,Math.min(10,Number(cfg.sets)||3));
  const tempo=String(cfg.tempo||"2-0-2").match(/\d+/g)||["2","0","2"];
  const secondsPerRep=tempo.reduce((sum,value)=>sum+Number(value),0)||4;
  const setSeconds=cfg.mode==="timed"?Math.max(1,Number(cfg.durationSeconds)||30):Math.max(1,Number(cfg.reps)||10)*secondsPerRep;
  workSeconds+=sets*setSeconds;
  restSeconds+=Math.max(0,sets-1)*Math.max(0,Number(cfg.restSeconds??60)||0);
 }
 const transitionSeconds=Math.max(0,ids.length-1)*30;
 const workMinutes=workSeconds/60,restMinutes=restSeconds/60,transitionMinutes=transitionSeconds/60;
 const minutes=Math.ceil(warmup+cooldown+workMinutes+restMinutes+transitionMinutes);
 const availableMinutes=Number.isFinite(Number(plan?.timeLimitMinutes))&&Number(plan.timeLimitMinutes)>0?Number(plan.timeLimitMinutes):null;
 return {minutes,workMinutes:Math.ceil(workMinutes),restMinutes:Math.ceil(restMinutes),transitionMinutes:Math.ceil(transitionMinutes),warmupMinutes:warmup,cooldownMinutes:cooldown,availableMinutes,fits:availableMinutes===null?null:minutes<=availableMinutes};
};
export const buildWorkoutTimeGuidance=(plan)=>{
 const estimate=estimateWorkoutDuration(plan);
 if(!estimate.availableMinutes)return {estimate,kind:"estimate",message:"Estimated duration includes a 5-minute warm-up, planned work, rest, exercise transitions and a 5-minute cool-down. Your actual session may vary."};
 if(estimate.fits)return {estimate,kind:"fits",message:"This plan is estimated to fit your "+estimate.availableMinutes+"-minute time window, including warm-up, rest, transitions and cool-down."};
 return {estimate,kind:"over",message:"This plan is estimated at "+estimate.minutes+" minutes, about "+(estimate.minutes-estimate.availableMinutes)+" minutes over your "+estimate.availableMinutes+"-minute window. Consider a shorter balanced version by adjusting sets or exercise selection; nothing is changed automatically."};
};
export const buildWorkoutPlanImprovementSuggestions=(plan,sessions=[],now=Date.now())=>{
 if(!plan?.id||!Array.isArray(plan.exerciseIds)||!plan.exerciseIds.length)return [];
 const matching=(Array.isArray(sessions)?sessions:[]).filter(session=>session?.kind==="session"&&session.planId===plan.id&&Number.isFinite(new Date(session.completedAt).getTime())).sort((a,b)=>new Date(b.completedAt)-new Date(a.completedAt));
 if(!matching.length)return [{type:"first-use",message:"No completed sessions are recorded for this plan yet. Try it once at a comfortable level before deciding whether anything needs changing."}];
 const daysSince=Math.max(0,Math.floor((now-new Date(matching[0].completedAt).getTime())/86400000));
 if(daysSince>=30)return [{type:"stale",message:"You have not used this plan for "+daysSince+" days. Review whether its exercises, equipment and time commitment still fit your current routine."}];
 const observed=new Set(matching.flatMap(session=>(Array.isArray(session.entries)?session.entries:[]).flatMap(entry=>[entry.exerciseId,entry.originalExerciseId]).filter(Boolean)));
 const unobserved=plan.exerciseIds.filter(exerciseId=>!observed.has(exerciseId));
 if(matching.length>=3&&unobserved.length){
  const names=unobserved.map(exerciseId=>EXERCISES.find(exercise=>exercise.id===exerciseId)?.name||exerciseId);
  return [{type:"review-exercises",exerciseIds:unobserved,message:"These planned exercises have not appeared in your recorded sessions: "+names.join(", ")+". If you are consistently skipping them or they no longer suit you, consider reviewing those choices."}];
 }
 if(matching.length>=3)return [{type:"review-results",message:"You have completed "+matching.length+" sessions with this plan recently. Review your recorded results and comfort before deciding whether any sets, reps, rest or exercise choices need adjusting. No increase is assumed or applied."}];
 return [{type:"build-history",message:"You have "+matching.length+" completed session(s) recorded. Gather a little more experience before making changes based on trends."}];
};
export const buildFitnessAssessmentReview=(assessments=[],preference=null,now=Date.now())=>{
 const latest=[...assessments].filter(item=>Number.isFinite(new Date(item?.recordedAt).getTime())).sort((a,b)=>new Date(b.recordedAt)-new Date(a.recordedAt))[0]||null;
 if(!latest)return {status:"first-time",latestAt:null,daysSince:null,nextReviewAt:null};
 const latestAt=new Date(latest.recordedAt).getTime();
 const daysSince=Math.max(0,Math.floor((now-latestAt)/86400000));
 const nextReviewAt=Number.isFinite(new Date(preference?.nextReviewAt).getTime())?new Date(preference.nextReviewAt).getTime():null;
 if(nextReviewAt!==null&&now<nextReviewAt)return {status:"postponed",latestAt,daysSince,nextReviewAt};
 return {status:daysSince>=42?"due":"not-due",latestAt,daysSince,nextReviewAt:null};
};
export const orderedExercises=(exercises,selectedIds=[])=>{
 const byId=new Map(exercises.map(exercise=>[exercise.id,exercise]));
 const selected=selectedIds.map(id=>byId.get(id)).filter(Boolean);
 const selectedSet=new Set(selected.map(exercise=>exercise.id));
 return [...selected,...exercises.filter(exercise=>!selectedSet.has(exercise.id))];
};

const STARTER = [
{id:"starter-full",name:"Bodyweight Full Body",goal:"General strength",equipment:"Bodyweight",exerciseIds:["push-up","squat","reverse-lunge","glute-bridge","dead-bug"],description:"A balanced starting template using simple bodyweight movements."},
{id:"starter-upper",name:"Upper Body Basics",goal:"Upper-body strength",equipment:"Bodyweight / pull-up bar",exerciseIds:["push-up","pull-up","band-row"],description:"A simple push-and-pull template. Use assisted variations when needed."},
{id:"starter-mobility",name:"Mobility & Recovery",goal:"Mobility",equipment:"Bodyweight",exerciseIds:["hip-hinge","cat-cow","glute-bridge"],description:"Gentle movement practice for lighter days; not a treatment for pain."}
];
const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const id = () => crypto.randomUUID ? crypto.randomUUID() : "wf-"+Date.now()+"-"+Math.random().toString(16).slice(2);
let notice = "";
let active = null;
let category = "All";
let sessionImperialUnits = false;
let editingPlan = null;
let restTicker = null;
let tempoTicker = null;
let guidedTicker = null;

function planMarkup(p,isActive=false) {
 const timeGuidance=buildWorkoutTimeGuidance(p);
 const custom = p.kind === "plan";
 return '<article class="plan-card"><span class="pill">'+esc(p.goal || "Custom plan")+'</span><span class="pill exercise-difficulty-pill">'+planDifficulty(p)+'</span>'+(isActive?'<span class="pill active-plan-pill">Active</span>':'')+'<h3>'+esc(p.name)+'</h3><p class="muted small-copy">'+esc(p.description || p.exerciseIds.length+" exercises")+'</p><p class="muted small-copy">'+p.exerciseIds.length+' exercises · '+esc(p.equipment || "Flexible equipment")+'</p><p class="muted small-copy">Estimated duration: '+timeGuidance.estimate.minutes+' min</p><p class="muted small-copy">'+esc(timeGuidance.message)+'</p><div class="plan-actions"><button class="button secondary" data-plan-info="'+esc(p.id)+'">View</button><button class="button primary" data-plan-start="'+esc(p.id)+'">Start</button><button class="button secondary" data-plan-adjust="'+esc(p.id)+'">Smart Adjust</button></div><div class="plan-actions"><button class="button secondary" data-plan-toggle="'+esc(p.id)+'">'+(isActive?'Deactivate plan':'Activate plan')+'</button></div>'+(custom?'<div class="plan-actions"><button class="button secondary" data-plan-edit="'+esc(p.id)+'">Edit</button><button class="button secondary" data-plan-delete="'+esc(p.id)+'">Delete</button></div>':'')+'</article>';
}

const EXERCISE_POSES = {
 "push-up":{labels:["Start in a straight plank","Lower under control","Press back to the top"],poses:[[[42,34],[52,48,100,65,157,65,204,83],[100,65,89,96,70,108],[157,65,175,91,204,83]],[[42,49],[52,60,100,77,157,77,204,83],[100,77,88,91,70,108],[157,77,175,91,204,83]],[[42,34],[52,48,100,65,157,65,204,83],[100,65,89,96,70,108],[157,65,175,91,204,83]]]},
 "squat":{labels:["Stand tall","Sit hips down and back","Drive through feet to stand"],poses:[[[112,16],[112,30,112,61,112,88,112,113],[112,43,87,57,78,75],[112,43,137,57,146,75],[112,88,91,100,86,119],[112,88,134,100,139,119]],[[112,16],[112,30,112,59,112,76,112,93],[112,43,91,52,86,72],[112,43,133,52,138,72],[112,76,91,91,83,119],[112,76,134,91,143,119]],[[112,16],[112,30,112,61,112,88,112,113],[112,43,87,57,78,75],[112,43,137,57,146,75],[112,88,91,100,86,119],[112,88,134,100,139,119]]]},
 "reverse-lunge":{labels:["Stand with feet hip-width","Step back and lower","Push through front foot"],poses:[[[112,16],[112,30,112,61,112,88,112,113],[112,43,88,56,82,76],[112,43,136,56,142,76],[112,88,100,103,98,119],[112,88,128,103,130,119]],[[112,16],[112,30,112,61,112,88,112,113],[112,43,88,56,82,76],[112,43,136,56,142,76],[112,88,94,98,88,119],[112,88,146,99,176,119]],[[112,16],[112,30,112,61,112,88,112,113],[112,43,88,56,82,76],[112,43,136,56,142,76],[112,88,100,103,98,119],[112,88,128,103,130,119]]]},
 "pull-up":{labels:["Hang with controlled grip","Pull chest upward","Lower smoothly"],poses:[[[112,16],[112,30,112,65,112,90,112,116],[112,39,87,28,78,7],[112,39,137,28,146,7],[112,90,98,103,94,118],[112,90,126,103,130,118]],[[112,16],[112,30,112,59,112,86,112,116],[112,39,91,29,82,8],[112,39,133,29,142,8],[112,86,98,101,94,118],[112,86,126,101,130,118]],[[112,16],[112,30,112,65,112,90,112,116],[112,39,87,28,78,7],[112,39,137,28,146,7],[112,90,98,103,94,118],[112,90,126,103,130,118]]]},
 "dead-bug":{labels:["Lie on back, knees bent","Extend opposite arm and leg","Return with control"],poses:[[[54,83],[67,83,102,83,138,83,176,83],[102,83,90,59,88,37],[102,83,124,59,126,37],[138,83,153,56,174,47],[138,83,154,105,176,113]],[[54,83],[67,83,102,83,138,83,176,83],[102,83,85,62,67,47],[102,83,124,59,126,37],[138,83,166,91,196,104],[138,83,154,105,176,113]],[[54,83],[67,83,102,83,138,83,176,83],[102,83,90,59,88,37],[102,83,124,59,126,37],[138,83,153,56,174,47],[138,83,154,105,176,113]]]},
 "band-row":{labels:["Stand tall with band tension","Pull elbows toward ribs","Return slowly"],poses:[[[112,16],[112,30,112,61,112,88,112,113],[112,43,87,58,72,68],[112,43,137,58,152,68],[112,88,99,103,96,119],[112,88,125,103,128,119]],[[112,16],[112,30,112,61,112,88,112,113],[112,43,95,55,104,64],[112,43,129,55,120,64],[112,88,99,103,96,119],[112,88,125,103,128,119]],[[112,16],[112,30,112,61,112,88,112,113],[112,43,87,58,72,68],[112,43,137,58,152,68],[112,88,99,103,96,119],[112,88,125,103,128,119]]]},
 "dumbbell-row":{labels:["Hinge with back neutral","Row weight toward hip","Lower weight slowly"],poses:[[[112,16],[112,30,126,55,151,72,175,91],[126,55,96,61,85,79],[126,55,148,40,164,42],[151,72,139,98,133,119],[151,72,180,89,195,111]],[[112,16],[112,30,126,55,151,72,175,91],[126,55,112,45,116,65],[126,55,148,40,164,42],[151,72,139,98,133,119],[151,72,180,89,195,111]],[[112,16],[112,30,126,55,151,72,175,91],[126,55,96,61,85,79],[126,55,148,40,164,42],[151,72,139,98,133,119],[151,72,180,89,195,111]]]},
 "glute-bridge":{labels:["Lie down, knees bent","Lift hips without arching","Lower with control"],poses:[[[40,84],[53,84,88,84,121,84,159,84],[88,84,88,58,78,47],[88,84,110,62,121,84],[121,84,145,70,161,49],[121,84,143,105,167,113]],[[40,84],[53,84,88,66,121,66,159,84],[88,66,88,45,78,34],[88,66,110,46,121,66],[121,66,145,56,161,49],[121,66,143,105,167,113]],[[40,84],[53,84,88,84,121,84,159,84],[88,84,88,58,78,47],[88,84,110,62,121,84],[121,84,145,70,161,49],[121,84,143,105,167,113]]]},
 "hip-hinge":{labels:["Stand with soft knees","Push hips back, spine neutral","Return to standing"],poses:[[[112,16],[112,30,112,61,112,88,112,113],[112,43,87,57,82,75],[112,43,137,57,142,75],[112,88,99,103,96,119],[112,88,125,103,128,119]],[[112,16],[112,30,128,55,151,72,175,91],[128,55,101,62,88,80],[128,55,151,40,166,42],[151,72,139,98,133,119],[151,72,180,89,195,111]],[[112,16],[112,30,112,61,112,88,112,113],[112,43,87,57,82,75],[112,43,137,57,142,75],[112,88,99,103,96,119],[112,88,125,103,128,119]]]},
 "cat-cow":{labels:["Start on hands and knees","Gently round your back","Move into a comfortable extension"],poses:[[[67,30],[78,43,112,49,146,43,171,30],[78,43,68,70,62,96],[171,30,180,60,188,96],[112,49,102,75,94,97],[146,43,156,70,166,97]],[[67,30],[78,43,112,34,146,43,171,30],[78,43,68,70,62,96],[171,30,180,60,188,96],[112,34,102,68,94,97],[146,43,156,70,166,97]],[[67,30],[78,43,112,58,146,43,171,30],[78,43,68,70,62,96],[171,30,180,60,188,96],[112,58,102,75,94,97],[146,43,156,70,166,97]]]}
};
const EXERCISE_POSE_FAMILY = {"underhand-inverted-row":"band-row","bench-dip":"push-up","close-grip-push-up":"push-up","diamond-push-up":"push-up","pike-push-up":"push-up","elevated-pike-push-up":"push-up","abdominal-crunch":"dead-bug","tuck-crunch":"dead-bug","reverse-crunch":"dead-bug","bent-knee-leg-raise":"dead-bug","side-plank":"push-up","bicycle-crunch":"dead-bug","bird-dog":"cat-cow","walking-lunge":"reverse-lunge","split-squat":"reverse-lunge","single-leg-glute-bridge":"glute-bridge","donkey-kick":"cat-cow","hamstring-walkout":"glute-bridge","single-leg-hip-hinge":"hip-hinge","standing-calf-raise":"squat","single-leg-calf-raise":"squat","feet-elevated-push-up":"push-up","wide-grip-push-up":"push-up","incline-push-up":"push-up","chest-dip":"push-up","wide-grip-pull-up":"pull-up","chin-up":"pull-up","inverted-row":"band-row","scapular-pull-up":"pull-up","reverse-snow-angel":"cat-cow","modified-superman-hold":"dead-bug","hanging-knee-raise":"pull-up"};
const EXERCISE_MOTION = {
 "push-up":["Set your plank","↓ Lower your chest","↑ Press the floor away"],
 "squat":["Stand tall","↓ Sit hips down and back","↑ Drive through your feet"],
 "reverse-lunge":["Stand with feet hip-width","↙ Step back and lower","↑ Push through the front foot"],
 "pull-up":["Hang from the bar","↑ Pull your chest toward the bar","↓ Lower with control"],
 "dead-bug":["Lie on your back, knees raised","↔ Reach opposite arm and leg away","↩ Bring them back slowly"],
 "band-row":["Stand tall with band stretched","← Pull elbows toward your ribs","→ Let arms reach forward slowly"],
 "dumbbell-row":["Hinge with one hand supported","↑ Pull the weight toward your hip","↓ Lower the weight slowly"],
 "glute-bridge":["Lie down with knees bent","↑ Lift hips by squeezing glutes","↓ Lower hips with control"],
 "hip-hinge":["Stand with knees soft","← Push hips back, keep back long","→ Bring hips forward to stand"],
 "cat-cow":["Start on hands and knees","↑ Gently round your back","↓ Ease into a comfortable arch"]
};
function exercisePoseSvg(pose,exerciseId,index){
 const [head,body,...limbs]=pose;
 const [sx,sy,ux,uy,hx,hy]=body;
 const dx=hx-sx,dy=hy-sy,len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len;
 const torsoPoints=[[sx+nx*15,sy+ny*15],[sx-nx*15,sy-ny*15],[ux-nx*11,uy-ny*11],[hx-nx*14,hy-ny*14],[hx+nx*14,hy+ny*14],[ux+nx*11,uy+ny*11]].map(p=>p.map(v=>v.toFixed(1)).join(",")).join(" ");
 const segment=(p1,p2,r1,r2,cls)=>{const vx=p2[0]-p1[0],vy=p2[1]-p1[1],l=Math.hypot(vx,vy)||1,px=-vy/l,py=vx/l;const n1=[p1[0]+px*r1,p1[1]+py*r1],n2=[p2[0]+px*r2,p2[1]+py*r2],n3=[p2[0]-px*r2,p2[1]-py*r2],n4=[p1[0]-px*r1,p1[1]-py*r1];return '<path class="'+cls+'" d="M'+n1.join(' ' )+' Q'+(p1[0]+vx*.18+px*r1*1.2)+' '+(p1[1]+vy*.18+py*r1*1.2)+' '+n2.join(' ')+' Q'+(p2[0]+vx*.08)+' '+(p2[1]+vy*.08)+' '+n3.join(' ')+' Q'+(p1[0]+vx*.82-px*r1*1.2)+' '+(p1[1]+vy*.82-py*r1*1.2)+' '+n4.join(' ')+' Q'+p1.join(' ')+' '+n1.join(' ')+'Z"/>';};
 let limbShapes='',joints='',hands='',shoes='';
 limbs.forEach((points,i)=>{const p=[points.slice(0,2),points.slice(2,4),points.slice(4,6)],arm=i<2;limbShapes+=segment(p[0],p[1],arm?8:10,arm?7:9,arm?'guide-arm-segment':'guide-leg-segment')+segment(p[1],p[2],arm?7:8,arm?5.5:6.5,arm?'guide-arm-segment':'guide-leg-segment');joints+='<circle class="guide-joint" cx="'+p[1][0]+'" cy="'+p[1][1]+'" r="'+(arm?7:8)+'"/>';if(arm)hands+='<circle class="guide-hand" cx="'+p[2][0]+'" cy="'+p[2][1]+'" r="5"/>';else shoes+='<ellipse class="guide-shoe" cx="'+(p[2][0]+4)+'" cy="'+(p[2][1]+1)+'" rx="9" ry="4.5" transform="rotate(0 '+p[2][0]+' '+p[2][1]+')"/>';});
 let equipment='<path class="guide-floor" d="M10 124H220"/>';
 if(exerciseId.includes("pull-up")||exerciseId==="chin-up"||exerciseId.includes("hanging"))equipment+='<path class="guide-equipment" d="M61 9H163 M66 9V17 M158 9V17"/>';
 if(exerciseId.includes("row"))equipment+='<path class="guide-equipment" d="M32 20V108 M32 20H202 M32 108H202"/>';
 if(exerciseId.includes("dip"))equipment+='<path class="guide-equipment" d="M70 49V111 M160 49V111 M70 49H160"/>';
 if(/push-up|crunch|bug|bridge|plank|snow|superman|bird|dog/.test(exerciseId))equipment+='<rect class="guide-mat" x="18" y="116" width="194" height="8" rx="4"/>';
 const arrow=index===1?'<g class="guide-arrow"><path d="M190 29V54 M182 46L190 54L198 46"/></g>':index===2?'<g class="guide-arrow"><path d="M190 54V29 M182 37L190 29L198 37"/></g>':"";
 return '<svg viewBox="0 0 230 140" role="img" aria-label="Blue athletic demonstrator showing '+exerciseId+' position"><polygon class="guide-shirt" points="'+torsoPoints+'"/><path class="guide-neck" d="M'+(head[0]-4)+' '+(head[1]+7)+'L'+(head[0]-4)+' '+(head[1]+15)+'L'+(head[0]+4)+' '+(head[1]+15)+'L'+(head[0]+4)+' '+(head[1]+7)+'Z"/>'+limbShapes+joints+hands+shoes+'<circle class="guide-head" cx="'+head[0]+'" cy="'+head[1]+'" r="10"/><path class="guide-hair" d="M'+(head[0]-9)+' '+(head[1]-2)+' Q'+(head[0]-7)+' '+(head[1]-14)+' '+(head[0]+4)+' '+(head[1]-9)+' Q'+(head[0]+11)+' '+(head[1]-5)+' '+(head[0]+9)+' '+(head[1]+1)+'"/>'+equipment+arrow+'</svg>';
}
const exercisePhotoRecordId=exerciseId=>"exercise-reference-photo:"+exerciseId;
// Personal photos override the built-in guide. Official app-wide photos can be added later
// as bundled assets without changing this local override/storage model.
function exerciseGuideMarkup(ex,photoRecord=null,officialAsset=null){
 const guide=EXERCISE_POSES[ex.id]||EXERCISE_POSES[EXERCISE_POSE_FAMILY[ex.id]]||EXERCISE_POSES["push-up"];
 const motion=EXERCISE_MOTION[ex.id]||["Starting position","↓ Move smoothly","↑ Return with control"];
 const visual=photoRecord?.dataUrl
  ?'<figure class="exercise-personal-photo"><img src="'+esc(photoRecord.dataUrl)+'" alt="Personal reference photo for '+esc(ex.name)+'"><figcaption>YOUR PERSONAL REFERENCE PHOTO</figcaption></figure><div class="exercise-photo-motion-notes">'+guide.labels.map((label,index)=>'<p><strong>'+(index+1)+'. '+(index===0?"START":index===1?"MOVE":"FINISH")+'</strong> '+esc(motion[index])+' — '+esc(label)+'</p>').join("")+'</div>'
  :officialAsset?.url
   ?'<figure class="exercise-personal-photo"><img src="'+esc(officialAsset.url)+'" alt="Animated male demonstration for '+esc(ex.name)+'" loading="lazy"><figcaption>OFFICIAL ANIMATED DEMONSTRATION</figcaption></figure>'
   :'<div class="exercise-guide-stages">'+guide.poses.map((pose,index)=>'<article class="exercise-guide-stage"><div class="exercise-guide-stage-heading"><span class="exercise-guide-number">'+(index+1)+'</span><strong>'+(index===0?"START":index===1?"MOVE":"FINISH")+'</strong></div><div class="exercise-guide-art">'+exercisePoseSvg(pose,ex.id,index)+'</div><p class="exercise-guide-action">'+esc(motion[index])+'</p><p class="exercise-guide-caption">'+esc(guide.labels[index])+'</p></article>').join("")+'</div>';
 const intro=photoRecord?'Your personal photo is shown below. The movement notes describe the key stages.':officialAsset?.url?'Watch the official animated demonstration, then follow the written technique below.':'Follow the three pictures in order. The arrows show the direction of the movement.';
 return '<section class="exercise-guide"><p class="eyebrow">HOW TO DO IT</p><p class="exercise-guide-intro">'+intro+'</p>'+visual+'<div class="exercise-photo-controls"><button type="button" class="button secondary" data-exercise-photo-pick>Choose / Take Photo</button>'+(photoRecord?'<button type="button" class="text-button" data-exercise-photo-reset>Restore default illustration</button>':'')+'<input class="exercise-photo-input" type="file" accept="image/*" data-exercise-photo-input aria-label="Choose an exercise reference photo"></div><p class="muted small-copy exercise-photo-privacy">Photos are saved only on this device and work offline. On iPhone, the photo picker may also offer Take Photo.</p><p class="muted small-copy">Use a slow, comfortable range. Stop if you feel sharp pain. The visual is a reference; follow the written technique below too.</p></section>';
}
async function optimizeExercisePhoto(file){
 if(!file||!file.type?.startsWith("image/"))throw new Error("Please choose an image file.");
 if(file.size>15*1024*1024)throw new Error("Choose a photo smaller than 15 MB. Optimum Form HER will resize it before saving.");
 const dataUrl=await new Promise((resolve,reject)=>{
  const reader=new FileReader();reader.onerror=()=>reject(new Error("The selected photo could not be read."));reader.onload=()=>resolve(String(reader.result||""));reader.readAsDataURL(file);
 });
 const image=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error("This photo format could not be opened. Try choosing a JPEG or PNG photo."));img.src=dataUrl;});
 const scale=Math.min(1,1400/Math.max(image.naturalWidth,image.naturalHeight));
 const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
 const context=canvas.getContext("2d");if(!context)throw new Error("Photo resizing is not available in this browser.");
 context.drawImage(image,0,0,canvas.width,canvas.height);
 let working=canvas,dataUrlOut=working.toDataURL("image/jpeg",0.76);
 for(let attempt=0;dataUrlOut.length>350000&&attempt<4;attempt++){
  const smaller=document.createElement("canvas"),factor=0.78;
  smaller.width=Math.max(1,Math.round(working.width*factor));smaller.height=Math.max(1,Math.round(working.height*factor));
  const smallerContext=smaller.getContext("2d");if(!smallerContext)break;
  smallerContext.drawImage(working,0,0,smaller.width,smaller.height);working=smaller;
  dataUrlOut=working.toDataURL("image/jpeg",attempt===3?0.48:0.62);
 }
 if(dataUrlOut.length>350000)throw new Error("This photo is still too large after compression. Choose a smaller or simpler image.");
 return dataUrlOut;
}

const TRAINING_LIBRARIES=["Calisthenics","Gym Equipment","Mobility & Recovery"];
const exerciseLibraryRecordId="exercise-training-library-categories";
let exerciseLibraryOverrides={};
const exerciseLibraryOrderRecordId="exercise-library-display-order";
const exerciseDifficultyFilterLevels=["All","Beginner","Intermediate","Expert"];
const routineDifficultyFilterLevels=["All","Beginner","Intermediate","Expert"];
const EXPERT_EXERCISE_ID_PATTERN=/(one-arm|muscle-up|handstand|pistol|planche|front-lever|back-lever|human-flag|dragon-flag|archer|plyometric|explosive|weighted|advanced)/i;
const INTERMEDIATE_EXERCISE_ID_PATTERN=/(pull-up|chin-up|inverted-row|band-row|dumbbell-row|reverse-lunge|walking-lunge|split-squat|side-plank|bicycle|hanging-knee|pike-push|bench-dip|chest-dip|single-leg|hamstring-walkout|scapular-pull|decline|feet-elevated|burpee|mountain-climber|jump-squat|reverse-crunch)/i;
let exerciseLibraryOrder=[];
let libraryDifficulty="All";
let routineDifficulty="All";
function exerciseDifficulty(ex){if(EXPERT_EXERCISE_ID_PATTERN.test(ex.id+" "+ex.name))return "Expert";if(INTERMEDIATE_EXERCISE_ID_PATTERN.test(ex.id+" "+ex.name))return "Intermediate";return "Beginner";}
function planDifficulty(plan){const levels=(Array.isArray(plan?.exerciseIds)?plan.exerciseIds:[]).map(id=>exerciseDifficulty(EXERCISES.find(ex=>ex.id===id)||{id,name:id}));return levels.includes("Expert")?"Expert":levels.includes("Intermediate")?"Intermediate":"Beginner";}
function orderedLibraryExercises(){const byId=new Map(EXERCISES.map(ex=>[ex.id,ex]));const saved=exerciseLibraryOrder.filter(id=>byId.has(id));const missing=EXERCISES.map(ex=>ex.id).filter(id=>!saved.includes(id));return [...saved,...missing].map(id=>byId.get(id)).filter(Boolean);}
function visibleLibraryExercises(){return orderedLibraryExercises().filter(ex=>(category==="All"||exerciseTrainingLibrary(ex)===category)&&(libraryDifficulty==="All"||exerciseDifficulty(ex)===libraryDifficulty));}
async function saveExerciseLibraryOrder(nextOrder){const validIds=new Set(EXERCISES.map(ex=>ex.id));const unique=nextOrder.filter((id,index)=>validIds.has(id)&&nextOrder.indexOf(id)===index);exerciseLibraryOrder=[...unique,...EXERCISES.map(ex=>ex.id).filter(id=>!unique.includes(id))];await putRecord("workouts",{id:exerciseLibraryOrderRecordId,kind:"exercise-library-display-order",value:exerciseLibraryOrder,updatedAt:new Date().toISOString()});}

function exerciseTrainingLibrary(ex){return exerciseLibraryOverrides[ex.id]||((ex.category==="Gym Equipment"?"Gym Equipment":ex.category==="Mobility & Recovery"?"Mobility & Recovery":"Calisthenics"));}
async function saveExerciseTrainingLibrary(exerciseId,value){
 if(!TRAINING_LIBRARIES.includes(value))return;
 exerciseLibraryOverrides={...exerciseLibraryOverrides,[exerciseId]:value};
 await putRecord("workouts",{id:exerciseLibraryRecordId,kind:"exercise-training-library-categories",value:exerciseLibraryOverrides,updatedAt:new Date().toISOString()});
}

async function showExerciseDetail(root,ex){
 const overlay=document.createElement("div");overlay.className="detail-sheet";
 const rows=[["Muscles worked",ex.muscles],["Technique",ex.technique],["Breathing",ex.breathing],["Common mistakes",ex.mistakes],["Safety",ex.safety],["Easier variation",ex.easier],["Harder variation",ex.harder]];
 let photoRecord=null;
 try{photoRecord=await getRecord("progress",exercisePhotoRecordId(ex.id));}catch(error){console.warn("Exercise photo lookup:",error);}
 let officialAsset=null;
 try{officialAsset=await officialExerciseMediaFor(ex.id);}catch(error){console.warn("Official exercise media lookup:",error);}
 overlay.innerHTML='<div class="detail-sheet-inner exercise-detail-inner" role="dialog" aria-modal="true" aria-label="'+esc(ex.name)+' exercise guide"><button class="detail-close" aria-label="Close">×</button><h3>'+esc(ex.name)+'</h3><div class="field exercise-library-field"><label for="exercise-library-'+esc(ex.id)+'">Training library</label><select id="exercise-library-'+esc(ex.id)+'" data-exercise-library="'+esc(ex.id)+'">'+TRAINING_LIBRARIES.map(value=>'<option value="'+esc(value)+'" '+(exerciseTrainingLibrary(ex)===value?'selected':'')+'>'+esc(value)+'</option>').join("")+'</select><p class="muted small-copy">Choose which training library this exercise belongs to. Your choice is saved on this device.</p></div>'+exerciseGuideMarkup(ex,photoRecord,officialAsset)+rows.map(x=>'<h4>'+esc(x[0])+'</h4><p>'+esc(x[1])+'</p>').join("")+'</div>';
 root.append(overlay);
 const close=()=>overlay.remove();
 const librarySelect=overlay.querySelector("[data-exercise-library]");
 librarySelect?.addEventListener("change",async()=>{librarySelect.disabled=true;try{await saveExerciseTrainingLibrary(ex.id,librarySelect.value);notice="Exercise library updated.";}catch(error){librarySelect.value=exerciseTrainingLibrary(ex);alert("The category could not be saved. Check available device storage.");}finally{librarySelect.disabled=false;}});
 overlay.querySelector(".detail-close").addEventListener("click",close);overlay.addEventListener("click",e=>{if(e.target===overlay)close();});
 const picker=overlay.querySelector("[data-exercise-photo-pick]"),input=overlay.querySelector("[data-exercise-photo-input]");
 picker?.addEventListener("click",()=>input?.click());
 input?.addEventListener("change",async()=>{
  const file=input.files?.[0];if(!file)return;
  picker.disabled=true;picker.textContent="Preparing photo…";
  try{
   const dataUrl=await optimizeExercisePhoto(file);
   await putRecord("progress",{id:exercisePhotoRecordId(ex.id),kind:"exercise-reference-photo",exerciseId:ex.id,exerciseName:ex.name,dataUrl,updatedAt:new Date().toISOString()});
   close();await showExerciseDetail(root,ex);
  }catch(error){alert(error?.message||"The photo could not be saved. Please try another image.");picker.disabled=false;picker.textContent="Choose / Take Photo";input.value="";}
 });
 overlay.querySelector("[data-exercise-photo-reset]")?.addEventListener("click",async()=>{
  if(!confirm("Restore the built-in illustration for "+ex.name+"? Your personal exercise photo will be removed from this device."))return;
  try{await deleteRecord("progress",exercisePhotoRecordId(ex.id));close();await showExerciseDetail(root,ex);}
  catch(error){alert(error?.message||"The personal photo could not be removed.");}
 });
}

function exerciseMarkup(ex) {
 const library=exerciseTrainingLibrary(ex),difficulty=exerciseDifficulty(ex);
 return '<article class="exercise-card" draggable="true" data-exercise-drag-id="'+esc(ex.id)+'"><div class="exercise-card-topline"><span class="pill">'+esc(library)+'</span><span class="pill exercise-difficulty-pill">'+esc(difficulty)+'</span><span class="exercise-drag-grip" aria-hidden="true">⠿</span></div><h4>'+esc(ex.name)+'</h4><p class="muted small-copy">'+esc(ex.muscles)+'</p><label class="exercise-library-inline">Training library<select data-exercise-library="'+esc(ex.id)+'">'+TRAINING_LIBRARIES.map(value=>'<option value="'+esc(value)+'" '+(library===value?'selected':'')+'>'+esc(value)+'</option>').join("")+'</select></label><div class="exercise-reorder-controls"><button type="button" class="button secondary" data-library-move="up" aria-label="Move '+esc(ex.name)+' up">↑</button><button type="button" class="button secondary" data-library-move="down" aria-label="Move '+esc(ex.name)+' down">↓</button><button class="text-button" data-exercise-info="'+esc(ex.id)+'">View technique and safety</button></div></article>';
}

const SUBSTITUTION_OPTIONS = {
 "pull-up": ["band-row","dumbbell-row"],
 "band-row": ["dumbbell-row","pull-up"],
 "dumbbell-row": ["band-row","pull-up"],
 "glute-bridge": ["hip-hinge"],
 "hip-hinge": ["glute-bridge"]
};
const SUBSTITUTION_REASONS = {
 "pull-up": "Pulling alternative: shifts from vertical pulling to a supported or band-resisted row.",
 "band-row": "Pulling alternative: changes the equipment or pulling angle while keeping the upper-back emphasis.",
 "dumbbell-row": "Pulling alternative: changes the equipment or pulling angle while keeping the upper-back emphasis.",
 "glute-bridge": "Hip-extension alternative: changes from floor-based hip extension to a standing hinge drill.",
 "hip-hinge": "Hip-extension alternative: changes from a standing hinge drill to floor-based hip extension."
};
export const buildWorkoutSubstitutionOptions=(exerciseId)=>{
 const options=(SUBSTITUTION_OPTIONS[exerciseId]||[]).map(key=>EXERCISES.find(x=>x.id===key)).filter(Boolean);
 return options.map(exercise=>({id:exercise.id,name:exercise.name,category:exercise.category,muscles:exercise.muscles,safety:exercise.safety,reason:SUBSTITUTION_REASONS[exerciseId]||"Related movement alternative."}));
};
function substitutionMarkup(entry,index,exercise) {
 const alternatives=buildWorkoutSubstitutionOptions(entry.exerciseId);
 if(!alternatives.length)return '<p class="muted small-copy substitution-note">No close substitute is listed for this movement. Keep the original exercise or adjust your plan before starting.</p>';
 return '<label class="substitution-label">Matched movement alternative<select data-substitute="'+index+'"><option value="'+esc(exercise.id)+'" selected>Keep '+esc(exercise.name)+'</option>'+alternatives.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join("")+'</select></label><p class="muted small-copy substitution-note">'+esc(SUBSTITUTION_REASONS[entry.exerciseId]||"Related movement alternative.")+'</p><div class="substitution-detail"><strong>'+esc(exercise.category)+' · '+esc(exercise.muscles)+'</strong><p class="muted small-copy">'+esc(exercise.safety)+'</p><p class="muted small-copy">Your planned sets, reps or hold time, rest and tempo stay the same. The movement may feel different, so adjust the logged result to what you actually complete. Check equipment, comfort and technique before switching.</p></div>';
}
export async function renderWorkout(root, {planId=null,routinePlan=null} = {}) {
 const libraryRecord=await getRecord("workouts",exerciseLibraryRecordId);
 exerciseLibraryOverrides=libraryRecord?.value&&typeof libraryRecord.value==="object"?libraryRecord.value:{};
 const orderRecord=await getRecord("workouts",exerciseLibraryOrderRecordId);
 exerciseLibraryOrder=Array.isArray(orderRecord?.value)?orderRecord.value.filter(value=>typeof value==="string"):[];
 const preferenceRecord=await getRecord("settings","preferences");
 const imperial=preferenceRecord?.value?.units==="imperial";
 sessionImperialUnits=imperial;
 const bodyUnit=imperial?"lb":"kg",waistUnit=imperial?"in":"cm";
 const displayAssessment=(key,value)=>{if(value==null)return "";const converted=key==="bodyweight"&&imperial?Number(value)*2.2046226218:key==="waist"&&imperial?Number(value)/2.54:Number(value);return (Math.round(converted*10)/10).toString();};
 await compactOldSessions();
 const interrupted = (await getAllRecords("workouts")).find(x=>x.kind==="active-session");
 if(interrupted){if(confirm(interrupted.guidedRoutine?"An unfinished guided daily routine was saved on this device. Would you like to resume where you paused?":"An unfinished workout was saved on this device. Would you like to resume it?")){active=restoreActiveWorkoutState(interrupted);await putRecord("workouts",active);notice=interrupted.guidedRoutine?"Your guided routine was restored at the paused exercise and timer.":"Your workout was restored at the next uncompleted set.";renderSession(root);return;}await deleteRecord("workouts",interrupted.id);active=null;}
 const saved = await getAllRecords("workouts");
 const progress = await getAllRecords("progress");
 const activePlanRecord=await getRecord("settings","activeWorkoutPlans");
 let activePlanIds=Array.isArray(activePlanRecord?.value)?activePlanRecord.value.filter(value=>typeof value==="string"):[];
 const plans = STARTER.concat(saved.filter(x=>x.kind==="plan"));
 root.innerHTML = '<section class="screen-content workout-screen"><p class="eyebrow">TRAINING</p><h2>Workout Centre</h2><p class="muted">Choose a plan, explore exercise technique, or build a session of your own.</p>'+(notice?'<p class="inline-notice" role="status">'+esc(notice)+'</p>':'')+'<div class="workout-tabs"><button class="workout-tab selected" data-tab="plans">Plans</button><button class="workout-tab" data-tab="active-plans">Active Plans</button><button class="workout-tab" data-tab="library">Exercise Library</button><button class="workout-tab" data-tab="builder">Create Plan</button><button class="workout-tab" data-tab="weekly-planner">Automatic Weekly Planner</button><button class="workout-tab" data-tab="history">History</button><button class="workout-tab" data-tab="progression">Progress</button><button class="workout-tab" data-tab="assessment">Assessment</button><button class="workout-tab" data-tab="weekly">Weekly Review</button><button class="workout-tab" data-tab="recovery">Recovery</button></div><div id="workout-panel"></div><button class="button secondary workout-home" data-go="home">Back to Home</button></section>';
 const panel = root.querySelector("#workout-panel");
 const tabs = Array.from(root.querySelectorAll("[data-tab]"));
 const historyFilters={from:"",to:"",plan:"",exercise:""};
 let progressionRange="90";
 let currentTab="plans";
 function show(tab) {
  currentTab=tab;
  tabs.forEach(b=>b.classList.toggle("selected",b.dataset.tab===tab));
  if(tab==="plans") {
   const sessions=saved.filter(x=>x.kind==="session");
   const planReviews=plans.map(plan=>({plan,suggestions:buildWorkoutPlanImprovementSuggestions(plan,sessions)}));
   panel.innerHTML='<div class="section-heading"><h3>Recommended and saved plans</h3><p class="muted small-copy">Activate the plans you are currently following. Filter routines by their most challenging exercise.</p></div><div class="filter-row">'+routineDifficultyFilterLevels.map(level=>'<button class="filter-chip '+(routineDifficulty===level?"selected":"")+'" data-routine-difficulty="'+esc(level)+'">'+esc(level)+'</button>').join("")+'</div><div class="plan-list">'+plans.filter(plan=>routineDifficulty==="All"||planDifficulty(plan)===routineDifficulty).map(plan=>planMarkup(plan,activePlanIds.includes(plan.id))).join("")+'</div><h4>Optional plan-improvement reviews</h4><div class="history-list">'+planReviews.map(({plan,suggestions})=>'<article class="history-card"><strong>'+esc(plan.name)+'</strong>'+suggestions.map(item=>'<p class="muted small-copy">'+esc(item.message)+'</p>').join("")+'<button class="text-button" data-plan-review="'+esc(plan.id)+'">Review plan</button></article>').join("")+'</div>';
  }
  if(tab==="active-plans") { const activePlans=plans.filter(plan=>activePlanIds.includes(plan.id)); const filteredPlans=activePlans.filter(plan=>routineDifficulty==="All"||planDifficulty(plan)===routineDifficulty); panel.innerHTML='<div class="section-heading"><h3>Active Plans</h3><p class="muted small-copy">Only plans you have activated appear here. Filter by difficulty; deactivating a plan never deletes it.</p></div><div class="filter-row">'+routineDifficultyFilterLevels.map(level=>'<button class="filter-chip '+(routineDifficulty===level?"selected":"")+'" data-routine-difficulty="'+esc(level)+'">'+esc(level)+'</button>').join("")+'</div>'+(filteredPlans.length?'<div class="plan-list">'+filteredPlans.map(plan=>planMarkup(plan,true)).join("")+'</div>':'<section class="empty-state"><h3>No matching active plans</h3><p class="muted small-copy">Choose another difficulty or activate a plan from the Plans tab.</p></section>'); }
  if(tab==="library") { const libraryCategories=["All",...TRAINING_LIBRARIES]; panel.innerHTML='<div class="exercise-filter-group"><p class="muted small-copy filter-group-title"><strong>Exercise Type</strong></p><div class="filter-row">'+libraryCategories.map(x=>'<button class="filter-chip '+(category===x?"selected":"")+'" data-filter="'+esc(x)+'">'+esc(x)+'</button>').join("")+'</div></div><div class="exercise-filter-group"><p class="muted small-copy filter-group-title"><strong>Difficulty Level</strong></p><div class="filter-row">'+exerciseDifficultyFilterLevels.map(level=>'<button class="filter-chip '+(libraryDifficulty===level?"selected":"")+'" data-library-difficulty="'+esc(level)+'">'+esc(level)+'</button>').join("")+'</div></div><div class="exercise-list" id="exercise-library-list">'+orderedLibraryExercises().filter(x=>category==="All"||exerciseTrainingLibrary(x)===category).filter(x=>libraryDifficulty==="All"||exerciseDifficulty(x)===libraryDifficulty).map(exerciseMarkup).join("")+'</div>'; }
  if(tab==="builder") {
   const p = editingPlan;
   panel.innerHTML='<div class="section-heading"><h3>'+(p?"Edit workout plan":"Create a workout plan")+'</h3><p class="muted small-copy">Choose exercises suited to your ability and equipment.</p></div><form id="plan-builder" class="plan-builder"><div class="field"><label for="plan-name">Plan name</label><input id="plan-name" maxlength="60" required placeholder="e.g. My upper body plan" value="'+esc(p?.name||"")+'"></div><div class="field"><label for="plan-goal">Main goal</label><select id="plan-goal">'+["General fitness","Muscle development","Strength","Endurance","Agility","Mobility"].map(x=>'<option '+((p?.goal||"General fitness")===x?"selected":"")+'>'+x+'</option>').join("")+'</select></div><div class="field"><label for="plan-time-limit">Available workout time (minutes, optional)</label><input id="plan-time-limit" type="number" min="5" max="180" step="5" placeholder="e.g. 30" value="'+(p?.timeLimitMinutes||"")+'"><p class="muted small-copy">The estimate includes a 5-minute warm-up, working sets, planned rest, exercise transitions and a 5-minute cool-down. You can skip optional routines; actual time varies.</p><p class="muted small-copy" id="plan-time-estimate" aria-live="polite"></p></div><div class="field"><label for="plan-format">Workout structure</label><select id="plan-format"><option value="straight" '+((p?.workoutFormat||"straight")==="straight"?"selected":"") +'>Straight sets</option><option value="superset" '+(p?.workoutFormat==="superset"?"selected":"") +'>Supersets (choose groups)</option><option value="circuit" '+(p?.workoutFormat==="circuit"?"selected":"") +'>Circuit (one round through all exercises)</option></select><p class="muted small-copy">For supersets, assign the same group letter to exercises you want to alternate. Exercises set to No group are performed individually. Circuits move through selected exercises once per round.</p></div><fieldset class="field-group"><legend>Select exercises</legend><div class="builder-exercises">'+orderedExercises(EXERCISES,p?.exerciseIds||[]).map(x=>{const cfg=p?.exerciseSettings?.[x.id]||{};return '<fieldset class="exercise-config"><div class="exercise-config-heading"><label class="check-option"><input type="checkbox" name="plan-exercise" value="'+esc(x.id)+'" '+(p?.exerciseIds?.includes(x.id)?"checked":"")+'><span>'+esc(x.name)+'</span></label><div class="exercise-order-controls"><button type="button" class="button secondary" data-move-exercise="up" aria-label="Move '+esc(x.name)+' up">↑</button><button type="button" class="button secondary" data-move-exercise="down" aria-label="Move '+esc(x.name)+' down">↓</button></div></div><div class="config-grid"><label>Sets<input type="number" name="sets-'+esc(x.id)+'" min="1" max="10" value="'+(cfg.sets||3)+'"></label><label>Set type<select name="mode-'+esc(x.id)+'"><option value="reps" '+((cfg.mode||"reps")==="reps"?"selected":"") +'>Repetitions</option><option value="timed" '+(cfg.mode==="timed"?"selected":"") +'>Timed hold</option></select></label><label>Reps<input type="number" name="reps-'+esc(x.id)+'" min="1" max="100" value="'+(cfg.reps||10)+'"></label><label>Hold target (sec)<input type="number" name="seconds-'+esc(x.id)+'" min="1" max="900" value="'+(cfg.durationSeconds||30)+'"></label><label>Rest (sec)<input type="number" name="rest-'+esc(x.id)+'" min="0" max="900" step="5" value="'+(cfg.restSeconds??60)+'"></label><label>Tempo<input name="tempo-'+esc(x.id)+'" maxlength="12" value="'+esc(cfg.tempo||"2-0-2")+'" placeholder="2-0-2"></label><label>Superset group<select name="group-'+esc(x.id)+'"><option value="none" '+((cfg.supersetGroup||"none")==="none"?"selected":"") +'>No group</option>'+["A","B","C","D"].map(group=>'<option value="'+group+'" '+(cfg.supersetGroup===group?"selected":"")+'>'+group+'</option>').join("")+'</select></label></div></fieldset>';}).join("")+'</div></fieldset><p class="muted small-copy">Use the arrows to arrange exercises in the order you want to perform them. This order is saved with your plan.</p><div class="plan-actions"><button class="button secondary" type="button" id="cancel-plan-edit">Cancel</button><button class="button primary" type="submit">'+(p?"Save changes":"Save plan")+'</button></div></form>';
   const orderControls=panel.querySelectorAll("[data-move-exercise]");
   const refreshExerciseOrder=()=>{const cards=Array.from(panel.querySelectorAll(".exercise-config"));cards.forEach((card,index)=>{card.querySelector('[data-move-exercise="up"]').disabled=index===0;card.querySelector('[data-move-exercise="down"]').disabled=index===cards.length-1;});};
   orderControls.forEach(button=>button.addEventListener("click",()=>{const card=button.closest(".exercise-config"),direction=button.dataset.moveExercise,neighbor=direction==="up"?card.previousElementSibling:card.nextElementSibling;if(!neighbor)return;if(direction==="up")card.parentElement.insertBefore(card,neighbor);else card.parentElement.insertBefore(neighbor,card);refreshExerciseOrder();}));
   refreshExerciseOrder();
   const updatePlanTimeEstimate=()=>{
    const exerciseIds=Array.from(panel.querySelectorAll('input[name="plan-exercise"]:checked')).map(input=>input.value);
    const exerciseSettings={};
    for(const exerciseId of exerciseIds){
     const read=(field,fallback)=>{const input=panel.querySelector('[name="'+field+'-'+exerciseId+'"]');return input&&input.value!==""?input.value:fallback;};
     exerciseSettings[exerciseId]={mode:read("mode","reps"),durationSeconds:Number(read("seconds",30)),sets:Number(read("sets",3)),reps:Number(read("reps",10)),restSeconds:Number(read("rest",60)),tempo:read("tempo","2-0-2")};
    }
    const timeLimitMinutes=Number(panel.querySelector("#plan-time-limit").value)||null;
    const guidance=buildWorkoutTimeGuidance({exerciseIds,exerciseSettings,timeLimitMinutes});
    panel.querySelector("#plan-time-estimate").textContent=guidance.message+" Estimated total: "+guidance.estimate.minutes+" minutes.";
   };
   panel.querySelectorAll("#plan-builder input,#plan-builder select").forEach(input=>input.addEventListener("input",updatePlanTimeEstimate));
   updatePlanTimeEstimate();
  }

  if(tab==="weekly-planner") { panel.innerHTML="<p class=\"muted small-copy\">Loading your planner…</p>"; renderWeeklyPlanner(panel,EXERCISES).catch(error=>{console.error("Weekly planner:",error);panel.innerHTML="<p class=\"muted\" role=\"alert\">The weekly planner could not be loaded. Your saved workouts and schedule have not been changed.</p>";}); }

  if(tab==="progression") {
   const allSessions=saved.filter(x=>x.kind==="session"&&Number.isFinite(new Date(x.completedAt).getTime())).sort((a,b)=>new Date(b.completedAt)-new Date(a.completedAt));
   const days=progressionRange==="all"?null:Number(progressionRange);
   const cutoff=days===null?null:Date.now()-days*24*60*60*1000;
   const sessions=cutoff===null?allSessions:allSessions.filter(x=>new Date(x.completedAt).getTime()>=cutoff);
   const rangeLabel=progressionRange==="all"?"All recorded history":"Last "+progressionRange+" days";
   const cards=EXERCISES.map(ex=>{
    const completeHistory=buildExerciseProgressHistory(ex.id,sessions,500);
    if(!completeHistory.length)return '<article class="progression-card"><h4>'+esc(ex.name)+'</h4><p class="muted small-copy">No completed sets recorded in this period.</p></article>';
    const summary=summarizeExerciseProgressHistory(completeHistory);
    const history=completeHistory.slice(0,8);
    const latest=history[0],previous=history[1];
    const comparison=summary.change===null?"Set type changed within the period":summary.change>0?"Increased by "+summary.change+" "+summary.unit+" from first to latest recorded session":summary.change<0?"Decreased by "+Math.abs(summary.change)+" "+summary.unit+" from first to latest recorded session":"Same best set from first to latest recorded session";
    const trend=buildExerciseProgressTrend(completeHistory,6);
    const trendRows=trend.map(point=>'<div class="progression-trend-row"><span class="muted small-copy">'+new Date(point.date).toLocaleDateString(undefined,{month:"short",day:"numeric"})+'</span><div class="progression-trend-track" role="presentation"><span class="progression-trend-bar" style="width:'+point.barPercent+'%"></span></div><strong>'+point.bestSet+' '+point.unit+'</strong></div>').join("");
    const rows=history.map(item=>'<article class="progression-history-row"><div><strong>'+new Date(item.date).toLocaleDateString()+'</strong><span class="muted small-copy">'+esc(item.planName)+'</span></div><div><strong>'+item.bestSet+' '+item.unit+'</strong><span class="muted small-copy">'+item.sets+' sets · '+item.total+' total '+(item.mode==="timed"?"seconds":"reps")+'</span></div>'+(item.maxLoad?'<div><strong>'+item.maxLoad+' '+esc(item.loadUnit)+'</strong><span class="muted small-copy">Highest load</span></div>':'')+'</article>').join("");
    return '<article class="progression-card"><div class="progression-head"><h4>'+esc(ex.name)+'</h4><span class="pill">'+summary.sessions+' sessions</span></div><div class="progression-history-summary"><div><span class="muted small-copy">Latest best set</span><strong>'+summary.latestBest+' '+summary.unit+'</strong></div><div><span class="muted small-copy">Period best</span><strong>'+summary.best+' '+summary.unit+'</strong></div><div><span class="muted small-copy">Average best set</span><strong>'+summary.averageBest+' '+summary.unit+'</strong></div></div><p class="muted small-copy">'+esc(comparison)+' · First: '+new Date(summary.firstDate).toLocaleDateString()+' · Latest: '+new Date(summary.latestDate).toLocaleDateString()+'</p><div class="progression-trend" role="img" aria-label="Recent best-set trend for '+esc(ex.name)+'"><h5>Recent best-set trend</h5>'+trendRows+'</div><details class="progression-history-details"><summary>View recent sessions ('+history.length+(summary.sessions>history.length?' of '+summary.sessions:'')+')</summary><div class="progression-history-list">'+rows+'</div></details></article>';
   }).join("");
   panel.innerHTML='<div class="section-heading"><h3>Exercise Progression</h3><p class="muted small-copy">Compare the first and latest best sets across a longer period, see your period best and average, and expand recent sessions. Timed holds and repetitions are analysed separately.</p></div><div class="field progression-range-field"><label for="progression-range">Comparison period</label><select id="progression-range" data-progression-range><option value="30" '+(progressionRange==="30"?"selected":"")+'>Last 30 days</option><option value="90" '+(progressionRange==="90"?"selected":"")+'>Last 90 days</option><option value="365" '+(progressionRange==="365"?"selected":"")+'>Last 12 months</option><option value="all" '+(progressionRange==="all"?"selected":"")+'>All recorded history</option></select></div><p class="muted small-copy">'+rangeLabel+' · '+sessions.length+' completed workout sessions</p>'+(sessions.length?'<div class="progression-list">'+cards+'</div>':'<p class="muted small-copy">No completed workouts in this period. Choose a longer comparison period or complete a workout to build your history.</p>');
  }

  if(tab==="recovery") {
   const sessions=saved.filter(x=>x.kind==="session");
   const todayKey=localWorkoutDateKey(new Date());
   const todayCheckin=progress.find(x=>x.kind==="workout-recovery-checkin"&&x.dateKey===todayKey);
   const todayChoice=progress.find(x=>x.kind==="workout-recovery-choice"&&x.dateKey===todayKey);
   const insights=buildWorkoutRecoveryInsights(sessions,progress);
   const choice=todayChoice?.choice||"suggested";
   const activeChoice=choice==="suggested"?insights.recommendation:choice;
   const labels={planned:"Train as planned",light:"Choose a lighter session",rest:"Take a recovery day"};
   const recoveryHistory=buildWorkoutRecoveryHistory(sessions,progress,14);
   const effortText=insights.effortRated?insights.averageEffort+"/10 average effort across "+insights.effortRated+" rated session(s)":"Effort ratings will appear here as you record them after workouts.";
   panel.innerHTML='<div class="section-heading"><h3>Workout Recovery</h3><p class="muted small-copy">A practical review of recent training load, your session-effort ratings and optional recovery check-ins. This is a guide, not a medical assessment.</p></div><div class="weekly-review-grid"><article class="weekly-review-card"><span class="muted small-copy">Workouts · last 7 days</span><strong>'+insights.sessions+'</strong></article><article class="weekly-review-card"><span class="muted small-copy">Sets completed</span><strong>'+insights.totalSets+'</strong></article><article class="weekly-review-card"><span class="muted small-copy">Hard sessions (8–10/10)</span><strong>'+insights.hardSessions+'</strong></article></div><div class="assessment-guidance"><h4>Suggested approach</h4><strong>'+esc(labels[insights.recommendation])+'</strong><p>'+esc(insights.reason)+'</p><p class="muted small-copy">'+effortText+(insights.hoursSinceLast===null?"":" · Last workout "+(insights.hoursSinceLast<1?Math.round(insights.hoursSinceLast*60)+" minutes ago":Math.round(insights.hoursSinceLast)+" hours ago"))+'</p></div><h4>Your choice for today</h4><p class="muted small-copy">'+(choice==="suggested"?"Currently following the app suggestion.":"Your selection overrides the suggestion for today only. It does not change your workout plan or schedule.")+'</p><div class="plan-actions"><button class="button '+(choice==="suggested"?"primary":"secondary")+'" data-recovery-choice="suggested">Use suggestion</button><button class="button '+(activeChoice==="planned"&&choice!=="suggested"?"primary":"secondary")+'" data-recovery-choice="planned">Train as planned</button><button class="button '+(activeChoice==="light"&&choice!=="suggested"?"primary":"secondary")+'" data-recovery-choice="light">Lighter session</button><button class="button '+(activeChoice==="rest"&&choice!=="suggested"?"primary":"secondary")+'" data-recovery-choice="rest">Recovery day</button></div><h4>Today&#39;s recovery check-in</h4><p class="muted small-copy">Optional. Your answers stay on this device and help shape the suggestion for the next 48 hours.</p><form id="workout-recovery-checkin" class="assessment-form"><label>Energy<select name="energy"><option value="normal" '+(todayCheckin?.energy==="normal"?"selected":"")+'>Normal</option><option value="high" '+(todayCheckin?.energy==="high"?"selected":"")+'>High</option><option value="low" '+(todayCheckin?.energy==="low"?"selected":"")+'>Low</option></select></label><label>Muscle soreness<select name="soreness"><option value="none" '+(todayCheckin?.soreness==="none"?"selected":"")+'>None</option><option value="mild" '+(todayCheckin?.soreness==="mild"?"selected":"")+'>Mild</option><option value="moderate" '+(todayCheckin?.soreness==="moderate"?"selected":"")+'>Moderate</option><option value="high" '+(todayCheckin?.soreness==="high"?"selected":"")+'>High</option></select></label><label>Recovery feeling<select name="recovery"><option value="ready" '+(todayCheckin?.recovery==="ready"?"selected":"")+'>Ready</option><option value="unsure" '+(todayCheckin?.recovery==="unsure"?"selected":"")+'>Not sure</option><option value="need-rest" '+(todayCheckin?.recovery==="need-rest"?"selected":"")+'>Need more recovery</option></select></label><button class="button primary" type="submit">Save check-in</button></form><p class="muted small-copy">'+(todayCheckin?"Last check-in: "+new Date(todayCheckin.recordedAt).toLocaleString():"No check-in recorded today.")+'</p><h4>Recent recovery history</h4>'+(recoveryHistory.length?'<div class="history-list">'+recoveryHistory.map(day=>'<article class="history-card"><strong>'+esc(new Date(day.dateKey+"T12:00:00").toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"}))+'</strong><p class="muted small-copy">'+day.sessions+' workout(s)'+(day.averageEffort===null?"":" · "+day.averageEffort+"/10 average effort")+'</p>'+(day.checkin?'<p class="muted small-copy">Check-in: '+esc(day.checkin.energy)+' energy · '+esc(day.checkin.soreness)+' soreness · '+esc(day.checkin.recovery)+'</p>':'')+(day.choice?'<p class="muted small-copy">Daily choice: '+esc(({suggested:"Use suggestion",planned:"Train as planned",light:"Lighter session",rest:"Recovery day"}[day.choice.choice]||"Saved choice"))+'</p>':'')+'</article>').join("")+'</div>':'<p class="muted small-copy">Your saved recovery check-ins and daily choices will appear here. Workout effort ratings are included when available.</p>')+'<p class="muted small-copy">After each workout, you can optionally rate how demanding the session felt from 1 (very easy) to 10 (maximal effort). No rating is required.</p>';
  }
  if(tab==="weekly") {
   const sessions=saved.filter(x=>x.kind==="session"&&x.completedAt).sort((a,b)=>new Date(b.completedAt)-new Date(a.completedAt));
   const now=Date.now(),weekStart=now-7*24*60*60*1000,priorStart=now-14*24*60*60*1000;
   const recent=sessions.filter(x=>new Date(x.completedAt).getTime()>=weekStart);
   const prior=sessions.filter(x=>{const time=new Date(x.completedAt).getTime();return time>=priorStart&&time<weekStart;});
   const totalSets=list=>list.reduce((n,x)=>n+(Number(x.totalSets)||x.entries?.reduce((m,e)=>m+(e.sets?.length||0),0)||0),0);
   const minutes=list=>list.reduce((n,x)=>n+(Number(x.durationMinutes)||0),0);
   const readiness=recent.filter(x=>x.readiness);
   const lowEnergy=readiness.filter(x=>x.readiness.energy==="low").length;
   const highSoreness=readiness.filter(x=>x.readiness.soreness==="high").length;
   const recoveryNeeded=readiness.filter(x=>x.readiness.recovery==="need-rest").length;
   const delta=recent.length-prior.length;
   const recoveryInsights=buildWorkoutRecoveryInsights(sessions,progress);
   const recoveryDateKey=localWorkoutDateKey(new Date());
   const selectedRecoveryChoice=progress.find(item=>item?.kind==="workout-recovery-choice"&&item.dateKey===recoveryDateKey)?.choice||"suggested";
   const suggestion=recent.length===0?"No completed workouts are recorded in the last seven days. If you planned to train, review whether rest, schedule changes or a shorter session would be more appropriate.":(lowEnergy+highSoreness+recoveryNeeded>=2?"Several recent check-ins mentioned low energy, higher soreness or needing rest. Consider keeping the next session lighter or choosing recovery, based on how you feel.":(recent.length>=5?"You completed several sessions this week. Check that recovery days and comfortable movement quality are keeping pace with training.":"Your recent sessions are recorded. Keep building consistency at a pace that leaves room for recovery."));
   panel.innerHTML='<div class="section-heading"><h3>Weekly Workout Review</h3><p class="muted small-copy">A simple look at completed workouts and your optional readiness check-ins. This review does not change your plan or schedule.</p></div><div class="weekly-review-grid"><article class="weekly-review-card"><span class="muted small-copy">Completed workouts</span><strong>'+recent.length+'</strong><p class="muted small-copy">Previous 7 days: '+prior.length+'</p></article><article class="weekly-review-card"><span class="muted small-copy">Sets completed</span><strong>'+totalSets(recent)+'</strong><p class="muted small-copy">Previous 7 days: '+totalSets(prior)+'</p></article><article class="weekly-review-card"><span class="muted small-copy">Training time</span><strong>'+minutes(recent)+' min</strong><p class="muted small-copy">Previous 7 days: '+minutes(prior)+' min</p></article></div><div class="assessment-guidance"><h4>Optional review note</h4><p>'+esc(suggestion)+'</p><p class="muted small-copy">Readiness check-ins in this period: '+readiness.length+' · low energy: '+lowEnergy+' · higher soreness: '+highSoreness+' · requested recovery: '+recoveryNeeded+'</p></div><div class="assessment-guidance"><h4>Recovery recommendation</h4><strong>'+({planned:"Train as planned",light:"Consider a lighter session",rest:"Consider a recovery day"}[recoveryInsights.recommendation])+'</strong><p>'+esc(recoveryInsights.reason)+'</p><p class="muted small-copy">Based on the same seven-day training and check-in review shown in the Recovery tab. No schedule changes are made here.</p>'+(selectedRecoveryChoice!=="suggested"?'<p class="muted small-copy">Your selected approach today: '+esc(({planned:"Train as planned",light:"Lighter session",rest:"Recovery day"}[selectedRecoveryChoice]))+'</p>':'')+'</div><h4>Recent completed sessions</h4>'+(recent.length?'<div class="weekly-session-list">'+recent.map(x=>'<article class="assessment-history-row"><span><strong>'+esc(x.planName||"Workout")+'</strong><br><span class="muted small-copy">'+new Date(x.completedAt).toLocaleDateString()+' · '+(x.durationMinutes||0)+' min · '+(x.totalSets||0)+' sets</span></span><button class="text-button" data-session-detail="'+esc(x.id)+'">Details</button><button class="text-button" data-session-edit="'+esc(x.id)+'">Edit notes</button></article>').join("")+'</div>':'<p class="muted small-copy">No completed workouts in the last seven days. Rest days are valid; this is information, not a missed-target warning.</p>');
  }
  if(tab==="assessment") {
   const assessments=progress.filter(x=>x.kind==="fitness-assessment").sort((a,b)=>new Date(b.recordedAt)-new Date(a.recordedAt));
   const latest=assessments[0],previous=assessments[1];
   const assessmentReviewPreference=progress.find(x=>x.kind==="workout-assessment-review-preference")||null;
   const assessmentReview=buildFitnessAssessmentReview(assessments,assessmentReviewPreference);
   const assessmentReviewMarkup=assessmentReview.status==="first-time"?
    '<div class="assessment-guidance"><h4>Optional starting snapshot</h4><p>No fitness assessments are recorded yet. If useful, you can save a comfortable baseline now and compare it with a future check-in. This is entirely optional.</p></div>':
    assessmentReview.status==="due"?
    '<div class="assessment-guidance"><h4>Optional assessment check-in</h4><p>Your last assessment was '+assessmentReview.daysSince+' days ago. If it suits your training, you may want to record another comfortable snapshot. There is no need to test maximum effort.</p><button class="button secondary" type="button" data-assessment-review-postpone>Remind me in 14 days</button></div>':
    assessmentReview.status==="postponed"?
    '<div class="assessment-guidance"><h4>Assessment check-in postponed</h4><p>Your optional reminder is paused until '+new Date(assessmentReview.nextReviewAt).toLocaleDateString()+'. You can still record an assessment whenever you choose.</p></div>':
    '<div class="assessment-guidance"><h4>Assessment timing</h4><p>Last comfortable snapshot: '+assessmentReview.daysSince+' days ago. The next optional check-in suggestion appears after six weeks. You can assess sooner or skip it entirely.</p></div>';

   const metrics=[["pushUps","Comfortable push-ups","reps"],["squats","Comfortable bodyweight squats","reps"],["plankSeconds","Comfortable plank hold","seconds"],["balanceSeconds","Single-leg balance","seconds"],["bodyweight","Bodyweight",bodyUnit],["waist","Waist measurement",waistUnit]];
   const comparison=latest&&previous?metrics.filter(([key])=>latest.values[key]!=null&&previous.values[key]!=null).map(([key,label,unit])=>{const rawDelta=Number(latest.values[key])-Number(previous.values[key]);const delta=key==="bodyweight"&&imperial?rawDelta*2.2046226218:key==="waist"&&imperial?rawDelta/2.54:rawDelta;const shown=Math.round(delta*10)/10;return '<p class="muted small-copy">'+esc(label)+': '+(shown>0?"+":"")+shown+' '+esc(unit)+' since previous assessment</p>';}).join(""):'<p class="muted small-copy">Record another assessment later to compare measurements.</p>';
   const trends=metrics.map(([key,label,unit])=>{const records=assessments.filter(x=>x.values?.[key]!=null).slice(0,5).reverse();if(records.length<2)return "";return '<article class="assessment-trend-card"><h4>'+esc(label)+'</h4><ol class="assessment-trend-list">'+records.map(x=>'<li><span>'+new Date(x.recordedAt).toLocaleDateString()+'</span><strong>'+esc(displayAssessment(key,x.values[key]))+' '+esc(unit)+'</strong></li>').join("")+'</ol></article>';}).filter(Boolean).join("");

   panel.innerHTML=assessmentReviewMarkup+'<div class="section-heading"><h3>Fitness Assessment Centre</h3><p class="muted small-copy">Optional, repeatable snapshots of comfortable ability and measurements. This is not a test of maximum effort.</p></div><div class="assessment-guidance"><strong>Keep it comfortable</strong><p class="muted small-copy">Use a familiar, pain-free movement and stop with several repetitions in reserve. For timed holds, stop while you can still maintain good form. Skip anything that causes pain, dizziness or unusual discomfort. These results are personal reference points, not grades.</p></div><form id="fitness-assessment-form" class="assessment-form"><h4>Record an assessment</h4><p class="muted small-copy">All fields are optional. Use the same movement variation and conditions when comparing results.</p><div class="assessment-grid"><label>Push-ups (comfortable reps)<input name="pushUps" type="number" min="0" max="200" placeholder="Optional"></label><label>Bodyweight squats (comfortable reps)<input name="squats" type="number" min="0" max="300" placeholder="Optional"></label><label>Plank hold (seconds)<input name="plankSeconds" type="number" min="0" max="600" placeholder="Optional"></label><label>Single-leg balance (seconds)<input name="balanceSeconds" type="number" min="0" max="300" placeholder="Optional"></label><label>Bodyweight ('+bodyUnit+')<input name="bodyweight" type="number" min="'+(imperial?44:20)+'" max="'+(imperial?882:400)+'" step="0.1" placeholder="Optional"></label><label>Waist ('+waistUnit+')<input name="waist" type="number" min="'+(imperial?12:30)+'" max="'+(imperial?98:250)+'" step="0.1" placeholder="Optional"></label></div><label>Notes (optional)<textarea name="notes" maxlength="300" rows="2" placeholder="Movement variation, conditions or observations"></textarea></label><button class="button primary" type="submit">Save assessment</button></form><h4>Latest comparison</h4>'+(latest?'<article class="assessment-card"><strong>'+new Date(latest.recordedAt).toLocaleDateString()+'</strong>'+metrics.filter(([key])=>latest.values[key]!=null).map(([key,label,unit])=>'<p>'+esc(label)+': '+esc(displayAssessment(key,latest.values[key]))+' '+esc(unit)+'</p>').join("")+comparison+'</article>':'<p class="muted small-copy">No assessments recorded yet.</p>')+'<h4>Measurement history</h4>'+(trends?'<div class="assessment-trend-grid">'+trends+'</div>':'<p class="muted small-copy">Record a measurement at least twice to see its history here. Only measurements you choose to enter are shown.</p>')+'<h4>Assessment history</h4>'+(assessments.length?assessments.map(x=>'<article class="assessment-history-row"><strong>'+new Date(x.recordedAt).toLocaleDateString()+'</strong><span class="muted small-copy">'+metrics.filter(([key])=>x.values[key]!=null).length+' measurements recorded</span><button class="text-button" data-assessment-detail="'+esc(x.id)+'">Details</button></article>').join(""):'<p class="muted small-copy">Your saved assessments will appear here.</p>');
  }
  if(tab==="history") {
   const sessions=saved.filter(x=>x.kind==="session").sort((a,b)=>new Date(b.completedAt)-new Date(a.completedAt));
   const cutoff=Date.now()-30*24*60*60*1000;
   const recent=sessions.filter(x=>new Date(x.completedAt).getTime()>=cutoff);
   const older=sessions.filter(x=>new Date(x.completedAt).getTime()<cutoff);
   const summaries=progress.filter(x=>x.kind==="workout-monthly-summary").sort((a,b)=>b.month.localeCompare(a.month));
   const insights=buildWorkoutHistoryInsights(sessions);
   const plansWithHistory=[...new Set(sessions.map(x=>x.planName||"Workout"))].sort((a,b)=>a.localeCompare(b));
   const exercisesWithHistory=[...new Map(sessions.flatMap(x=>(x.entries||[]).map(e=>[e.exerciseId,e.exerciseName||EXERCISES.find(z=>z.id===e.exerciseId)?.name||e.exerciseId])).filter(([key])=>key)).entries()].sort((a,b)=>String(a[1]).localeCompare(String(b[1])));
   const filtered=filterWorkoutHistorySessions(sessions,historyFilters);
   const filterMarkup='<form class="history-filter-form" id="workout-history-filters"><div class="history-filter-grid"><label>From<input type="date" name="from" data-history-filter value="'+esc(historyFilters.from)+'"></label><label>To<input type="date" name="to" data-history-filter value="'+esc(historyFilters.to)+'"></label><label>Workout plan<select name="plan" data-history-filter><option value="">All plans</option>'+plansWithHistory.map(name=>'<option value="'+esc(name)+'" '+(historyFilters.plan===name?'selected':'')+'>'+esc(name)+'</option>').join("")+'</select></label><label>Exercise<select name="exercise" data-history-filter><option value="">All exercises</option>'+exercisesWithHistory.map(([key,name])=>'<option value="'+esc(key)+'" '+(historyFilters.exercise===key?'selected':'')+'>'+esc(name)+'</option>').join("")+'</select></label></div><button class="button secondary" type="button" data-clear-history-filters>Clear filters</button></form>';
   const trendMarkup='<h4>Four-week activity trend</h4><div class="history-trend-grid">'+insights.weeks.map(week=>'<article class="history-card"><strong>'+esc(week.label)+'</strong><p class="muted small-copy">'+week.sessions+' workouts · '+week.sets+' sets · '+week.minutes+' min</p></article>').join("")+'</div><h4>Exercise comparisons</h4>'+(insights.comparisons.length?'<div class="history-list">'+insights.comparisons.map(item=>'<article class="history-card"><div><strong>'+esc(item.name)+'</strong><p class="muted small-copy">Most recent: '+item.latest+' '+item.unit+' · Previous: '+item.previous+' '+item.unit+'</p><p class="muted small-copy">'+(item.change>0?"+":"")+item.change+' '+item.unit+' on best set</p></div></article>').join("")+'</div>':'<p class="muted small-copy">Complete the same exercise in at least two sessions to see a comparison. Timed holds and repetitions are compared separately.</p>');
   panel.innerHTML='<div class="section-heading"><h3>Workout History</h3><p class="muted small-copy">Detailed completed sessions from the last 30 days. Older activity appears as compact monthly totals. Use filters to find sessions by date, plan or exercise.</p></div><div class="history-summary"><div><strong>'+sessions.length+'</strong><span>Saved sessions</span></div><div><strong>'+recent.reduce((n,x)=>n+(x.totalSets||0),0)+'</strong><span>Sets in last 30 days</span></div><div><strong>'+recent.reduce((n,x)=>n+(x.durationMinutes||0),0)+'</strong><span>Minutes in last 30 days</span></div></div>'+filterMarkup+'<p class="muted small-copy" aria-live="polite">Showing '+filtered.length+' of '+sessions.length+' completed sessions</p>'+trendMarkup+'<h4>Matching sessions</h4>'+(filtered.length?'<div class="history-list">'+filtered.map(x=>'<article class="history-card"><div><strong>'+esc(x.planName||"Workout")+'</strong><p class="muted small-copy">'+new Date(x.completedAt).toLocaleDateString()+' · '+(x.durationMinutes||0)+' min · '+(x.totalSets||0)+' sets · Warm-up: '+buildWorkoutPhaseHistorySummary(x).warmup+' · Cool-down: '+buildWorkoutPhaseHistorySummary(x).cooldown+'</p></div><button class="button secondary" data-session-detail="'+esc(x.id)+'">Details</button><button class="text-button" data-session-edit="'+esc(x.id)+'">Edit notes</button></article>').join("")+'</div>':'<p class="muted small-copy">No completed sessions match these filters. Try widening the date range or clearing a filter.</p>')+'<h4>Long-term monthly trends</h4>'+summaries.map(x=>'<article class="history-card"><div><strong>'+esc(x.month)+'</strong><p class="muted small-copy">'+x.sessions+' sessions · '+x.totalSets+' sets · '+x.totalMinutes+' minutes</p></div></article>').join("")+(older.length?'<p class="muted small-copy">'+older.length+' older detailed record(s) are awaiting monthly compaction.</p>':'')+'<button class="button secondary" type="button" data-refresh-history>Refresh history</button>';
  }
 }
 show("plans");
 tabs.forEach(b=>b.addEventListener("click",()=>show(b.dataset.tab)));
 panel.addEventListener("change",async event=>{
  const librarySelect=event.target.closest("[data-exercise-library]");
  if(!librarySelect)return;
  const exercise=EXERCISES.find(item=>item.id===librarySelect.dataset.exerciseLibrary);
  if(!exercise)return;
  librarySelect.disabled=true;
  try{await saveExerciseTrainingLibrary(exercise.id,librarySelect.value);notice=exercise.name+" moved to "+librarySelect.value+".";}catch(error){librarySelect.value=exerciseTrainingLibrary(exercise);notice="The training library could not be saved. Check available device storage.";}finally{librarySelect.disabled=false;}
 });
 panel.addEventListener("click",async event=>{
  if(event.target.closest("#cancel-plan-edit")){editingPlan=null;notice="Plan editing cancelled. No saved plan was changed.";show("plans");return;}

  if(event.target.closest("[data-assessment-review-postpone]")){
   const nextReviewAt=new Date(Date.now()+14*86400000).toISOString();
   await putRecord("progress",{id:"workout-assessment-review-preference",kind:"workout-assessment-review-preference",nextReviewAt,updatedAt:new Date().toISOString()});
   notice="Optional assessment suggestion postponed for 14 days. No workout plan or schedule was changed.";await renderWorkout(root);return;
  }
  const togglePlan=event.target.closest("[data-plan-toggle]");
  if(togglePlan){const plan=plans.find(item=>item.id===togglePlan.dataset.planToggle);if(!plan)return;const next=new Set(activePlanIds);if(next.has(plan.id))next.delete(plan.id);else next.add(plan.id);activePlanIds=[...next];await putRecord("settings",{id:"activeWorkoutPlans",value:activePlanIds,updatedAt:new Date().toISOString()});notice=activePlanIds.includes(plan.id)?plan.name+" activated.":plan.name+" deactivated. The saved plan and workout history were kept.";show(currentTab);return;}
  const planReview=event.target.closest("[data-plan-review]");
  if(planReview){editingPlan=plans.find(plan=>plan.id===planReview.dataset.planReview)||null;if(editingPlan)show("builder");return;}
  const recoveryChoice=event.target.closest("[data-recovery-choice]");
  if(recoveryChoice){
   const dateKey=localWorkoutDateKey(new Date());
   const record={id:"workout-recovery-choice-"+dateKey,kind:"workout-recovery-choice",dateKey,choice:recoveryChoice.dataset.recoveryChoice,updatedAt:new Date().toISOString()};
   await putRecord("progress",record);notice="Today's recovery preference saved. Your workout plan and schedule were not changed.";await renderWorkout(root);return;
  }
  if(event.target.closest("[data-clear-history-filters]")){Object.assign(historyFilters,{from:"",to:"",plan:"",exercise:""});show("history");return;}
  const routineLevel=event.target.closest("[data-routine-difficulty]");
  if(routineLevel){routineDifficulty=routineLevel.dataset.routineDifficulty;show(currentTab);return;}
  const libraryLevel=event.target.closest("[data-library-difficulty]");
  if(libraryLevel){libraryDifficulty=libraryLevel.dataset.libraryDifficulty;show("library");return;}
  const libraryMove=event.target.closest("[data-library-move]");
  if(libraryMove){const card=libraryMove.closest("[data-exercise-drag-id]"),id=card?.dataset.exerciseDragId,visible=visibleLibraryExercises().map(ex=>ex.id),index=visible.indexOf(id),next=index+(libraryMove.dataset.libraryMove==="up"?-1:1);if(index>=0&&next>=0&&next<visible.length){const reordered=[...visible];[reordered[index],reordered[next]]=[reordered[next],reordered[index]];const all=orderedLibraryExercises().map(ex=>ex.id),slots=all.map((value,i)=>visible.includes(value)?i:-1).filter(i=>i>=0);slots.forEach((slot,i)=>all[slot]=reordered[i]);await saveExerciseLibraryOrder(all);notice="Exercise order saved on this device.";show("library");}return;}
  const f=event.target.closest("[data-filter]");
  if(f){category=f.dataset.filter;show("library");return;}
  const exButton=event.target.closest("[data-exercise-info]");
  if(exButton){const ex=EXERCISES.find(x=>x.id===exButton.dataset.exerciseInfo);if(ex)showExerciseDetail(root,ex);return;}
  const adjustButton=event.target.closest("[data-plan-adjust]");
  if(adjustButton){
   const plan=plans.find(item=>item.id===adjustButton.dataset.planAdjust);if(!plan)return;
   const readinessRecord=await getRecord("settings","recovery-readiness");
   const todayKey=localWorkoutDateKey(new Date());
   const todayReadiness=(Array.isArray(readinessRecord?.value?.entries)?readinessRecord.value.entries:[]).find(item=>item?.date===todayKey);
   const substitutions=Object.fromEntries(plan.exerciseIds.map(exerciseId=>[exerciseId,buildWorkoutSubstitutionOptions(exerciseId)]));
   const overlay=document.createElement("div");overlay.className="detail-sheet";
   overlay.innerHTML='<form class="detail-sheet-inner" id="intelligent-adjustment-form" role="dialog" aria-modal="true" aria-label="Intelligent workout adjustments"><button type="button" class="detail-close" aria-label="Close">×</button><p class="eyebrow">PERSONALIZED PLAN REVIEW</p><h3>Smart Adjust: '+esc(plan.name)+'</h3><p class="muted small-copy">Review suggested changes based on today’s readiness, your available time and equipment. Your original plan is never overwritten.</p>'+(todayReadiness?'<p class="inline-notice">Today’s readiness: '+todayReadiness.score+' / 100</p>':'<p class="muted small-copy">No readiness check-in is saved for today. You can still adjust by time and equipment.</p>')+'<div class="field"><label for="adjust-time">Available workout time (minutes)</label><input id="adjust-time" name="availableMinutes" type="number" min="5" max="180" step="5" value="'+esc(plan.timeLimitMinutes||30)+'"></div><div class="field"><label for="adjust-equipment">Equipment available today</label><select id="adjust-equipment" name="equipment"><option value="home">Home / limited equipment</option><option value="gym">Full gym equipment</option></select><p class="muted small-copy">When gym equipment is unavailable, the review checks for a listed alternative. It will not invent a substitute.</p></div><div class="adjustment-preview" id="adjustment-preview" aria-live="polite"><p class="muted small-copy">Choose your time and equipment, then select Preview adjustments.</p></div><div class="session-actions"><button type="button" class="button secondary" data-adjust-preview>Preview adjustments</button><button type="button" class="button primary" data-adjust-apply disabled>Save adjusted copy</button></div><p class="muted small-copy">Saving creates a separate plan. The original plan, schedule and completed workout history remain unchanged.</p></form>';
   root.append(overlay);
   let preview=null;
   const close=()=>overlay.remove();
   overlay.querySelector(".detail-close").addEventListener("click",close);
   overlay.addEventListener("click",event=>{if(event.target===overlay)close();});
   overlay.querySelector("[data-adjust-preview]").addEventListener("click",()=>{
    const form=overlay.querySelector("form");
    const availableMinutes=Number(form.elements.availableMinutes.value);
    if(!Number.isFinite(availableMinutes)||availableMinutes<5||availableMinutes>180){overlay.querySelector("#adjustment-preview").innerHTML='<p class="muted" role="alert">Enter a time between 5 and 180 minutes.</p>';preview=null;overlay.querySelector("[data-adjust-apply]").disabled=true;return;}
    const result=buildIntelligentWorkoutAdjustment(plan,{availableMinutes,readinessScore:todayReadiness?.score,equipment:[form.elements.equipment.value],exercises:EXERCISES,substitutions,estimateDuration:estimateWorkoutDuration});
    preview=result;
    overlay.querySelector("#adjustment-preview").innerHTML='<h4>'+(result.status==="recovery"?"Recovery recommendation":result.status==="preview"?"Suggested adjustments":"Adjustment unavailable")+'</h4><ul>'+result.suggestions.map(item=>'<li>'+esc(item)+'</li>').join("")+'</ul>'+(result.estimate?'<p class="muted small-copy">Estimated adjusted duration: '+result.estimate.minutes+' minutes.</p>':'')+(result.adjustedPlan?'<p class="small-copy"><strong>Exercises retained:</strong> '+result.adjustedPlan.exerciseIds.length+' · <strong>Estimated time:</strong> '+(result.estimate?.minutes??"—")+' min</p>':'');
    overlay.querySelector("[data-adjust-apply]").disabled=!result.adjustedPlan;
   });
   overlay.querySelector("[data-adjust-apply]").addEventListener("click",async()=>{
    if(!preview?.adjustedPlan)return;
    const saveButton=overlay.querySelector("[data-adjust-apply]");saveButton.disabled=true;saveButton.textContent="Saving…";
    const copy={...preview.adjustedPlan,id:id(),kind:"plan",createdAt:new Date().toISOString(),name:plan.name+" — adjusted"};
    try{await putRecord("workouts",copy);close();notice="Adjusted copy saved. Your original plan and history were preserved.";await renderWorkout(root);}
    catch(error){saveButton.disabled=false;saveButton.textContent="Save adjusted copy";overlay.querySelector("#adjustment-preview").insertAdjacentHTML("beforeend",'<p class="muted" role="alert">Could not save the adjusted copy. Your original plan remains unchanged.</p>');}
   });
   return;
  }
  const pButton=event.target.closest("[data-plan-info]");
  if(pButton){const p=plans.find(x=>x.id===pButton.dataset.planInfo);if(p){const names=p.exerciseIds.map(x=>EXERCISES.find(e=>e.id===x)?.name).filter(Boolean);showDetail(root,p.name,[["Goal",p.goal],["Equipment",p.equipment],["Exercises",names.join(", ")],["About",p.description || "Custom workout plan"]]);}return;}
  const edit=event.target.closest("[data-plan-edit]");
  if(edit){editingPlan=plans.find(x=>x.id===edit.dataset.planEdit)||null;show("builder");return;}
  const remove=event.target.closest("[data-plan-delete]");
  if(remove){const p=plans.find(x=>x.id===remove.dataset.planDelete);if(p&&confirm("Delete this saved plan? Completed workout history will remain.")){await deleteRecord("workouts",p.id);activePlanIds=activePlanIds.filter(value=>value!==p.id);await putRecord("settings",{id:"activeWorkoutPlans",value:activePlanIds,updatedAt:new Date().toISOString()});notice="Saved plan deleted. Workout history was kept.";await renderWorkout(root);}return;}
  const editSession=event.target.closest("[data-session-edit]");
  if(editSession){
   const session=saved.find(x=>x.id===editSession.dataset.sessionEdit);
   if(session){
    const overlay=document.createElement("div");overlay.className="detail-sheet";
    overlay.innerHTML='<form class="detail-sheet-inner" id="workout-notes-form" role="dialog" aria-modal="true" aria-label="Edit workout notes"><button type="button" class="detail-close" aria-label="Close">×</button><h3>Edit workout notes</h3><p class="muted small-copy">Add context to this completed session. Exercise results, sets, timing and completion date will remain unchanged.</p><label>Session notes<textarea name="notes" rows="5" maxlength="1000" placeholder="How did the workout feel? Any observations?">'+esc(session.notes||"")+'</textarea></label><p class="muted small-copy">Up to 1,000 characters. Notes stay on this device.</p><div class="session-actions"><button type="button" class="button secondary" data-cancel-notes>Cancel</button><button type="submit" class="button primary">Save notes</button></div></form>';
    root.append(overlay);
    const close=()=>overlay.remove();
    overlay.querySelector(".detail-close").addEventListener("click",close);
    overlay.querySelector("[data-cancel-notes]").addEventListener("click",close);
    overlay.addEventListener("click",event=>{if(event.target===overlay)close();});
    overlay.querySelector("form").addEventListener("submit",async event=>{
     event.preventDefault();
     const updated=updateCompletedWorkoutNotes(session,overlay.querySelector('[name="notes"]').value);
     try{await putRecord("workouts",updated);close();notice="Workout notes updated. Your original session results were preserved.";await renderWorkout(root);}
     catch(error){overlay.querySelector(".muted.small-copy:last-of-type").textContent="Could not save notes. Please try again.";}
    });
   }
   return;
  }
  const detailSession=event.target.closest("[data-session-detail]");
  if(detailSession){const session=saved.find(x=>x.id===detailSession.dataset.sessionDetail);if(session){const rows=[["Completed",new Date(session.completedAt).toLocaleString()],["Duration",(session.durationMinutes||0)+" minutes"],["Total sets",String(session.totalSets||0)],["Workout structure",workoutStructureLabel(session.workoutFormat)],["Warm-up",buildWorkoutPhaseHistorySummary(session).warmup],["Cool-down",buildWorkoutPhaseHistorySummary(session).cooldown],["Session effort",session.effortRating?session.effortRating+"/10":"Not recorded"],["Readiness",session.readiness?[session.readiness.energy+" energy",session.readiness.soreness+" soreness",session.readiness.recovery+" recovery"].join(", "):"Not recorded"],["Exercise results",session.entries.map(e=>{const ex=EXERCISES.find(z=>z.id===e.exerciseId);return formatWorkoutExerciseResult(e,ex?.name||"Exercise");}).join(" · ")]];showDetail(root,session.planName,rows);}return;}
  const assessmentDetail=event.target.closest("[data-assessment-detail]");
  if(assessmentDetail){const item=progress.find(x=>x.id===assessmentDetail.dataset.assessmentDetail);if(item){const labels={pushUps:"Comfortable push-ups",squats:"Comfortable bodyweight squats",plankSeconds:"Plank hold",balanceSeconds:"Single-leg balance",bodyweight:"Bodyweight",waist:"Waist"};const units={pushUps:"reps",squats:"reps",plankSeconds:"seconds",balanceSeconds:"seconds",bodyweight:bodyUnit,waist:waistUnit};const rows=[["Recorded",new Date(item.recordedAt).toLocaleString()],...Object.entries(item.values).filter(([,value])=>value!=null).map(([key,value])=>[labels[key],displayAssessment(key,value)+" "+units[key]]),["Notes",item.notes||"None"]];showDetail(root,"Fitness assessment",rows);}return;}
  if(event.target.closest("[data-refresh-history]")){await renderWorkout(root);return;}
  const start=event.target.closest("[data-plan-start]");
  if(start){const p=plans.find(x=>x.id===start.dataset.planStart);if(p)showReadiness(root,p);}
 });
 panel.addEventListener("dragstart",event=>{const card=event.target.closest("[data-exercise-drag-id]");if(!card)return;event.dataTransfer.effectAllowed="move";event.dataTransfer.setData("text/plain",card.dataset.exerciseDragId);card.classList.add("is-dragging");});
 panel.addEventListener("dragover",event=>{if(event.target.closest("[data-exercise-drag-id]")){event.preventDefault();event.dataTransfer.dropEffect="move";}});
 panel.addEventListener("drop",async event=>{const target=event.target.closest("[data-exercise-drag-id]");if(!target)return;event.preventDefault();const draggedId=event.dataTransfer.getData("text/plain"),targetId=target.dataset.exerciseDragId;if(!draggedId||draggedId===targetId)return;const visible=visibleLibraryExercises().map(ex=>ex.id),from=visible.indexOf(draggedId),to=visible.indexOf(targetId);if(from<0||to<0)return;const reordered=[...visible],moved=reordered.splice(from,1)[0];reordered.splice(to,0,moved);const all=orderedLibraryExercises().map(ex=>ex.id),slots=all.map((value,i)=>visible.includes(value)?i:-1).filter(i=>i>=0);slots.forEach((slot,i)=>all[slot]=reordered[i]);try{await saveExerciseLibraryOrder(all);notice="Exercise order saved on this device.";show("library");}catch(error){notice="The new exercise order could not be saved. Your previous order is unchanged.";console.error("Exercise order save:",error);}});
 panel.addEventListener("dragend",event=>event.target.closest("[data-exercise-drag-id]")?.classList.remove("is-dragging"));
 panel.addEventListener("change",event=>{
  const routineLevel=event.target.closest("[data-routine-difficulty]");
  if(routineLevel){routineDifficulty=routineLevel.dataset.routineDifficulty;show(currentTab);return;}
  const libraryLevel=event.target.closest("[data-library-difficulty]");
  if(libraryLevel){libraryDifficulty=libraryLevel.dataset.libraryDifficulty;show("library");return;}
  const range=event.target.closest("[data-progression-range]");
  if(range){progressionRange=range.value;show("progression");return;}
  const field=event.target.closest("[data-history-filter]");
  if(!field)return;
  if(field.name==="from")historyFilters.from=field.value;
  if(field.name==="to")historyFilters.to=field.value;
  if(field.name==="plan")historyFilters.plan=field.value;
  if(field.name==="exercise")historyFilters.exercise=field.value;
  show("history");
 });
 panel.addEventListener("submit",async event=>{
  if(event.target.id==="workout-recovery-checkin"){
   event.preventDefault();const form=event.target,dateKey=localWorkoutDateKey(new Date());
   const record={id:"workout-recovery-checkin-"+dateKey,kind:"workout-recovery-checkin",dateKey,recordedAt:new Date().toISOString(),energy:form.elements.energy.value,soreness:form.elements.soreness.value,recovery:form.elements.recovery.value};
   await putRecord("progress",record);notice="Recovery check-in saved on this device.";await renderWorkout(root);return;
  }
  if(event.target.id==="fitness-assessment-form"){
   event.preventDefault();
   const form=event.target,values={};
   for(const key of ["pushUps","squats","plankSeconds","balanceSeconds","bodyweight","waist"]){const raw=form.elements[key].value;let value=raw===""?null:Number(raw);if(value!==null&&key==="bodyweight"&&imperial)value/=2.2046226218;if(value!==null&&key==="waist"&&imperial)value*=2.54;values[key]=value===null?null:Math.round(value*100)/100;}
   if(Object.values(values).every(value=>value===null)){notice="Enter at least one measurement before saving.";await renderWorkout(root);return;}
   const record={id:"fitness-assessment-"+id(),kind:"fitness-assessment",recordedAt:new Date().toISOString(),values,notes:form.elements.notes.value.trim()};
   await putRecord("progress",record);notice="Fitness assessment saved on this device.";await renderWorkout(root);return;
  }
  if(event.target.id!=="plan-builder")return;
  event.preventDefault();
  const form=event.target;
  if(form.dataset.saving==="true")return;
  const status=form.querySelector("[data-plan-save-status]")||(()=>{const node=document.createElement("p");node.dataset.planSaveStatus="true";node.className="inline-notice";node.setAttribute("role","status");node.setAttribute("aria-live","polite");form.querySelector(".plan-actions")?.before(node);return node;})();
  const name=root.querySelector("#plan-name").value.trim();
  const exerciseIds=Array.from(root.querySelectorAll('input[name="plan-exercise"]:checked')).map(x=>x.value);
  if(!name||!exerciseIds.length){status.textContent="Enter a plan name and choose at least one exercise. Your existing plan has not been changed.";return;}
  form.dataset.saving="true";
  const submitButton=form.querySelector('button[type="submit"]');if(submitButton)submitButton.disabled=true;
  const exerciseSettings={};for(const exerciseId of exerciseIds){const readValue=(field,fallback)=>{const el=root.querySelector('[name="'+field+'-'+exerciseId+'"]');return el&&el.value!==""?el.value:fallback;};exerciseSettings[exerciseId]={mode:readValue("mode","reps")==="timed"?"timed":"reps",durationSeconds:Math.max(1,Math.min(900,Number(readValue("seconds",30)))),sets:Math.max(1,Math.min(10,Number(readValue("sets",3)))),reps:Math.max(1,Math.min(100,Number(readValue("reps",10)))),restSeconds:Math.max(0,Math.min(900,Number(readValue("rest",60)))),tempo:String(readValue("tempo","2-0-2")).trim().slice(0,12),supersetGroup:["A","B","C","D"].includes(readValue("group","none"))?readValue("group","none"):"none"};}const record={...(editingPlan||{}),id:editingPlan?.id||id(),kind:"plan",name:name,goal:root.querySelector("#plan-goal").value,workoutFormat:root.querySelector("#plan-format").value,equipment:editingPlan?.equipment||"Varies",exerciseIds:exerciseIds,exerciseSettings,timeLimitMinutes:Math.max(5,Math.min(180,Number(root.querySelector("#plan-time-limit").value)||0))||null,createdAt:editingPlan?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};
  try{
   await putRecord("workouts",record);
   editingPlan=null;
   notice="Your plan has been saved on this device.";
   await renderWorkout(root);
  }catch(error){
   form.dataset.saving="false";if(submitButton)submitButton.disabled=false;
   status.textContent="Your plan could not be saved. Your previous saved plan is unchanged; check device storage and try again.";
   console.error("Workout plan save:",error);
  }
 });
}
function showDetail(root,title,rows){
 const overlay=document.createElement("div");overlay.className="detail-sheet";
 overlay.innerHTML='<div class="detail-sheet-inner" role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><button class="detail-close" aria-label="Close">×</button><h3>'+esc(title)+'</h3>'+rows.map(x=>'<h4>'+esc(x[0])+'</h4><p>'+esc(x[1])+'</p>').join("")+'</div>';
 root.append(overlay);overlay.querySelector("button").addEventListener("click",()=>overlay.remove());overlay.addEventListener("click",e=>{if(e.target===overlay)overlay.remove();});
}
function showReadiness(root,plan,launchOptions={}){
 const overlay=document.createElement("div");overlay.className="detail-sheet";
 overlay.innerHTML='<form class="detail-sheet-inner readiness-form" id="readiness-form" role="dialog" aria-modal="true" aria-label="Workout readiness"><button type="button" class="detail-close" aria-label="Close">×</button><h3>Quick readiness check</h3><p class="muted small-copy">Optional check-in to help you decide how to approach today’s session. Suggestions never change your plan automatically.</p><label>Energy today<select name="energy"><option value="normal">Normal</option><option value="high">High</option><option value="low">Low</option></select></label><label>Muscle soreness<select name="soreness"><option value="none">None</option><option value="mild">Mild</option><option value="moderate">Moderate</option><option value="high">High</option></select></label><label>Recovery feeling<select name="recovery"><option value="ready">Ready</option><option value="unsure">Not sure</option><option value="need-rest">Need more recovery</option></select></label><p class="readiness-guidance" id="readiness-guidance">Choose what best describes today. If you feel pain or unwell, pause and choose rest or an appropriate alternative.</p><div class="plan-actions"><button type="button" class="button secondary" id="skip-readiness">Skip</button><button type="submit" class="button primary">Continue</button></div></form>';
 root.append(overlay);
 const form=overlay.querySelector("#readiness-form");
 const update=()=>{const sore=form.elements.soreness.value,energy=form.elements.energy.value,recovery=form.elements.recovery.value;const msg=(sore==="high"||recovery==="need-rest"||energy==="low")?"Your check-in suggests considering a lighter session or recovery day. Adjust or stop if movement feels uncomfortable.":"Use controlled technique and keep the session within a comfortable effort.";form.querySelector("#readiness-guidance").textContent=msg;};
 form.addEventListener("change",update);
 const close=()=>overlay.remove();
 form.querySelector(".detail-close").addEventListener("click",close);
 form.querySelector("#skip-readiness").addEventListener("click",()=>{close();startWorkout(root,plan,null,launchOptions);});
 form.addEventListener("submit",event=>{event.preventDefault();const readiness={energy:form.elements.energy.value,soreness:form.elements.soreness.value,recovery:form.elements.recovery.value,checkedAt:new Date().toISOString()};close();startWorkout(root,plan,readiness,launchOptions);});
}
async function startWorkout(root,plan,readiness,launchOptions={}){
 void keepScreenAwake();
 prepareTrainingAudio();
 const entries=Array.isArray(plan.entries)?plan.entries.map(entry=>({exerciseId:entry.exerciseId,originalExerciseId:entry.exerciseId,settings:{sets:3,reps:10,restSeconds:60,tempo:"2-0-2",...(entry.settings||{})},sets:[]})):plan.exerciseIds.map(x=>({exerciseId:x,originalExerciseId:x,settings:plan.exerciseSettings?.[x]||{sets:3,reps:10,restSeconds:60,tempo:"2-0-2"},sets:[]}));
 active={id:id(),kind:"active-session",planId:plan.id,planName:plan.name,workoutFormat:plan.workoutFormat||"straight",sequenceIndex:0,readiness:readiness||null,startedAt:new Date().toISOString(),entries,guidedRoutine:Boolean(launchOptions.guidedRoutine),scheduleActivityIds:plan.scheduleActivityIds||[],scheduledDate:plan.scheduledDate||null};
 if(active.guidedRoutine)active.guidedState={stage:"preparing",stageEndsAt:Date.now()+10000,repIndex:0,phaseIndex:0};
 try{
  await putRecord("workouts",active);
  renderSession(root);
 }catch(error){
  active=null;
  void allowScreenToSleep();
  notice="Could not start the workout because it could not be saved on this device. Check available storage and try again.";
  console.error("Workout start save:",error);
  await renderWorkout(root);
 }
}
function optionalPhaseMarkup(phase,completed,completedSteps=[],skipped=false){
 const warmup=phase==="warmup";
 const title=warmup?"Optional warm-up":"Optional cool-down";
 const steps=warmup
  ?["2 minutes of easy marching or walking","10 gentle arm circles each direction","8 controlled hip hinges","8 comfortable bodyweight squats or sit-to-stands"]
  :["2 minutes of easy walking and relaxed breathing","Gentle chest stretch for 20 seconds each side","Gentle hip-flexor stretch for 20 seconds each side","Slow, comfortable shoulder and back mobility"];
 const savedSteps=Array.isArray(completedSteps)?completedSteps:(completed?steps.map((_,index)=>index):[]);
 const progress=buildWorkoutPhaseProgress(savedSteps,steps.length);
 const status=skipped?"Skipped":progress.isComplete?"Completed":"Optional";
 return '<section class="workout-phase-card"><div class="phase-card-head"><div><p class="eyebrow">'+(warmup?"PREPARE":"RECOVER")+'</p><h3>'+title+'</h3></div><span class="pill">'+status+'</span></div>'+(skipped?'<p class="muted small-copy phase-progress-count">You chose to skip this optional routine.</p>':'<p class="muted small-copy phase-progress-count">'+progress.completedCount+' of '+progress.totalSteps+' steps completed</p><ul class="phase-checklist">'+steps.map((step,index)=>'<li><label class="phase-step"><input type="checkbox" data-phase-step="'+phase+'" value="'+index+'" '+(progress.completedSteps.includes(index)?"checked":"")+'><span>'+esc(step)+'</span></label></li>').join("")+'</ul>')+'<p class="muted small-copy">'+(warmup?"Move gently and build toward your planned effort. Skip anything uncomfortable.":"Keep stretches gentle; no bouncing or forcing range. Stop if you feel pain.")+'</p>'+(skipped?'<button type="button" class="button secondary" data-phase-skip="'+phase+'">Undo skip</button>':'<div class="phase-actions"><button type="button" class="button secondary" data-phase-complete="'+phase+'">'+(progress.isComplete?"Reset checklist":"Mark all complete")+'</button><button type="button" class="text-button" data-phase-skip="'+phase+'">Skip routine</button></div>')+'</section>';
}
function guidedPhases(entry){
 const raw=String(entry?.settings?.tempo||"2-0-2").split("-").map(value=>Math.max(0,Math.min(10,Number(value)||0)));
 return [{label:"Lower",seconds:raw[0],tone:"lower"},{label:"Hold",seconds:raw[1],tone:null},{label:"Lift",seconds:raw[2],tone:"lift"}].filter(phase=>phase.seconds>0);
}
let rootForGuidedSession=null;
export const pauseGuidedStateForBackground=(state,now=Date.now())=>{
 if(!state||["paused","complete"].includes(state.stage))return false;
 const end=Number(state.stageEndsAt);
 state.pausedFromStage=state.stage;
 state.pausedRemainingMs=Number.isFinite(end)?Math.max(0,end-now):0;
 state.stage="paused";
 return true;
};

async function handleWorkoutScreenChange(event){
 if(event.detail?.previous!=="workout"||event.detail?.screen==="workout"||!active)return;
 if(restTicker){clearInterval(restTicker);restTicker=null;}
 if(tempoTicker){clearInterval(tempoTicker);tempoTicker=null;}
 if(guidedTicker){clearInterval(guidedTicker);guidedTicker=null;}
 if(active.restEndsAt){
  active.restPausedRemainingMs=Math.max(0,active.restEndsAt-Date.now());
  active.restEndsAt=null;
 }
 if(active.guidedRoutine&&active.guidedState)pauseGuidedStateForBackground(active.guidedState);
 void allowScreenToSleep();
 try{await putRecord("workouts",active);}
 catch(error){notice="Your workout was paused, but its latest state could not be saved. Check available device storage.";console.error("Workout pause save:",error);}
}
if(typeof window!=="undefined")window.addEventListener("optimum-form-screen-change",handleWorkoutScreenChange);

async function handleGuidedVisibilityChange(){
 if(!active?.guidedRoutine||!active.guidedState)return;
 const state=active.guidedState;
 if(document.hidden&&pauseGuidedStateForBackground(state)){
  if(guidedTicker){clearInterval(guidedTicker);guidedTicker=null;}
  void allowScreenToSleep();
  try{await putRecord("workouts",active);active.guidedState.persistenceFailed=false;}catch(error){active.guidedState.persistenceFailed=true;notice="Your guided routine paused, but its latest state could not be saved. Check available device storage and retry.";console.error("Guided visibility checkpoint:",error);}
 }else if(!document.hidden&&state.stage==="paused"&&rootForGuidedSession?.isConnected){
  renderGuidedSession(rootForGuidedSession);
 }
}
if(typeof document!=="undefined")document.addEventListener("visibilitychange",handleGuidedVisibilityChange);

async function saveGuidedRoutine(){
 if(!active||active.guidedState?.saving)return;
 active.guidedState.saving=true;
 const completed={...active,kind:"session",completedAt:new Date().toISOString(),totalSets:active.entries.reduce((total,entry)=>total+entry.sets.length,0),notes:"Completed using Start My Routine for Today.",effortRating:null};
 completed.durationMinutes=Math.max(0,Math.round((new Date(completed.completedAt)-new Date(completed.startedAt))/60000));
 try{
  const dateKey=completed.scheduledDate||localWorkoutDateKey(new Date());
  const changes=[];
  for(const scheduleId of new Set(completed.scheduleActivityIds||[])){
   const record=await getRecord("schedule",scheduleId);
   if(!record)continue;
   const existingDates=Array.isArray(record.completedDates)?record.completedDates:[];
   const completedDates=[...new Set([...existingDates,dateKey])];
   changes.push({storeName:"schedule",record:{...record,completedDates}});
  }
  changes.push({storeName:"workouts",record:completed});
  await putRecords(changes);
  if(guidedTicker){clearInterval(guidedTicker);guidedTicker=null;}
  void allowScreenToSleep();
  active=null;
  try{await compactOldSessions();}catch(compactError){console.error("Workout history compaction:",compactError);}
  notice="Today's guided routine is complete and saved to your workout history.";
  await renderWorkout(rootForGuidedSession);
 }catch(error){
  if(active?.guidedState)active.guidedState.saving=false;
  notice="The routine is complete, but saving failed. Keep the app open and try again.";
  console.error("Guided routine save:",error);
  if(rootForGuidedSession?.isConnected)renderGuidedSession(rootForGuidedSession);
 }
}
async function persistGuidedProgress(){
 if(!active)return false;
 try{
  await putRecord("workouts",active);
  if(active?.guidedState)active.guidedState.persistenceFailed=false;
  return true;
 }catch(error){
  const state=active?.guidedState;
  if(state&&!["paused","complete"].includes(state.stage)){
   state.pausedFromStage=state.stage;
   state.pausedRemainingMs=Math.max(0,Number(state.stageEndsAt||Date.now())-Date.now());
   state.stage="paused";
  }
  if(state)state.persistenceFailed=true;
  if(guidedTicker){clearInterval(guidedTicker);guidedTicker=null;}
  void allowScreenToSleep();
  notice="Your guided routine was paused because progress could not be saved. Check available device storage before resuming.";
  console.error("Guided routine progress save:",error);
  if(rootForGuidedSession?.isConnected)renderGuidedSession(rootForGuidedSession);
  return false;
 }
}
function beginGuidedStep(){
 if(!active)return;
 const sequence=buildWorkoutSequence(active.entries,active.workoutFormat||"straight");
 const state=active.guidedState;
 if(active.sequenceIndex>=sequence.length){
  state.stage="complete";
  void playTrainingCue("Workout complete.",{area:"workout"});
  void saveGuidedRoutine();
  return;
 }
 const step=sequence[active.sequenceIndex],entry=active.entries[step.entryIndex];
 state.stage="working";state.stageEndsAt=0;state.repIndex=0;state.phaseIndex=0;
 if(entry.settings.mode==="timed"){
  state.stageEndsAt=Date.now()+Math.max(1,Number(entry.settings.durationSeconds)||30)*1000;
  void playTrainingCue("Begin timed hold.",{area:"workout"});
 }else{
  const phase=guidedPhases(entry)[0];
  state.stageEndsAt=Date.now()+(phase?.seconds||1)*1000;
  if(phase)void playTrainingCue(phase.label,{area:"workout",tone:phase.tone||undefined});
 }
 void persistGuidedProgress();
}
async function completeGuidedSet(){
 const state=active?.guidedState;
 if(!active||!state||state.transitioning)return;
 state.transitioning=true;
 const sequence=buildWorkoutSequence(active.entries,active.workoutFormat||"straight");
 const step=sequence[active.sequenceIndex];
 if(!step){state.transitioning=false;state.stage="complete";void saveGuidedRoutine();return;}
 const entry=active.entries[step.entryIndex];
 if(entry.settings.mode==="timed")entry.sets.push({reps:null,seconds:Number(entry.settings.durationSeconds)||30,load:null,unit:null,loggedAt:new Date().toISOString(),recordedBy:"guided-routine"});
 else entry.sets.push({reps:Number(entry.settings.reps)||10,seconds:null,load:null,unit:null,loggedAt:new Date().toISOString(),recordedBy:"guided-routine",programmedReps:true});
 active.sequenceIndex++;state.transitioning=false;
 void playTrainingCue("Workout set complete.",{area:"workout"});
 const next=sequence[active.sequenceIndex];
 if(next&&step.restAfter&&step.restSeconds>0){
  state.stage="resting";state.stageEndsAt=Date.now()+step.restSeconds*1000;
  if(!await persistGuidedProgress())return;renderSession(rootForGuidedSession);
 }else{
  if(!await persistGuidedProgress())return;
  beginGuidedStep();renderSession(rootForGuidedSession);
 }
}
function renderGuidedSession(root){
 rootForGuidedSession=root;
 if(guidedTicker){clearInterval(guidedTicker);guidedTicker=null;}
 const sequence=buildWorkoutSequence(active.entries,active.workoutFormat||"straight");
 const state=active.guidedState||(active.guidedState={stage:"preparing",stageEndsAt:Date.now()+10000,repIndex:0,phaseIndex:0});
 const step=sequence[active.sequenceIndex]||null,entry=step?active.entries[step.entryIndex]:null;
 const exercise=entry?EXERCISES.find(item=>item.id===entry.exerciseId):null;
 const format=ms=>{const seconds=Math.max(0,Math.ceil(ms/1000));return String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");};
 const stageLabel=state.stage==="preparing"?"Get ready":state.stage==="resting"?"Rest":state.stage==="paused"?"Paused":state.stage==="complete"?"Complete":entry?.settings?.mode==="timed"?"Timed hold":guidedPhases(entry||{})[state.phaseIndex]?.label||"Working";
 const currentCount=state.stage==="preparing"?String(Math.max(0,Math.ceil((state.stageEndsAt-Date.now())/1000))):state.stage==="resting"?format(state.stageEndsAt-Date.now()):state.stage==="paused"?format(state.pausedRemainingMs||0):state.stage==="working"?(entry?.settings?.mode==="timed"?format(state.stageEndsAt-Date.now()):Math.max(0,Math.ceil((state.stageEndsAt-Date.now())/1000))+"s"):"✓";
 root.innerHTML='<section class="screen-content active-workout guided-routine-screen"><p class="eyebrow">TODAY\'S GUIDED ROUTINE</p><h2>'+esc(active.planName)+'</h2><p class="muted">Exercise '+Math.min(active.sequenceIndex+1,sequence.length)+' of '+sequence.length+' · '+active.entries.reduce((total,item)=>total+item.sets.length,0)+' sets completed</p><section class="guided-routine-card"><p class="muted small-copy">The timer coaches the programmed pace and counts programmed repetitions; it cannot verify physical repetitions. Keep movements comfortable and stop if you feel pain.</p><p class="eyebrow" id="guided-stage">'+stageLabel.toUpperCase()+'</p><h3 id="guided-exercise-name">'+esc(exercise?.name||(state.stage==="complete"?"Routine complete":"Preparing your routine"))+'</h3><p class="guided-routine-count" id="guided-countdown">'+currentCount+'</p><p class="muted small-copy" id="guided-status">'+(state.stage==="preparing"?"Get into position. Your first exercise starts in 10 seconds.":state.stage==="resting"?"Recover. The next exercise starts automatically when the timer ends.":state.stage==="paused"?(state.persistenceFailed?"The latest progress could not be saved. Your previous saved checkpoint remains available. Check storage before resuming.":"Your routine is paused and saved on this device. Resume whenever you are ready."):state.stage==="complete"?"All scheduled exercises are complete.":entry?"Set "+(step.round+1)+" of "+entry.settings.sets+" · "+(entry.settings.mode==="timed"?(entry.settings.durationSeconds||30)+" second hold":(entry.settings.reps||10)+" coached repetitions"):"")+'</p></section><div class="session-actions">'+(state.stage==="paused"?'<button type="button" class="button primary" id="guided-resume">Resume routine</button>':state.stage==="complete"?(state.saving?'<button type="button" class="button primary" disabled>Saving completed routine…</button>':'<button type="button" class="button primary" id="guided-save-retry">Save completed routine</button>'):'<button type="button" class="button secondary" id="guided-pause">Pause routine</button>')+'</div><p class="muted small-copy">Your progress is saved locally as you go. Pausing preserves your current exercise, repetition and timer.</p></section>';
 const update=()=>{
  if(!active||!root.isConnected)return;
  const current=active.guidedState,now=Date.now();
  const label=root.querySelector("#guided-stage"),count=root.querySelector("#guided-countdown"),status=root.querySelector("#guided-status");
  if(current.stage==="preparing"){
   const remaining=Math.max(0,current.stageEndsAt-now);
   if(label)label.textContent="GET READY";
   if(count)count.textContent=String(Math.ceil(remaining/1000));
   if(status)status.textContent="Get into position. Your first exercise starts in "+Math.ceil(remaining/1000)+" seconds.";
   if(remaining<=0){beginGuidedStep();renderSession(root);}
  }else if(current.stage==="resting"){
   const remaining=Math.max(0,current.stageEndsAt-now);
   if(label)label.textContent="REST";
   if(count)count.textContent=format(remaining);
   if(status)status.textContent="Recover. The next exercise starts automatically when the timer ends.";
   if(remaining<=0){void playTrainingCue("Rest period complete. Next exercise.",{area:"workout"});beginGuidedStep();renderSession(root);}
  }else if(current.stage==="working"){
   const seq=buildWorkoutSequence(active.entries,active.workoutFormat||"straight"),activeStep=seq[active.sequenceIndex],activeEntry=activeStep?active.entries[activeStep.entryIndex]:null;
   if(!activeEntry)return;
   if(activeEntry.settings.mode==="timed"){
    const remaining=Math.max(0,current.stageEndsAt-now);
    if(label)label.textContent="TIMED HOLD";
    if(count)count.textContent=format(remaining);
    if(status)status.textContent="Hold comfortably and breathe. Stop if you feel pain.";
    if(remaining<=0)void completeGuidedSet();
   }else{
    const phases=guidedPhases(activeEntry),phase=phases[current.phaseIndex]||phases[0];
    if(label)label.textContent=(phase?.label||"WORKING").toUpperCase();
    if(count)count.textContent=Math.max(0,Math.ceil((current.stageEndsAt-now)/1000))+"s";
    if(status)status.textContent="Set "+(activeStep.round+1)+" of "+activeEntry.settings.sets+" · Rep "+((current.repIndex||0)+1)+" of "+(Number(activeEntry.settings.reps)||10)+" · "+(phase?.label||"Follow the movement cues");
    if(current.stageEndsAt<=now){
     let nextPhase=(current.phaseIndex||0)+1;
     if(nextPhase>=phases.length){nextPhase=0;current.repIndex=(current.repIndex||0)+1;}
     if(current.repIndex>=(Number(activeEntry.settings.reps)||10)){void completeGuidedSet();return;}
     current.phaseIndex=nextPhase;
     const next=phases[nextPhase];current.stageEndsAt=now+(next?.seconds||1)*1000;
     if(next)void playTrainingCue(next.label,{area:"workout",tone:next.tone||undefined});
     void persistGuidedProgress();
    }
   }
  }else if(current.stage==="paused"){
   if(label)label.textContent="PAUSED";
   if(count)count.textContent=format(current.pausedRemainingMs||0);
   if(status)status.textContent="Your routine is paused and saved on this device. Resume whenever you are ready.";
  }
 };
 root.querySelector("#guided-pause")?.addEventListener("click",async()=>{
  const now=Date.now(),current=active.guidedState;
  current.pausedFromStage=current.stage;current.pausedRemainingMs=Math.max(0,Number(current.stageEndsAt||now)-now);current.stage="paused";
  if(guidedTicker){clearInterval(guidedTicker);guidedTicker=null;}
  await putRecord("workouts",active);renderSession(root);
 });
 root.querySelector("#guided-save-retry")?.addEventListener("click",()=>void saveGuidedRoutine());
 root.querySelector("#guided-resume")?.addEventListener("click",async()=>{
  const current=active.guidedState,previousStage=current.pausedFromStage||"preparing",remaining=Math.max(0,Number(current.pausedRemainingMs)||0);
  current.stage=previousStage;current.stageEndsAt=Date.now()+remaining;
  delete current.pausedFromStage;delete current.pausedRemainingMs;
  try{await putRecord("workouts",active);current.persistenceFailed=false;renderSession(root);}
  catch(error){current.stage="paused";current.pausedFromStage=previousStage;current.pausedRemainingMs=remaining;current.persistenceFailed=true;notice="Your routine could not be resumed because progress still cannot be saved. Check available device storage and try again.";console.error("Guided routine resume save:",error);renderGuidedSession(root);}
 });
 if(!["paused","complete"].includes(state.stage)){guidedTicker=setInterval(update,100);}
}
function showWorkoutPhaseSaveWarning(root){
 const warning=document.createElement("p");warning.className="inline-notice";warning.setAttribute("role","alert");
 warning.textContent="That warm-up or cool-down change was not saved. The previous progress has been restored; please try again.";
 root.querySelector(".session-actions")?.before(warning);
}
function renderSession(root){
 let needsRestCheckpoint=false;
 if(active?.restPausedRemainingMs!=null){active.restEndsAt=Date.now()+Math.max(0,active.restPausedRemainingMs);delete active.restPausedRemainingMs;needsRestCheckpoint=true;}
 void keepScreenAwake();
 if(active?.guidedRoutine){renderGuidedSession(root);return;}
 if(restTicker){clearInterval(restTicker);restTicker=null;}
 if(tempoTicker){clearInterval(tempoTicker);tempoTicker=null;}
 if(active.restEndsAt&&active.restEndsAt<=Date.now()){active.restEndsAt=null;active.restExerciseIndex=null;needsRestCheckpoint=true;}
 const minutes=Math.floor((Date.now()-new Date(active.startedAt).getTime())/60000);
 const sequence=buildWorkoutSequence(active.entries,active.workoutFormat||"straight");
 if(!Number.isInteger(active.sequenceIndex)){active.sequenceIndex=Math.max(0,sequence.findIndex(step=>(active.entries[step.entryIndex]?.sets?.length||0)<=step.round));if(active.sequenceIndex<0)active.sequenceIndex=sequence.length;}
 const currentStep=sequence[active.sequenceIndex]||null,currentEntry=currentStep?active.entries[currentStep.entryIndex]:null,currentExercise=currentEntry?EXERCISES.find(x=>x.id===currentEntry.exerciseId):null;
 root.innerHTML='<section class="screen-content active-workout"><p class="eyebrow">ACTIVE SESSION</p><h2>'+esc(active.planName)+'</h2><p class="muted">Elapsed time: '+minutes+' min · Record actual sets as you complete them.</p>'+(active.recoveredAt?'<p class="inline-notice" role="status">Saved workout restored. Your next uncompleted set is ready.</p>':"")+optionalPhaseMarkup("warmup",!!active.warmupCompleted,active.warmupStepsCompleted,!!active.warmupSkipped)+'<div class="session-sequence"><p class="pill">'+esc((active.workoutFormat||"straight")==="superset"?"SUPERSETS":(active.workoutFormat||"straight")==="circuit"?"CIRCUIT":"STRAIGHT SETS")+'</p><p class="muted small-copy">Step '+Math.min(active.sequenceIndex+1,sequence.length)+' of '+sequence.length+'</p>'+(currentStep?'<article class="session-exercise"><h3>'+esc(currentExercise?currentExercise.name:"Exercise")+'</h3><p class="muted small-copy">Round '+(currentStep.round+1)+' · Target: '+currentEntry.settings.sets+' sets × '+(currentEntry.settings.mode==="timed"?currentEntry.settings.durationSeconds+' sec hold':currentEntry.settings.reps+' reps')+' · Rest '+currentEntry.settings.restSeconds+' sec · Tempo '+esc(currentEntry.settings.tempo||"self-paced")+'</p><button type="button" class="button secondary tempo-coach-button" data-tempo-coach="'+currentStep.entryIndex+'">Start visual tempo coach</button><button type="button" class="text-button" data-exercise-guide="'+esc(currentExercise?.id||"")+'">View illustrated exercise guide</button>'+substitutionMarkup(currentEntry,currentStep.entryIndex,currentExercise)+'<div>'+currentEntry.sets.map((s,i)=>'<p class="set-line">Set '+(i+1)+': '+(currentEntry.settings.mode==="timed"?(s.seconds||0)+' sec hold':(s.reps||0)+' reps')+(s.load?' · '+s.load+' '+esc(s.unit):"")+'</p>').join("")+'</div><form class="set-entry" data-entry="'+currentStep.entryIndex+'"><label>'+(currentEntry.settings.mode==="timed"?'Seconds held':'Reps')+'<input name="'+(currentEntry.settings.mode==="timed"?'seconds':'reps')+'" type="number" min="1" max="3600" required placeholder="'+(currentEntry.settings.mode==="timed"?'Seconds':'Reps')+'" value="'+(currentEntry.settings.mode==="timed"?currentEntry.settings.durationSeconds:currentEntry.settings.reps)+'"></label>'+(currentEntry.settings.mode==="timed"?'':'<label>Load optional<input name="load" type="number" min="0" step="0.5" placeholder="Weight"></label><label>Unit<select name="unit"><option value="kg" '+(sessionImperialUnits?"":"selected")+' >kg</option><option value="lb" '+(sessionImperialUnits?"selected":"")+' >lb</option></select></label>')+'<button class="button secondary" type="submit">Log set</button></form></article>':'<p class="inline-notice" role="status">All planned rounds are complete. Finish and save your workout when ready.</p>')+(currentStep?(()=>{const upcoming=upcomingWorkoutSteps(sequence,active.sequenceIndex,active.entries,Object.fromEntries(EXERCISES.map(x=>[x.id,x.name])));return upcoming.length?'<section class="upcoming-workout"><h4>Coming up</h4><ol>'+upcoming.map(step=>'<li><strong>'+esc(step.exerciseName)+'</strong><span class="muted small-copy">Round '+step.round+' · '+esc(step.target)+(step.restAfter?' · Rest follows':'')+'</span></li>').join("")+'</ol></section>':"";})():"")+'</div>'+'</div>'+optionalPhaseMarkup("cooldown",!!active.cooldownCompleted,active.cooldownStepsCompleted,!!active.cooldownSkipped)+(active.restEndsAt?'<section class="rest-timer-card"><p class="eyebrow">REST TIMER</p><h3 id="rest-countdown">--:--</h3><p class="muted small-copy">Recover before your next set. The timer uses elapsed time, so it remains accurate if the screen pauses.</p><button class="button secondary" id="skip-rest">Skip rest</button></section>':'')+'<div class="session-actions"><button class="button secondary" id="discard-session">Discard</button><button class="button primary" id="finish-session">Finish and save</button></div><p class="muted small-copy">Your session is saved on this device as you go. If the app closes or is interrupted, you can resume it when you return.</p></section>';
 const showRestSaveWarning=(message)=>{let warning=root.querySelector("#rest-save-warning");if(!warning){warning=document.createElement("p");warning.id="rest-save-warning";warning.className="inline-notice";warning.setAttribute("role","alert");root.querySelector(".rest-timer-card")?.append(warning);if(!warning.isConnected)root.querySelector(".session-actions")?.before(warning);}warning.textContent=message+" ";const retry=document.createElement("button");retry.type="button";retry.className="text-button";retry.textContent="Retry saving";retry.addEventListener("click",async()=>{retry.disabled=true;try{await putRecord("workouts",active);warning.remove();}catch(error){retry.disabled=false;console.error("Rest checkpoint retry:",error);}});warning.append(retry);};
 if(needsRestCheckpoint){void putRecord("workouts",active).catch(error=>{console.error("Rest checkpoint save:",error);showRestSaveWarning("Your rest timer state could not be saved. The workout remains open; retry saving before leaving.");});}
 root.querySelectorAll("[data-exercise-guide]").forEach(button=>button.addEventListener("click",()=>{const ex=EXERCISES.find(item=>item.id===button.dataset.exerciseGuide);if(ex)showExerciseDetail(root,ex);}));
 root.querySelectorAll("[data-phase-complete]").forEach(button=>button.addEventListener("click",async()=>{
  const phase=button.dataset.phaseComplete,stepsKey=phase==="warmup"?"warmupStepsCompleted":"cooldownStepsCompleted";
  const total=root.querySelectorAll('[data-phase-step="'+phase+'"]').length;
  const progress=buildWorkoutPhaseProgress(active[stepsKey],total),completedKey=phase==="warmup"?"warmupCompleted":"cooldownCompleted";
  const previousSteps=active[stepsKey],previousCompleted=active[completedKey];
  active[stepsKey]=progress.isComplete?[]:Array.from({length:total},(_,index)=>index);
  active[completedKey]=!progress.isComplete;
  try{await putRecord("workouts",active);renderSession(root);}
  catch(error){active[stepsKey]=previousSteps;active[completedKey]=previousCompleted;showWorkoutPhaseSaveWarning(root);console.error("Workout phase completion save:",error);}
 }));
 root.querySelectorAll("[data-phase-skip]").forEach(button=>button.addEventListener("click",async()=>{
  const phase=button.dataset.phaseSkip,skippedKey=phase==="warmup"?"warmupSkipped":"cooldownSkipped";
  const stepsKey=phase==="warmup"?"warmupStepsCompleted":"cooldownStepsCompleted";
  const completedKey=phase==="warmup"?"warmupCompleted":"cooldownCompleted";
  const previousSkipped=active[skippedKey],previousSteps=active[stepsKey],previousCompleted=active[completedKey];
  if(active[skippedKey]){
   active[skippedKey]=false;
  }else{
   active[skippedKey]=true;
   active[stepsKey]=[];
   active[completedKey]=false;
  }
  try{await putRecord("workouts",active);renderSession(root);}
  catch(error){active[skippedKey]=previousSkipped;active[stepsKey]=previousSteps;active[completedKey]=previousCompleted;showWorkoutPhaseSaveWarning(root);console.error("Workout phase skip save:",error);}
 }));
 root.querySelectorAll("[data-phase-step]").forEach(input=>input.addEventListener("change",async()=>{
  const phase=input.dataset.phaseStep,stepsKey=phase==="warmup"?"warmupStepsCompleted":"cooldownStepsCompleted";
  const total=root.querySelectorAll('[data-phase-step="'+phase+'"]').length;
  const selected=Array.from(root.querySelectorAll('[data-phase-step="'+phase+'"]:checked')).map(item=>Number(item.value));
  const progress=buildWorkoutPhaseProgress(selected,total),skippedKey=phase==="warmup"?"warmupSkipped":"cooldownSkipped",completedKey=phase==="warmup"?"warmupCompleted":"cooldownCompleted";
  const previousSteps=active[stepsKey],previousSkipped=active[skippedKey],previousCompleted=active[completedKey];
  active[stepsKey]=progress.completedSteps;active[skippedKey]=false;active[completedKey]=progress.isComplete;
  try{await putRecord("workouts",active);renderSession(root);}
  catch(error){active[stepsKey]=previousSteps;active[skippedKey]=previousSkipped;active[completedKey]=previousCompleted;showWorkoutPhaseSaveWarning(root);console.error("Workout phase step save:",error);}
 }));
 root.querySelectorAll("[data-tempo-coach]").forEach(button=>button.addEventListener("click",()=>{
  // Unlock/resume Web Audio directly in the Tempo Coach tap gesture (important on iOS).
  prepareTrainingAudio();
  if(tempoTicker){clearInterval(tempoTicker);tempoTicker=null;}
  root.querySelector("#tempo-coach-panel")?.remove();
  const index=Number(button.dataset.tempoCoach),entry=active.entries[index];
  const raw=String(entry.settings.tempo||"2-0-2").split("-").map(v=>Math.max(0,Math.min(10,Number(v)||0)));
  const phases=[{label:"Lower",seconds:raw[0]||0},{label:"Hold",seconds:raw[1]||0},{label:"Lift",seconds:raw[2]||0}].filter(x=>x.seconds>0);
  if(!phases.length){notice="Add a tempo such as 2-0-2 to this exercise to use visual coaching.";renderSession(root);return;}
  const targetSets=Math.max(1,Number(entry.settings.sets)||1),targetReps=Math.max(1,Number(entry.settings.reps)||1);
  const setsAlreadyLogged=entry.sets.length,setsToCoach=Math.max(0,targetSets-setsAlreadyLogged);
  if(!setsToCoach){notice="All planned sets for this exercise are already recorded.";renderSession(root);return;}
  const panel=document.createElement("section");panel.className="tempo-coach-card";panel.id="tempo-coach-panel";
  panel.innerHTML='<p class="eyebrow">VISUAL TEMPO COACH</p><h3 id="tempo-phase-label">Get ready</h3><p class="tempo-coach-count" id="tempo-phase-count">10</p><p class="muted small-copy" id="tempo-coach-status">Get into position. Your first set starts in 10 seconds.</p><p class="muted small-copy">One complete Lower / Hold / Lift cycle is one programmed repetition. Completed sets are recorded automatically; the app cannot verify physical repetitions. Stop if you feel pain.</p><div class="plan-actions"><button type="button" class="button secondary" id="tempo-rest-control" hidden>Pause rest</button><button type="button" class="button secondary" id="tempo-continue" hidden>Continue workout</button><button type="button" class="button secondary" id="stop-tempo-coach">Stop coaching</button></div>';
  root.querySelector(".tempo-coach-button")?.insertAdjacentElement("afterend",panel);
  const label=panel.querySelector("#tempo-phase-label"),count=panel.querySelector("#tempo-phase-count"),status=panel.querySelector("#tempo-coach-status"),restControl=panel.querySelector("#tempo-rest-control"),continueControl=panel.querySelector("#tempo-continue");
  const cycle=phases.reduce((total,phase)=>total+phase.seconds,0)*1000;
  let stage="preparing",stageEndsAt=Date.now()+10000,workingStartedAt=0,pausedRemaining=0,lastCuePhase=null,setsCompleted=0,transitioning=false,pendingSuspend=false;
  const formatTime=ms=>{const seconds=Math.max(0,Math.ceil(ms/1000));return String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");};
  const save=async()=>{try{await putRecord("workouts",active);notice="";return true;}catch(error){notice="Could not save a completed Tempo Coach set. Check available device storage.";console.error("Tempo Coach set save:",error);return false;}};
  const beginSet=()=>{stage="working";workingStartedAt=Date.now();lastCuePhase=null;stageEndsAt=0;status.textContent="Set "+(setsAlreadyLogged+setsCompleted+1)+" of "+targetSets+" · "+targetReps+" programmed reps";restControl.hidden=true;};
  const finishSet=async()=>{
   if(transitioning||stage!=="working")return;
   transitioning=true;
   const previousSetCount=entry.sets.length,previousSequenceIndex=active.sequenceIndex;
   entry.sets.push({reps:targetReps,seconds:null,load:null,unit:null,loggedAt:new Date().toISOString(),recordedBy:"tempo-coach",programmedReps:true});
   setsCompleted++;
   const completedStep=sequence[active.sequenceIndex];
   if(completedStep&&completedStep.entryIndex===index)active.sequenceIndex=Math.min(sequence.length,active.sequenceIndex+1);
   const saved=await save();
   if(stage==="stopped"){transitioning=false;pendingSuspend=false;return;}
   if(!saved){entry.sets.length=previousSetCount;active.sequenceIndex=previousSequenceIndex;setsCompleted--;stage="save-error";pausedRemaining=0;label.textContent="Set not recorded";count.textContent="Not saved";status.textContent="This set was not counted because it could not be saved. Stop coaching and log the set manually after checking device storage.";restControl.hidden=true;transitioning=false;pendingSuspend=false;return;}
   transitioning=false;
   if(setsCompleted>=setsToCoach){
    stage="completed";pendingSuspend=false;label.textContent="Exercise sets complete";count.textContent=setsCompleted+" set"+(setsCompleted===1?"":"s")+" recorded";status.textContent="All "+targetSets+" planned sets are complete. Your records have been saved.";restControl.hidden=true;continueControl.hidden=false;
    void playTrainingCue("Workout set complete.",{area:"workout"});
    return;
   }
   const restSeconds=Math.max(0,Number(entry.settings.restSeconds)||0);
   if(restSeconds>0){stage="resting";stageEndsAt=Date.now()+restSeconds*1000;restControl.hidden=false;restControl.textContent="Pause rest";label.textContent="Rest";status.textContent="Set "+(setsAlreadyLogged+setsCompleted)+" recorded. Rest before the next set.";}
   else beginSet();
   settleTempoTransition();
  };
  const tick=()=>{
   const now=Date.now();
   if(stage==="preparing"){
    const remaining=stageEndsAt-now;
    label.textContent="Get ready";count.textContent=String(Math.max(0,Math.ceil(remaining/1000)));status.textContent="Get into position. Your first set starts in "+Math.max(0,Math.ceil(remaining/1000))+" seconds.";
    if(remaining<=0)beginSet();
   }
   if(stage==="working"){
    const elapsed=Math.max(0,now-workingStartedAt),completed=Math.floor(elapsed/cycle);
    if(completed>=targetReps){void finishSet();return;}
    let position=(elapsed%cycle)/1000,phase=phases[phases.length-1];
    for(const candidate of phases){if(position<candidate.seconds){phase=candidate;break;}position-=candidate.seconds;}
    label.textContent=phase.label;const phaseSeconds=Math.max(1,Math.ceil(phase.seconds-position));count.textContent=phaseSeconds+"s";status.textContent="Rep "+(completed+1)+" of "+targetReps+" · "+phase.label;
    if(phase.label!==lastCuePhase){lastCuePhase=phase.label;if(phase.label==="Lower"||phase.label==="Lift")void playTrainingCue(phase.label,{area:"workout",tone:phase.label==="Lower"?"lower":"lift"});}
   }
   if(stage==="resting"){
    const remaining=stageEndsAt-now;label.textContent="Rest";count.textContent=formatTime(remaining);
    if(remaining<=0){void playTrainingCue("Rest period complete. Continue when you are ready.",{area:"workout"});beginSet();}
   }
   if(stage==="paused"){label.textContent="Rest paused";count.textContent=formatTime(pausedRemaining);status.textContent="You can continue extra reps now. Resume the rest timer when you are ready.";restControl.textContent="Resume rest";restControl.hidden=false;}
   if(stage==="save-error"){label.textContent="Set not recorded";count.textContent="Not saved";status.textContent="This set was not counted because it could not be saved. Stop coaching and log the set manually after checking device storage.";restControl.hidden=true;}
  };
  let suspendedStage=null,suspendedRemaining=0,suspendedElapsed=0;
  const suspendTempoCoach=()=>{
   if(["app-paused","completed","save-error","rest-save-error","stopped"].includes(stage))return;
   if(tempoTicker){clearInterval(tempoTicker);tempoTicker=null;}
   if(transitioning){pendingSuspend=true;return;}
   suspendedStage=stage;
   const now=Date.now();
   if(stage==="preparing"||stage==="resting")suspendedRemaining=Math.max(0,stageEndsAt-now);
   else if(stage==="working")suspendedElapsed=Math.max(0,now-workingStartedAt);
   stage="app-paused";
   label.textContent="Workout paused";
   count.textContent="Paused";
   status.textContent="The app was moved to the background. Your coaching timer is paused; return to continue from the same point.";
  };
  const resumeTempoCoach=()=>{
   if(transitioning){pendingSuspend=false;return;}
   if(stage!=="app-paused"||!suspendedStage)return;
   const now=Date.now();
   stage=suspendedStage;
   if(stage==="preparing"||stage==="resting")stageEndsAt=now+suspendedRemaining;
   else if(stage==="working"){workingStartedAt=now-suspendedElapsed;lastCuePhase=null;}
   suspendedStage=null;suspendedRemaining=0;suspendedElapsed=0;
   tick();
   if(stage!=="completed"&&stage!=="save-error"&&stage!=="stopped")tempoTicker=setInterval(tick,100);
  };
  const settleTempoTransition=()=>{
   if(pendingSuspend||(typeof document!=="undefined"&&document.hidden)){pendingSuspend=false;suspendTempoCoach();return;}
   if(!tempoTicker&&!["completed","save-error","stopped"].includes(stage)){tick();tempoTicker=setInterval(tick,100);}
  };
  const handleTempoVisibility=()=>{if(document.hidden)suspendTempoCoach();else resumeTempoCoach();};
  const handleTempoPageHide=()=>suspendTempoCoach();
  const cleanupTempoLifecycle=()=>{
   if(typeof document!=="undefined")document.removeEventListener("visibilitychange",handleTempoVisibility);
   if(typeof window!=="undefined"){window.removeEventListener("pagehide",handleTempoPageHide);window.removeEventListener("optimum-form-screen-change",handleTempoScreenChange);}
  };
  if(typeof document!=="undefined")document.addEventListener("visibilitychange",handleTempoVisibility);
  const handleTempoScreenChange=event=>{if(event.detail?.previous==="workout"&&event.detail?.screen!=="workout"){cleanupTempoLifecycle();if(tempoTicker){clearInterval(tempoTicker);tempoTicker=null;}stage="stopped";panel.remove();}};
  if(typeof window!=="undefined"){window.addEventListener("pagehide",handleTempoPageHide);window.addEventListener("optimum-form-screen-change",handleTempoScreenChange);}
  tick();tempoTicker=setInterval(tick,100);
  restControl.addEventListener("click",()=>{
   if(stage==="resting"){pausedRemaining=Math.max(0,stageEndsAt-Date.now());stage="paused";restControl.textContent="Resume rest";status.textContent="Continue any extra reps you need, then resume your rest countdown.";tick();}
   else if(stage==="paused"){stage="resting";stageEndsAt=Date.now()+pausedRemaining;restControl.textContent="Pause rest";status.textContent="Rest countdown resumed.";tick();}
  });
  continueControl.addEventListener("click",()=>{cleanupTempoLifecycle();if(tempoTicker){clearInterval(tempoTicker);tempoTicker=null;}renderSession(root);});
  panel.querySelector("#stop-tempo-coach").addEventListener("click",()=>{cleanupTempoLifecycle();if(tempoTicker){clearInterval(tempoTicker);tempoTicker=null;}stage="stopped";panel.remove();});
 }));
 root.querySelectorAll("[data-substitute]").forEach(select=>select.addEventListener("change",async()=>{const entry=active.entries[Number(select.dataset.substitute)],previous=entry.exerciseId;entry.exerciseId=select.value;select.disabled=true;try{await putRecord("workouts",active);renderSession(root);}catch(error){entry.exerciseId=previous;select.value=previous;select.disabled=false;notice="The exercise substitution could not be saved. Your previous exercise has been restored.";console.error("Workout substitution save:",error);const message=document.createElement("p");message.className="inline-notice";message.setAttribute("role","alert");message.textContent=notice;select.closest(".session-exercise")?.append(message);}}));
 root.querySelectorAll(".set-entry").forEach(form=>form.addEventListener("submit",async event=>{
  event.preventDefault();if(form.dataset.saving==="true")return;form.dataset.saving="true";const submitButton=form.querySelector('button[type="submit"]');if(submitButton)submitButton.disabled=true;const data=new FormData(form),index=Number(form.dataset.entry);
  const previousSetCount=active.entries[index].sets.length,previousSequenceIndex=active.sequenceIndex,previousRestEndsAt=active.restEndsAt,previousRestExerciseIndex=active.restExerciseIndex;
  active.entries[index].sets.push({reps:active.entries[index].settings.mode==="timed"?null:Number(data.get("reps")),seconds:active.entries[index].settings.mode==="timed"?Number(data.get("seconds")):null,load:data.get("load")?Number(data.get("load")):null,unit:data.get("unit")||null,loggedAt:new Date().toISOString()});
  const completedStep=sequence[active.sequenceIndex];active.sequenceIndex=Math.min(sequence.length,active.sequenceIndex+1);if(completedStep?.restAfter&&completedStep.restSeconds>0){active.restEndsAt=Date.now()+completedStep.restSeconds*1000;active.restExerciseIndex=index;}else{active.restEndsAt=null;active.restExerciseIndex=null;}
try{await putRecord("workouts",active);}
  catch(error){
   active.entries[index].sets.length=previousSetCount;active.sequenceIndex=previousSequenceIndex;active.restEndsAt=previousRestEndsAt;active.restExerciseIndex=previousRestExerciseIndex;form.dataset.saving="false";if(submitButton)submitButton.disabled=false;
   notice="Could not save this set. Your entry has not been counted; check available device storage and try again.";
   const message=document.createElement("p");message.className="inline-notice";message.setAttribute("role","alert");message.textContent=notice;form.before(message);
   console.error("Workout set save:",error);
   return;
  }
  notice="";
  try{await renderSession(root);}catch(error){console.error("Workout screen refresh after saved set:",error);notice="Your set was saved, but the screen could not refresh. Reopen the Workout Centre to continue.";}

 }));
 if(active.restEndsAt){
  const countdown=root.querySelector("#rest-countdown");
  const updateRest=()=>{
   const remaining=Math.max(0,Math.ceil((active.restEndsAt-Date.now())/1000));
   if(countdown)countdown.textContent=String(Math.floor(remaining/60)).padStart(2,"0")+":"+String(remaining%60).padStart(2,"0");
   if(remaining===0){clearInterval(restTicker);restTicker=null;active.restEndsAt=null;active.restExerciseIndex=null;void playTrainingCue("Rest period complete. Continue when you are ready.",{area:"workout"});putRecord("workouts",active).then(()=>renderSession(root)).catch(error=>{console.error("Rest completion checkpoint:",error);showRestSaveWarning("Rest finished, but the updated workout could not be saved. Retry before leaving.");});}
  };
  updateRest();restTicker=setInterval(updateRest,250);
  root.querySelector("#skip-rest").addEventListener("click",async()=>{clearInterval(restTicker);restTicker=null;const previousEnd=active.restEndsAt,previousIndex=active.restExerciseIndex;active.restEndsAt=null;active.restExerciseIndex=null;try{await putRecord("workouts",active);renderSession(root);}catch(error){active.restEndsAt=previousEnd;active.restExerciseIndex=previousIndex;console.error("Skip rest save:",error);showRestSaveWarning("The rest change could not be saved. Your previous timer state has been restored.");}});
 }
 root.querySelector("#discard-session").addEventListener("click",async()=>{if(restTicker){clearInterval(restTicker);restTicker=null;}if(tempoTicker){clearInterval(tempoTicker);tempoTicker=null;}void allowScreenToSleep();const sessionId=active.id;try{await deleteRecord("workouts",sessionId);active=null;notice="Session discarded.";await renderWorkout(root);}catch(error){console.error("Workout discard:",error);notice="The session could not be discarded because local storage did not confirm deletion. Your workout is still available.";renderSession(root);const warning=document.createElement("p");warning.className="inline-notice";warning.setAttribute("role","alert");warning.textContent=notice;root.querySelector(".session-actions")?.before(warning);}});
 root.querySelector("#finish-session").addEventListener("click",()=>{
  if(restTicker){clearInterval(restTicker);restTicker=null;}if(tempoTicker){clearInterval(tempoTicker);tempoTicker=null;}active.restEndsAt=null;active.restExerciseIndex=null;
  const overlay=document.createElement("div");overlay.className="detail-sheet";
  overlay.innerHTML='<form class="detail-sheet-inner" id="workout-effort-form" role="dialog" aria-modal="true" aria-label="Rate workout effort"><button type="button" class="detail-close" aria-label="Close">×</button><h3>Workout complete</h3><p class="muted small-copy">Optionally record how demanding this session felt. This helps the recovery review understand training intensity.</p><label>Session effort (1–10)<select name="effortRating"><option value="">Skip rating</option><option value="1">1 · Very easy</option><option value="2">2 · Easy</option><option value="3">3 · Easy</option><option value="4">4 · Moderate</option><option value="5">5 · Moderate</option><option value="6">6 · Moderate</option><option value="7">7 · Hard</option><option value="8">8 · Very hard</option><option value="9">9 · Extremely hard</option><option value="10">10 · Maximal effort</option></select></label><p class="muted small-copy">Choose what honestly reflects the whole workout. You do not need to aim for a high number.</p><div class="session-actions"><button type="button" class="button secondary" data-skip-effort>Skip and save</button><button type="submit" class="button primary">Save workout</button></div></form>';
  root.append(overlay);
  const form=overlay.querySelector("#workout-effort-form");
  const save=async rating=>{
   active.kind="session";active.completedAt=new Date().toISOString();active.durationMinutes=Math.max(0,Math.round((new Date(active.completedAt)-new Date(active.startedAt))/60000));active.totalSets=active.entries.reduce((n,x)=>n+x.sets.length,0);active.notes="";active.effortRating=rating;
   try{await putRecord("workouts",active);await compactOldSessions();void allowScreenToSleep();active=null;overlay.remove();notice="Workout saved to your local history.";await renderWorkout(root);}
   catch(error){form.querySelector(".muted.small-copy:last-of-type").textContent="Could not save the workout. Please try again.";}
  };
  form.querySelector(".detail-close").addEventListener("click",()=>overlay.remove());
  form.querySelector("[data-skip-effort]").addEventListener("click",()=>save(null));
  form.addEventListener("submit",event=>{event.preventDefault();const value=form.elements.effortRating.value;save(value===""?null:Number(value));});
 });
 if(routinePlan){show("plans");showReadiness(root,routinePlan,{guidedRoutine:true});}
 else if(planId){
  const launchPlan=plans.find(plan=>plan.id===planId);
  if(launchPlan){show("plans");showReadiness(root,launchPlan);}
  else notice="That saved workout plan could not be found. Your calendar entry is still available.";
 }
}

async function compactOldSessions() {
 const records=await getAllRecords("workouts");
 const cutoff=Date.now()-30*24*60*60*1000;
 const old=records.filter(x=>x.kind==="session"&&x.completedAt&&new Date(x.completedAt).getTime()<cutoff);
 for(const session of old){
  const month=session.completedAt.slice(0,7);
  const summaryId="workout-month-"+month;
  const existing=await getRecord("progress",summaryId);
  const compactedIds=Array.isArray(existing?.compactedSessionIds)?existing.compactedSessionIds:[];
  if(compactedIds.includes(session.id)){
   await deleteRecord("workouts",session.id);
   continue;
  }
  const reps=session.entries.reduce((n,e)=>n+e.sets.reduce((m,set)=>m+(Number(set.reps)||0),0),0);
  const summary={id:summaryId,kind:"workout-monthly-summary",month,sessions:(existing?.sessions||0)+1,totalSets:(existing?.totalSets||0)+(session.totalSets||0),totalMinutes:(existing?.totalMinutes||0)+(session.durationMinutes||0),totalReps:(existing?.totalReps||0)+reps,compactedSessionIds:[...compactedIds,session.id],updatedAt:new Date().toISOString()};
  await putRecord("progress",summary);
  await deleteRecord("workouts",session.id);
 }
}
