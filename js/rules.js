/* Learn the rules + cheat sheet. Written from the Formula D rulebooks (beginner and advanced).
   Optional rules are tagged "Optional"; SCODE house rules are tagged "Custom". */
const Rules = (() => {
  const GEARS = [
    { g:1, range:'1–2', die:'d4', color:'#f2c200' },
    { g:2, range:'2–4', die:'d6', color:'#ff8a1f' },
    { g:3, range:'4–8', die:'d8', color:'#e3262e' },
    { g:4, range:'7–12', die:'d12', color:'#2e9e57' },
    { g:5, range:'11–20', die:'d20', color:'#8e44c9' },
    { g:6, range:'21–30', die:'d30', color:'#2f6fe0' },
  ];
  const opt = '<span class="opt-tag">Optional</span>', cust = '<span class="custom-tag">Custom</span>';

  function custom(settings){
    const s = settings || {};
    const out = [];
    if((s.laps || 1) > 1) out.push(`<li>${s.laps}-lap race with up to ${s.pits} pit stop${s.pits === 1 ? '' : 's'} per car.${s.pits !== Math.max(0, s.laps - 1) ? ' (Changed by the host.)' : ''}</li>`);
    if(s.mode === 'advanced' && s.longRepair !== false && s.laps > 3) out.push(`<li>Long race: each car gets ${s.laps - 3} repair WP to use at pit stops, on any part except tires.</li>`);
    if(s.timer) out.push(`<li>Turn timer: ${s.timer} seconds. When it runs out, the gear you've selected is rolled for you and your car takes the safest move.</li>`);
    else out.push('<li>No turn timer.</li>');
    if(s.teams) out.push('<li>Team race: points for every finishing place; the team with the most points wins. Message your teammate privately in the Radio tab.</li>');
    if(s.buildCar) out.push('<li>Build your own car: spread 20 WP over the six parts before the race.</li>');
    if(s.mode === 'advanced' && s.drs) out.push('<li>DRS on: start a turn in the tunnel DRS zone with the car ahead in the zone too, and DRS is armed. Flip the DRS switch for +3 spaces (−1 per body damage) on a move that starts inside a DRS zone. The leader never gets DRS. The start straight zone works from lap 2.</li>');
    if(s.radio) out.push(`<li>Team radio on: ask your engineer up to ${s.radioPerLap ? s.radioPerLap + ' question' + (s.radioPerLap === 1 ? '' : 's') : 'unlimited questions'} per lap. Answers give facts and odds, not orders.</li>`);
    out.push('<li>Tap the die on your phone to roll; watch the TV for the result. The black die for collisions, engine damage and debris rolls by itself on the TV.</li>');
    return out.join('');
  }

  function learn(settings){
    const adv = settings && settings.mode === 'advanced';
    return `
<div class="rules">
<h3>Aim</h3>
<p>Be the first car across the finish line. Keep an eye on your car's wear points (WP): run out and you're out of the race.</p>

<h3>Gears and dice</h3>
<p>Each gear has its own die. Pick your gear, then shake the die and move that many spaces.</p>
<table class="cheat"><tr><th>Gear</th><th>Die</th><th>Spaces</th></tr>
${GEARS.map(x => `<tr><td><b style="color:${x.color}">${x.g}</b></td><td>${x.die}</td><td>${x.range}</td></tr>`).join('')}</table>
<ul>
<li>Going up, you can only shift one gear at a time (1st to 2nd, not 1st to 3rd).</li>
<li>Going down, you can skip 1, 2 or 3 gears, but it costs WP (see below). You can't drop four gears at once.</li>
</ul>

<h3>Order of play</h3>
<p>Each round, the car in front plays first. If two cars are level, the one in the higher gear goes first; if they're in the same gear, the car on the inside of the next corner goes first.</p>

<h3>Driving on the track</h3>
<ul>
<li>You can't drive through other cars, and you can't drive backwards.</li>
<li>On a straight you can change lanes, but only two lanes in one move, and no zig-zag (moving over and back into the same lane) unless you're overtaking.</li>
<li>In corners, follow the arrows: straight on, or one lane toward the inside.</li>
<li>Coming out of a corner, you must stay in your lane.</li>
</ul>

<h3>Corners</h3>
<p>Each corner sign shows how many times you must <b>stop</b> in it (the yellow number). A stop means your move ends inside the corner. The green number is the length of the longest lane, the red one the shortest.</p>
<ul>
<li><b>Overshooting:</b> if you leave a corner without enough stops, you lose ${adv ? '<b>tire</b> WP' : 'WP'} equal to the number of spaces you went past it.</li>
<li>In a 2-stop corner with no stops, or a 3-stop corner with only one stop (or none), overshooting knocks you out of the race.</li>
<li>If you overshoot a corner and your move ends in the next corner, that stop doesn't count for the new corner.</li>
${adv ? '<li>If overshooting takes your last tire WP, you spin: you face backwards and must drive off in 1st gear. Overshoot with no tire WP left by more than one space and you are out.</li>' : ''}
</ul>
${adv && settings.drs ? `<h3>DRS <span class="opt-tag">Optional rule</span></h3>
<ul>
<li>The tunnel straight is the <b>detection zone</b> (marked "DRS DETECTION"). Start your turn with your car fully in it, with the car directly ahead of you also in it, and DRS is armed for this lap.</li>
<li>Once armed, you can open DRS on a move that <b>starts</b> inside a DRS zone: the tunnel straight, and the start straight from lap 2. Ending in a zone doesn't count.</li>
<li>DRS adds <b>+3 spaces</b> to your roll, minus 1 for each body WP you've lost. It stacks with slipstream.</li>
<li>The race leader never gets DRS.</li>
<li>Flip the DRS switch on your phone before you roll. Green light: you can use it. Red light: you can't.</li></ul>` : ''}

<h3>Braking</h3>
<p>You may stop short of your roll (to avoid overshooting, or because cars block the way). ${adv
  ? 'It uses brake WP, then tire WP:</p><table class="cheat"><tr><th>Spaces not moved</th><th>Brake WP</th><th>Tire WP</th></tr><tr><td>1</td><td>1</td><td>0</td></tr><tr><td>2</td><td>2</td><td>0</td></tr><tr><td>3</td><td>3</td><td>0</td></tr><tr><td>4</td><td>3</td><td>1</td></tr><tr><td>5</td><td>3</td><td>2</td></tr><tr><td>6</td><td>3</td><td>3</td></tr><tr><td>7+</td><td colspan="2">Eliminated</td></tr></table><p>If you can\'t afford to stop before a blocked lane, you\'re out.'
  : 'Every space you don\'t move costs 1 WP.'}</p>

<h3>Changing down</h3>
${adv ? `<table class="cheat"><tr><th>Gears skipped</th><th>Gearbox</th><th>Brakes</th><th>Engine</th></tr><tr><td>1 (e.g. 6→4)</td><td>1</td><td>0</td><td>0</td></tr><tr><td>2</td><td>1</td><td>1</td><td>0</td></tr><tr><td>3</td><td>1</td><td>1</td><td>1</td></tr></table><p>With no gearbox WP left you can only shift down one gear at a time.</p>`
  : '<p>Each gear you skip costs 1 WP (6th to 4th skips one gear: 1 WP).</p>'}

<h3>Start</h3>
<ul>
<li><b>Grid:</b> everyone shakes the black die; highest roll takes pole. Ties shake again.</li>
<li><b>Start roll:</b> before 1st gear, shake the black die. 1 = stall (start next round in 1st, no black die). ${adv ? '2–19' : '2–16'} = normal start, roll 1st gear. ${adv ? '20' : '17–20'} = great start: jump 4 spaces straight away (you may change one or two lanes).</li>
</ul>

<h3>Collisions</h3>
<p>Finish your move next to or right behind another car and there's a risk of collision. ${adv
  ? 'Every car involved rolls the black die once for each car it touched; a 1 costs 1 body WP.'
  : 'The black die is rolled; a 1 costs you 1 WP.'}</p>

<h3>Engine damage</h3>
<p>Rolling a 20 in 5th or a 30 in 6th strains the engine. After that move, every car in 5th or 6th rolls the black die: 1–4 costs 1 ${adv ? 'engine ' : ''}WP.</p>

${adv ? `
<h3>Wear points (advanced)</h3>
<p>Tires 6 · Brakes 3 · Gearbox 3 · Body 3 · Engine 3 · Road handling 2. Losing your last body, engine or road-handling WP puts you out.</p>
<h3>Debris</h3>
<p>Whenever a car loses a body or engine WP, or is knocked out, debris is left on that space. Drive over or onto it and the black die rolls: 1–4 costs 1 road-handling WP. Change lanes to avoid it.</p>
<h3>Slipstreaming</h3>
<p>In 4th gear or higher, if you end your move directly behind a car going as fast as you or slower, you may move 3 more spaces: pull out, pass and pull back in; pull out and go 2 straight; or move over two lanes and go 1. You can keep slipstreaming if it brings you up behind another car. Slipstreaming into a corner costs 1 brake WP. You don't have to slipstream.</p>
<h3>Pit stops</h3>
<p>From the end of lap 1, you may drive into the pit lane (the right lane of the start straight). You get all your tire WP back, then the black die is rolled: 1–10 = quick stop, you leave right away in 4th and move half the roll (rounded up); 11–20 = slow stop, you leave next round in 4th or lower. Changing down, collisions, braking and engine damage don't apply in the pit lane, and there's no overtaking there.</p>
` : `
<h3>Pit stops</h3>
<p>In races of 2 laps or more, drive into the pit lane (the right lane of the start straight) at the end of a lap to get all your WP back. You leave on your next turn in 4th gear or lower.</p>
`}

<h3>Finish</h3>
<p>First car across the finish line on the last lap wins. The race goes on until every car has finished, so everyone gets a place.</p>

<h3>Optional rules</h3>
<ul>
<li>${opt} <b>Build your own car</b> (advanced): share 20 WP between the six parts. Tires 1–14, every other part 1–7.</li>
<li>${opt} <b>Team race:</b> teams of two in the same colour. Points by finishing place: 10, 8, 6, 5, 4, 3, 2, 1, 0, 0. The team with the most points wins. In advanced races each team has 4 WP to repair its cars at pit stops.</li>
<li>${opt} <b>Longer races:</b> 3 laps with two pit stops, or more laps (the host sets the number of pit stops).</li>
</ul>
<h3>House rules for this race</h3>
<ul>${custom(settings)}</ul>
</div>`;
  }

  function cheat(settings){
    const adv = settings && settings.mode === 'advanced';
    return `
<div class="rules">
<table class="cheat"><tr><th>Gear</th><th>Spaces</th><th>Gear</th><th>Spaces</th></tr>
<tr><td><b style="color:${GEARS[0].color}">1</b></td><td>1–2</td><td><b style="color:${GEARS[3].color}">4</b></td><td>7–12</td></tr>
<tr><td><b style="color:${GEARS[1].color}">2</b></td><td>2–4</td><td><b style="color:${GEARS[4].color}">5</b></td><td>11–20</td></tr>
<tr><td><b style="color:${GEARS[2].color}">3</b></td><td>4–8</td><td><b style="color:${GEARS[5].color}">6</b></td><td>21–30</td></tr></table>
<h3>Costs</h3>
<ul>
<li>Overshoot a corner: 1 ${adv ? 'tire ' : ''}WP per space past it. 2-stop corner with 0 stops, or 3-stop with 0–1 stops: out.</li>
<li>Brake: ${adv ? '1, 2, 3 brake WP for 1–3 spaces; then +1 tire WP per extra space; 7+ spaces = out' : '1 WP per space not moved'}.</li>
<li>Skip gears going down: ${adv ? '1 gear = 1 gearbox; 2 = +1 brake; 3 = +1 engine' : '1 WP per gear skipped'}.</li>
<li>Collision (end next to or behind a car): black die 1 = −1 ${adv ? 'body ' : ''}WP.</li>
<li>Engine (20 in 5th, 30 in 6th): cars in 5th/6th roll, 1–4 = −1 ${adv ? 'engine ' : ''}WP.</li>
${adv ? '<li>Debris space: 1–4 = −1 road handling.</li><li>Slipstream (4th+): +3 spaces; into a corner costs 1 brake.</li>' : ''}
</ul>
<h3>Start</h3>
<ul><li>Black die 1 = stall · ${adv ? '20' : '17–20'} = +4 spaces · otherwise normal.</li></ul>
<h3>House rules</h3>
<ul>${custom(settings)}</ul>
</div>`;
  }
  return { learn, cheat, custom, GEARS };
})();
