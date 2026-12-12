const topics = [
 {title:"Awareness & prevention",text:"Notice your surroundings, keep an appropriate distance, identify exits and trust your instincts. When something feels unsafe, move toward a safer, populated place."},
 {title:"Boundaries & de-escalation",text:"Use a clear, firm voice and simple words. Set a boundary, avoid insults or challenges, and leave rather than prolonging a confrontation whenever you can."},
 {title:"Protective movement",text:"Practise a balanced stance, relaxed movement, keeping your hands visible in a non-threatening protective position, and moving toward an exit. Prioritize space and escape over engagement."},
 {title:"Escape & getting help",text:"If you can safely leave, do so. Move toward other people or a staffed location, contact local emergency services when needed, and tell someone you trust what happened."}
];
const disciplines = [
 {name:"Boxing",focus:"Footwork, coordination, distance awareness and controlled pad work."},
 {name:"Kickboxing",focus:"Balance, mobility, coordination and structured striking practice with a qualified coach."},
 {name:"Karate & Taekwondo",focus:"Stance, discipline, movement patterns, balance and controlled technique."},
 {name:"Judo",focus:"Balance, safe falling skills and supervised grappling fundamentals."},
 {name:"Brazilian jiu-jitsu",focus:"Ground movement, positional awareness and supervised grappling fundamentals."}
];
export function renderSelfDefence(root) {
 if(!root)return;
 root.innerHTML = `
  <section class="self-defence-intro feature-panel">
   <p class="eyebrow">PERSONAL SAFETY · MOVEMENT · SKILL</p>
   <h3>Build confidence, awareness and control.</h3>
   <p class="muted">Learn practical personal-safety habits and explore martial-arts disciplines at your own pace. The first priority is prevention, creating distance and getting to safety—not winning a confrontation.</p>
  </section>
  <section class="self-defence-section" aria-labelledby="self-defence-foundations">
   <h3 id="self-defence-foundations">Personal safety foundations</h3>
   <div class="self-defence-topic-list">
    ${topics.map((topic,index)=>`
    <details class="self-defence-topic">
     <summary><span class="self-defence-topic-number">${index+1}</span><span>${topic.title}</span></summary>
     <p class="muted">${topic.text}</p>
    </details>`).join("")}
   </div>
  </section>
  <section class="self-defence-section" aria-labelledby="self-defence-practice">
   <h3 id="self-defence-practice">Beginner movement practice</h3>
   <p class="muted small-copy">A gentle, non-contact introduction. Use a clear space, move comfortably and stop if you feel pain, dizzy or unwell.</p>
   <ol class="self-defence-practice-list">
    <li><strong>Warm up · 2 minutes</strong><span>Easy walking in place, shoulder rolls and comfortable ankle movement.</span></li>
    <li><strong>Balanced stance · 1 minute</strong><span>Stand comfortably with feet stable, knees soft and posture upright. Practise staying relaxed.</span></li>
    <li><strong>Step and reset · 2 minutes</strong><span>Take small steps forward, backward and sideways, keeping your balance. Reset between each direction.</span></li>
    <li><strong>Awareness and exit · 1 minute</strong><span>Look around, identify a clear exit and practise turning and walking toward it without rushing.</span></li>
   </ol>
  </section>
  <section class="self-defence-section" aria-labelledby="self-defence-disciplines">
   <h3 id="self-defence-disciplines">Explore martial arts</h3>
   <p class="muted small-copy">Each discipline develops different skills. A beginner class with a reputable instructor is the best way to learn safely.</p>
   <div class="self-defence-discipline-grid">
    ${disciplines.map(item=>`
    <article class="self-defence-discipline">
     <h4>${item.name}</h4><p class="muted small-copy">${item.focus}</p>
    </article>`).join("")}
   </div>
  </section>
  <section class="self-defence-safety feature-panel">
   <h3>Train safely</h3>
   <ul>
    <li>Start with beginner instruction and progress gradually.</li>
    <li>Use suitable space and protective equipment recommended by your instructor.</li>
    <li>Do not practise throws, joint techniques or sparring alone.</li>
    <li>Choose controlled, consent-based partner practice under qualified supervision.</li>
    <li>For immediate danger, prioritize leaving and contacting emergency services.</li>
   </ul>
   <p class="muted small-copy">This learning section is general education, not a substitute for professional instruction or emergency guidance.</p>
  </section>`;
}
