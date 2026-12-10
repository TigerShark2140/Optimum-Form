import { occurrence } from "./schedule.js";

const TRAINING_CATEGORIES = new Set(["workout","recovery","kegel","edging"]);

export function buildInAppScheduleReminders(records=[], trainingStatus="active", now=new Date(), windowMinutes=60) {
  if(!Array.isArray(records) || !(now instanceof Date) || !Number.isFinite(now.getTime())) return [];
  const horizon=Math.max(0,Math.min(24*60,Number(windowMinutes)||0))*60000;
  const today=new Date(now.getFullYear(),now.getMonth(),now.getDate(),12);
  const dateKey=[today.getFullYear(),String(today.getMonth()+1).padStart(2,"0"),String(today.getDate()).padStart(2,"0")].join("-");
  const end=now.getTime()+horizon;
  return records.filter(item=>item?.kind==="activity"&&item.reminderEnabled===true&&item.time&&
    occurrence(item,today)&&!(item.completedDates||[]).includes(dateKey)&&!(item.skippedDates||[]).includes(dateKey)&&
    !(trainingStatus==="paused"&&TRAINING_CATEGORIES.has(item.category)))
    .map(item=>{
      const [hours,minutes]=String(item.time).split(":").map(Number);
      if(!Number.isInteger(hours)||!Number.isInteger(minutes)||hours<0||hours>23||minutes<0||minutes>59)return null;
      const at=new Date(now.getFullYear(),now.getMonth(),now.getDate(),hours,minutes,0,0);
      const timestamp=at.getTime();
      if(timestamp<now.getTime()||timestamp>end)return null;
      return {id:item.id,title:item.title||"Scheduled activity",category:item.category||"personal",time:item.time,minutesUntil:Math.ceil((timestamp-now.getTime())/60000),dateKey};
    })
    .filter(Boolean)
    .sort((a,b)=>a.time.localeCompare(b.time))
    .slice(0,5);
}
