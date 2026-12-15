const RECOMMENDATIONS = {
  chest: {
    rehab: [
      ["Doorway chest stretch","Stretch","Place forearms lightly on a doorway and take a small step forward until you feel a mild chest stretch. Keep shoulders relaxed; do not force the range."],
      ["Shoulder-blade squeezes","Light movement","Gently draw shoulder blades together, pause briefly, then release. Keep the neck relaxed."]
    ],
    recovery: ["Easy walking or relaxed arm swings to keep general movement comfortable.","Take a break from hard pressing or fly movements while the chest feels fatigued."]
  },
  shoulders: {
    rehab: [
      ["Supported shoulder pendulum","Light movement","Support yourself with the opposite hand and let the relaxed arm hang. Make small, easy circles without forcing the shoulder."],
      ["Wall slides","Light movement","Slide forearms up a wall only through a comfortable range; keep ribs relaxed and avoid shrugging."]
    ],
    recovery: ["Gentle shoulder circles and easy arm movement, staying well within a comfortable range.","Temporarily reduce heavy overhead or pressing work if the shoulder is fatigued."]
  },
  triceps: {
    rehab: [
      ["Gentle elbow bends","Light movement","Slowly bend and straighten the elbow without resistance, staying within a comfortable range."],
      ["Supported overhead triceps stretch","Stretch","Raise the arm only as far as comfortable, bend the elbow gently and support it with the other hand. Do not pull or force the shoulder."]
    ],
    recovery: ["Easy elbow range-of-motion between periods of rest.","Avoid hard dips, extensions or pressing until normal movement feels comfortable."]
  },
  biceps: {
    rehab: [
      ["Easy elbow flexion and extension","Light movement","Bend and straighten the elbow slowly without weights or resistance."],
      ["Gentle biceps wall stretch","Stretch","With the arm low and hand against a wall, turn your body slightly away until a mild stretch is felt. Keep the shoulder comfortable."]
    ],
    recovery: ["Gentle arm movement and relaxed walking; avoid repeated heavy pulling while fatigued.","Allow a recovery day after demanding curls, rows or pull-ups."]
  },
  forearms: {
    rehab: [
      ["Wrist flexor stretch","Stretch","With the elbow comfortably straight, gently extend the wrist using the other hand. Stop at a mild stretch."],
      ["Wrist extensor stretch","Stretch","Gently flex the wrist with the other hand while keeping the elbow comfortable."],
      ["Open-and-close hands","Light movement","Slowly open the fingers wide and make a relaxed fist without squeezing hard."]
    ],
    recovery: ["Light hand opening, wrist circles and breaks from prolonged gripping.","Reduce hard grip work if the forearms remain unusually sore."]
  },
  lats: {
    rehab: [
      ["Supported wall lat stretch","Stretch","Place hands on a wall or sturdy support, sit hips back slightly and breathe into a gentle side-body stretch."],
      ["Gentle shoulder flexion slides","Light movement","Slide hands up a wall within a comfortable range without arching the lower back."]
    ],
    recovery: ["Easy walking and relaxed shoulder movement.","Avoid hard pull-ups or rows while the lats are notably fatigued."]
  },
  "upper-back": {
    rehab: [
      ["Seated thoracic rotation","Light movement","Sit tall and rotate the upper trunk gently to each side without forcing the neck or lower back."],
      ["Scapular retractions","Light movement","Gently draw shoulder blades back and down, then release."]
    ],
    recovery: ["Short easy walks and comfortable posture changes throughout the day.","Use light movement rather than another demanding row or shrug session."]
  },
  "lower-back": {
    rehab: [
      ["Small-range pelvic tilts","Light movement","Lie with knees bent and gently rock the pelvis to flatten and release the lower back."],
      ["Cat-cow mobility","Light movement","On hands and knees, slowly round and gently extend the spine through a comfortable range."]
    ],
    recovery: ["Frequent short, easy walks and comfortable changes of position.","Avoid heavy hinging or loaded spinal work while the area is fatigued or uncomfortable."]
  },
  core: {
    rehab: [
      ["Diaphragmatic breathing","Light movement","Lie comfortably, breathe slowly and let the abdomen rise gently without bracing hard."],
      ["Heel slides","Light movement","With knees bent, slowly slide one heel away and return while keeping the trunk relaxed and controlled."]
    ],
    recovery: ["Easy walking and relaxed breathing between harder core sessions.","Avoid repeated hard bracing or high-volume abdominal work while fatigued."]
  },
  glutes: {
    rehab: [
      ["Supported figure-four position","Stretch","Lie or sit comfortably and cross one ankle over the opposite thigh. Use only a mild, pain-free stretch."],
      ["Short-range glute bridge","Light movement","With knees bent, gently lift hips a small distance and lower smoothly without arching the back."]
    ],
    recovery: ["Easy walking on level ground and comfortable hip movement.","Give heavy hip-extension work time to recover after demanding sessions."]
  },
  quadriceps: {
    rehab: [
      ["Supported quadriceps stretch","Stretch","Hold a stable support, bring the heel gently toward the body only as far as comfortable, and keep knees close."],
      ["Easy sit-to-stand","Light movement","Rise from a stable chair and sit back down slowly using a comfortable range."]
    ],
    recovery: ["Easy level walking and gentle knee bends without added load.","Avoid hard squats, lunges or jumping while the thighs are heavily fatigued."]
  },
  hamstrings: {
    rehab: [
      ["Supine hamstring stretch","Stretch","Lie on your back and raise one leg with the knee slightly bent. Support behind the thigh; do not pull into pain."],
      ["Heel slides","Light movement","Slowly slide one heel toward and away from the body while lying comfortably."]
    ],
    recovery: ["Easy walking and gentle, relaxed leg movement.","Avoid hard sprinting, deadlifts or loaded hamstring work while fatigued."]
  },
  adductors: {
    rehab: [
      ["Supported butterfly position","Stretch","Sit with soles of the feet together and let the knees relax outward. Do not press the knees down."],
      ["Gentle side-to-side weight shifts","Light movement","Stand with a comfortable wide stance and shift weight slightly from side to side."]
    ],
    recovery: ["Comfortable walking and small-range hip movement.","Avoid hard lateral lunges or forceful groin stretching while fatigued."]
  },
  calves: {
    rehab: [
      ["Wall calf stretch","Stretch","With hands on a wall, step one foot back and keep the heel comfortably down. Use a mild stretch only."],
      ["Ankle pumps","Light movement","Point and flex the ankles slowly while seated or lying down."]
    ],
    recovery: ["Easy walking and gentle ankle pumps; avoid pushing through calf pain.","Reduce hard jumping, sprinting or calf raises while the calves are fatigued."]
  }
};

export function getRehabRecommendations(regionId) {
  return RECOMMENDATIONS[regionId]?.rehab || [];
}

export function getRecoveryRecommendations(regionId, status = "unknown") {
  const activities = RECOMMENDATIONS[regionId]?.recovery || [
    "Choose relaxed, comfortable movement such as an easy walk if it feels good.",
    "Avoid repeatedly loading the selected area hard while it is fatigued."
  ];
  const lead = status === "red"
    ? "Recovery estimate is still low: prioritize rest from hard loading and keep movement gentle."
    : status === "yellow"
      ? "Recovery estimate is partial: keep activity light and build intensity gradually only when comfortable."
      : status === "green"
        ? "The estimate suggests the usual recovery window has passed; resume progressively if movement feels normal."
        : "There is not enough workout history to estimate this area's recovery; use comfort and gradual loading as your guide.";
  return [lead, ...activities, "Support recovery with adequate sleep, fluids and regular balanced meals."];
}

export function formatRecommendationCards(items) {
  return items.map(([name, type, instruction]) =>
    '<article class="anatomy-recommendation-card"><div><strong>' + name + '</strong><span>' + type + '</span></div><p>' + instruction + '</p></article>'
  ).join("");
}
