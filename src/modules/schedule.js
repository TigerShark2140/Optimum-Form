import { getAllRecords, putRecord, deleteRecord } from "../core/database.js";

const CATEGORIES = [
  ["work","Work"],["workout","Workout"],["recovery","Recovery"],
  ["kegel","Kegel"],["edging","Edging"],["nutrition","Nutrition"],["personal","Personal"]
];
let weekOffset = 0;
let notice = "";

const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const localDate = date => [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
const fromDate = value => { const [y,m,d]=value.split("-").map(Number); return new Date(y,m-1,d,12); };
const shiftDate = (date,days) => { const next=new Date(date);next.setDate(next.getDate()+days);return next; };
const startOfWeek = date => { const day=date.getDay();return shiftDate(new Date(date.getFullYear(),date.getMonth(),date.getDate(),12),-((day+6)%7)); };
const categoryName = key => CATEGORIES.find(x=>x[0]===key)?.[1] || "Personal";
const dateLabel = date => date.toLocaleDateString(undefined,{weekday:"long",month:"short",day:"numeric"});
const occurrence = (item,date) => {
  if(item.date===localDate(date)) return true;
  if(item.repeat!=="weekly" || localDate(date)<item.date) return false;
  return Math.round((date-fromDate(item.date))/(7*86400000))>=0;
};
const id = () => crypto.randomUUID ? crypto.randomUUID() : "schedule-"+Date.now()+"-"+Math.random().toString(16).slice(2);

export async function renderSchedule(root) {
  const records=(await getAllRecords("schedule")).filter(x=>x.kind==="activity");
  const today=new Date();
  const weekStart=shiftDate(startOfWeek(today),weekOffset*7);
  const days=Array.from({length:7},(_,i)=>shiftDate(weekStart,i));
  const weekEnd=days[6];
  const activities=days.map(date=>({date,items:records.filter(item=>occurrence(item,date)).sort((a,b)=>(a.time||"").localeCompare(b.time||""))}));
  const total=activities.reduce((n,day)=>n+day.items.length,0);
  root.innerHTML='<section class="screen-content schedule-screen"><p class="eyebrow">PLANNING</p><h2>My Schedule</h2><p class="muted">One local calendar for work, training, recovery and personal activities.</p>'+(notice?'<p class="inline-notice" role="status">'+esc(notice)+'</p>':'')+
  '<div class="schedule-week-nav"><button class="button secondary" type="button" data-week="-1" aria-label="Previous week">‹ Previous</button><strong>'+weekStart.toLocaleDateString(undefined,{month:"short",day:"numeric"})+' – '+weekEnd.toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"})+'</strong><button class="button secondary" type="button" data-week="1" aria-label="Next week">Next ›</button></div>'+
  '<div class="schedule-week-summary"><strong>'+total+'</strong><span>scheduled activities this week</span><button class="text-button" type="button" data-week="0">This week</button></div>'+
  '<form id="schedule-add-form" class="schedule-form"><h3>Add an activity</h3><p class="muted small-copy">Activities are saved on this device. Weekly repeats continue until you delete them.</p><div class="schedule-form-grid">'+
  '<label>Activity name<input name="title" maxlength="70" required placeholder="e.g. Upper body workout"></label>'+
  '<label>Category<select name="category">'+CATEGORIES.map(([key,label])=>'<option value="'+key+'">'+label+'</option>').join("")+'</select></label>'+
  '<label>Date<input name="date" type="date" required value="'+localDate(today)+'"></label>'+
  '<label>Start time (optional)<input name="time" type="time"></label>'+
  '<label>Duration in minutes (optional)<input name="duration" type="number" min="1" max="1440" placeholder="e.g. 45"></label>'+
  '<label>Repeat<select name="repeat"><option value="none">Does not repeat</option><option value="weekly">Every week</option></select></label></div>'+
  '<label>Notes (optional)<textarea name="notes" rows="2" maxlength="300" placeholder="Optional details"></textarea></label><button class="button primary" type="submit">Save activity</button></form>'+
  '<div class="schedule-calendar"><h3>Week at a glance</h3>'+activities.map(({date,items})=>'<section class="schedule-day '+(localDate(date)===localDate(today)?'is-today':'')+'"><div class="schedule-day-heading"><strong>'+esc(dateLabel(date))+'</strong><span>'+items.length+' '+(items.length===1?'activity':'activities')+'</span></div>'+(items.length?items.map(item=>'<article class="schedule-event"><div class="schedule-event-top"><span class="schedule-category category-'+esc(item.category)+'">'+esc(categoryName(item.category))+'</span><button class="text-button schedule-delete" type="button" data-delete="'+esc(item.id)+'" aria-label="Delete '+esc(item.title)+'">Delete</button></div><strong>'+esc(item.title)+'</strong><p class="muted small-copy">'+(item.time?esc(item.time):'Time not set')+(item.duration?' · '+item.duration+' min':'')+(item.repeat==='weekly'?' · Weekly':'')+'</p>'+(item.notes?'<p class="muted small-copy">'+esc(item.notes)+'</p>':'')+'</article>').join(""):'<p class="muted small-copy schedule-empty">Nothing planned.</p>')+'</section>').join("")+'</div><p class="privacy-note">Your schedule is stored locally on this device. Suggested plans will not be added automatically.</p><button class="button secondary" data-go="home">Back to Home</button></section>';
  root.querySelectorAll("[data-week]").forEach(button=>button.addEventListener("click",()=>{weekOffset+=Number(button.dataset.week);renderSchedule(root);}));
  root.querySelector("#schedule-add-form").addEventListener("submit",async event=>{
    event.preventDefault();
    const form=event.currentTarget;
    const title=form.elements.title.value.trim();
    const date=form.elements.date.value;
    if(!title||!date){notice="Enter an activity name and date.";await renderSchedule(root);return;}
    const record={id:id(),kind:"activity",title,category:form.elements.category.value,date,time:form.elements.time.value||"",duration:form.elements.duration.value?Number(form.elements.duration.value):null,repeat:form.elements.repeat.value,notes:form.elements.notes.value.trim(),createdAt:new Date().toISOString()};
    await putRecord("schedule",record);
    weekOffset=Math.round((startOfWeek(fromDate(date))-startOfWeek(today))/(7*86400000));
    notice="Activity saved to your schedule.";
    await renderSchedule(root);
  });
  root.querySelectorAll("[data-delete]").forEach(button=>button.addEventListener("click",async()=>{
    const record=records.find(x=>x.id===button.dataset.delete);
    if(!record)return;
    await deleteRecord("schedule",record.id);
    notice=record.repeat==="weekly"?"Weekly activity and its future occurrences deleted.":"Activity deleted.";
    await renderSchedule(root);
  }));
}
