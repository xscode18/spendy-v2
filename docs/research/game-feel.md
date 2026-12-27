# Sendy game feel: timing, motion, haptics, sound

Covers `game/main.js`, `game/world.js` and `game/audio.js`. Nothing here is built yet.
Hard rules: no action blocks play longer than it does today, and anything over 1 s can be skipped with a tap.
"Blocking" = time the turn waits. "Settle" = motion that carries on while the next thing starts.

## 1. Findings

Source marks: **[read]** = page opened. **[excerpt]** = only the search extract was seen, check before quoting. **[ours]** = measured or computed from this code. Numbers in sections 3 to 6 with no source are design picks to tune on a phone.

- **Anticipation: keep it short, spend time after.** Follow-through costs less responsiveness than anticipation because the action has already happened, but a long follow-through before control returns still feels slow. [excerpt: [12 principles in games](https://www.gamedeveloper.com/production/the-12-principles-of-animation-in-video-games)] For Sendy: 40 ms on frequent moves, 80 to 140 ms on rare ones, settle never blocks.
- **Squash and stretch: keep volume.** Squash shows impact or anticipation, stretch shows speed, volume stays constant. [excerpt: [UW lecture](https://courses.cs.washington.edu/courses/cse457/09sp/lectures/animation.pdf)] So `xz = 1/sqrt(1+sq)`. Today's `1 - 0.55*sq` is within 3% for small values and loses 7% at the -0.34 clamp. [ours]
- **Duration: more frequent means shorter.** NN/g suggests about 100 to 500 ms, and says animations are more often too long than too short. [excerpt: [NN/g](https://nngroup.com/articles/animation-duration)] Bounce and elastic easings need about 800 to 1200 ms to settle. [excerpt: [web.dev](https://web.dev/articles/choosing-the-right-easing.md)] That is why overshoot has to be non-blocking.
- **Hit-stop: scale with importance, cap it.** Sakurai describes a cap on freeze length. [excerpt: [Source Gaming](https://sourcegaming.info/2015/11/11/thoughts-on-hitstop-sakurais-famitsu-column-vol-490-1/)] A blog guide gives 2 to 4 frames for light hits and 12 to 20 for finishers. [excerpt: [gamejuice](https://gamejuice.pages.dev/articles/hit-stop-frame-trick)] A study of 19 features lists hit stop, sound coherence and camera control as likely strong influences on impact feel. [excerpt: [arXiv 2208.06155](https://arxiv.org/abs/2208.06155)] Those are action games. Sendy cap: 100 ms, win only.
- **Shake: the trauma model.** Events add trauma (0 to 1), it decays over time, and offset and roll = max x trauma^2 x smooth noise. [excerpt: [KidsCanCode](https://kidscancode.org/godot_recipes/3.x/2d/screen_shake/), [Eiserloh GDC talk listing](https://gamedeveloper.com/programming/video-sprucing-up-cameras-with-math)] Sendy already has the model, but small values vanish. See section 2.
- **Camera springs.** `damp()` is critically damped, so it never overshoots. That is right for framing moves. `cam.time` is not the duration: at 0.3 the camera needs 583 ms to cover 90% and 866 ms for 98%. [ours] Add kicks as a separate spring on top (section 5) and never loosen `damp()`.
- **Reduced motion.** WCAG 2.3.3 wants non-essential interaction motion to be avoidable. [excerpt: [W3C](https://w3.org/WAI/WCAG21/Understanding/animation-from-interactions)] MDN's example swaps a scaling pulse for a dissolve. [excerpt: [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion)] Xbox guideline 117 says avoid camera shake and bobbing or let players turn them off. [excerpt: [XAG 117](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/117)]
- **Haptics.** Apple: keep cause and effect clear, match the haptic to the animation's strength, do not overuse, make it optional. [read: [Apple HIG](https://developer.apple.com/design/human-interface-guidelines/playing-haptics.md)] Android: frequent events very subtle, important ones stronger, choose no haptic over a buzzy one, key-click signals 10 to 20 ms, and the motor can ring 20 to 50 ms after. [read: [Android](https://developer.android.com/develop/ui/views/haptics/haptics-principles)] Leave 50 ms or more between pulses. [excerpt: [Android custom effects](https://developer.android.com/develop/ui/views/haptics/custom-haptic-effects)]
- **Web haptics do nothing on iPhone.** The W3C report lists WebKit as not implemented. [excerpt: [W3C report](https://w3c.github.io/vibration/reports/implementation.html)] A new `vibrate()` call replaces the running pattern. [excerpt: [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/vibrate)] Capacitor offers Light, Medium and Heavy impacts plus Success, Warning and Error. [excerpt: [Capacitor](https://capacitorjs.com/docs/apis/haptics)] iOS also has Rigid and Soft. [read: Apple HIG]
- **Sync.** Studies put noticeable audio-to-haptic offset very roughly at 75 to 120 ms, with audio-first noticed sooner. None tested phones. [excerpt: [arXiv 2307.05451](https://arxiv.org/html/2307.05451v1)] Fire sound, haptic and hit-stop from the same line of code.
- **Sound layers.** Build impacts from a click (transient), a body and a low weight layer. [excerpt: [Krotos](https://krotos.studio/blog/sound-effects-for-games)] Small random pitch changes cut repetition. [excerpt: [Game Developer](https://gamedeveloper.com/audio/the-power-of-pitch-shifting)] Phone speakers fade out below about 200 Hz, so add harmonics. [excerpt: [LANDR](https://blog.landr.com/make-bass-audible-phone-speakers)] `land` (130 to 60 Hz) and the `can` thump (90 to 45 Hz) sit mostly under that.

## 2. What the code does today

Method: the real `mount()` ran in headless Chrome in `manual` mode, stepped at exactly 1/60 s, with cards tapped the instant they were up. Times are game time in ms. Dice: 3,000 simulated tap throws. "Code" = read from the source, not timed.

| Action | Today (blocking) | Made of |
|---|---|---|
| Hop, each | **317** | 45 crouch + 250 flight (nominal 295) |
| Roll tap to die leaving | 167 | code: `wait(0.16)` |
| Die in motion | median **1420**, p10 1180, p90 1690, max 2510 | first bounce about 400, median 7 hits, 230 of quiet after the last hit |
| Die at rest to first hop | **about 1030** | code: pop 380 + hold 340 + wait 300. Same for a 6 or a 1, only the pitch differs |
| `roll()` whole | mean **2189** (1800 to 2917, 60 runs) | die + pop + hold |
| Landing to card start | about 417 (shotgun about 617) | code: `wait(0.4)` / `wait(0.62)` |
| Card deal / flip / hide | **633 / 550 / 300** | |
| Drink: 2 or 3 sips / 5 or 10 / chug, shotgun, finish | **917 / 1100 / 1283** | lift 300 + gulps x 170 + down 240 |
| Shotgun, no booze (push-ups) | same 617 wait, no animation | dead air, then 300 to hide the card |
| Boost (`launch`) | **1017** | 160 crouch + 850 flight |
| Back 5 (`slideBack`) | **750** | 5 x 150, even pace |
| Swap | **1050**, about 1900 with waits | code waits: 350 before, 500 after |
| Social | about 1100 after the card hides | code: 300 + 800 |
| Water round | about 500, then card | code: `wait(0.5)` |
| Bounce off Win | +200 at the turn | plus toast, `oops`, trauma 0.3 |
| Win | **1100** + 700 wait | then results panel |
| Cup joins / leaves | 420 drop, not blocking / 0, just vanishes | |
| Lobby start, 3 players | **1800** (about 2700 with 16, code) | 350 + stagger 70 each + hop + 550 |

Whole turn, Roll tap to card fully up: **4.0 s** for a 1, **5.5 s** for a 6. Then card tap to next player: 300 (safe, snap), 1217 (3 sips), 1400 (5 or 10, social), 1583 (shotgun, finish).

**Problems found**
1. **Chained tweens lose time.** Each tween throws away its leftover frame time and `t >= d` misses by float error, so a 295 ms hop takes 317. Fixing it is free speed.
2. **Squash depends on frame rate.** `sv = -6.5` peaks at -0.168 at 60 Hz and -0.191 at 120 Hz. Use fixed 1/120 s substeps.
3. **Most shake is invisible.** Offset is `trauma^2 * 0.3` units. On a 390 x 844 screen: landing 0.12 = **0.3 px**, median dice peak 0.28 = 1.4 px, bounce and boost 0.3 = 2 px, shotgun 0.75 = 12.5 px.
4. **Stretch peaks at the wrong time.** The +5 kick makes the cup longest mid-air, where it should be round.
5. **Interrupted moves strand cups.** `clock.clear()` during `swap` left both cups hanging in the air (y 3.49 and 3.67) with `busy` stuck true. From reading `kick()`, removing the current player mid-swap triggers it: the other cup hangs until its next hop.
6. **Card buttons can be tapped before they are visible.** From the CSS (not tap-tested): the dock is live at 0 ms, but its fade-in starts at 340 ms.
7. **Dare, rule and swap tiles reuse the "rolled a 5" sound** (`sfx.result(5)`).
8. **"Camera shake" off only stops shake and dims the camera flash.** Spins, flips and camera swoops stay. There is no haptics switch.
9. **Easy mode shotgun** ("5 sips") still waits 617 ms and drains the cup like a full shotgun.

## 3. Plumbing to add first

```js
// clock: carries leftover time, supports fast-forward. The epsilon saves a frame on most tweens.
function makeClock() {
  const jobs = new Set(); let frame = 0, over = 0, overAt = -1;
  const c = { rate: 1, stop: 0,
    tween(d, fn, e = (k) => k) { return new Promise((res) => {
      let t = overAt === frame ? over : 0;                       // chained in the same frame: keep the remainder
      const j = (dt) => { t += dt; const k = t >= d - 1e-4 ? 1 : t / d; fn(e(k), k);
        if (k === 1) { jobs.delete(j); over = Math.max(0, t - d); overAt = frame; res(); } };
      jobs.add(j); }); },
    wait(s) { return c.tween(s, () => {}); },
    hold(ms) { if (c.rate === 1) c.stop = Math.max(c.stop, ms / 1000); },   // hit-stop, longest wins
    step(real) { const f = Math.min(c.stop, real); c.stop -= f; frame++; const g = real - f;
      for (const j of [...jobs]) j(g * c.rate); return g; },     // returns game dt for the world
    clear() { jobs.clear(); c.stop = 0; c.rate = 1; }, get busy() { return jobs.size > 0; } };
  return c;
}
// frame(): const g = clock.step(dt); world.step(g, dt);   // cups and tiles use g; camera, shake, sparks, bulbs use dt
```

- **Skip = fast-forward, never jump.** On `pointerdown` (or Space/Enter) while `phase` is `play` or `win`, no `throwIt` is waiting, and 250 ms have passed since the last button: `clock.rate = 8`. One second of motion becomes 125 ms and every `await` still resolves in order.
- Reset `rate = 1` in `waitForRoll`, at the top of `show()`, and before `ui.finish`. The 10 s chug timer runs in `card` phase, so a skip can never shorten it.
- While `rate > 1`: mute hop, tick and gulp sounds and haptics, ignore `hold()`, keep the final landing. After a skipped throw, reset to 1 for 250 ms so everyone can read the number. A skip tap must not also open a tile description in `pointerup`.
- **Springs in fixed steps:** `for (let n = Math.ceil(g * 120), h = g / n; n--;) { ... }`. Guard `g === 0`. **On `halt()`:** for every cup set `busy = false`, `stand = null`, zero all root and pivot rotation.

**Cup squash (`k = 330, c = 15`, about 2.9 Hz, damping 0.41, at 1/120 s):** peak is about `0.029 * sv`, reached at 67 ms, rebounds 22% the other way at 250 ms, settled to 1% by about 340 ms (500 ms for the hardest hits).

| Landing from rest | sv -3 | -5 | -6.5 | -8 | -9 | -11 |
|---|---|---|---|---|---|---|
| Peak squash | -9% | -15% | -19% | -23% | -26% | -32% |

In flight drive squash directly: `c.sq = A * Math.abs(Math.cos(Math.PI * k)); c.sv = 0`. Long at take-off, round at the top, long before contact. Landing from `sq = 0.12` with `sv = -9` peaks at -22%.

**Easings:** `out`, `in`, `io`, `back` exist. Add `outQuint = 1-(1-k)**5`, `arc = 4*k*(1-k)` for jump height (true gravity, replaces `sin`), and `backN(s) = 1+(s+1)*(k-1)**3+s*(k-1)**2`. The current `back` (s = 1.7) overshoots 10%.

## 4. Timing tables

### 4a. Motion
Times in ms. "Block" is the new blocking total, hit-stop included. Every row is at or under today.

| Action | Today | **Block** | Anticipation | Action | Overshoot / settle (free) | Easing | Squash |
|---|---|---|---|---|---|---|---|
| Hop, middle | 317 | **240** | 40 crouch | 200, height 0.95 | overlaps next hop | x/z linear, y `arc` | crouch sv -4.5, air A 0.12, land sv -6.5 |
| Hop, last | 317 | **290** | 40 | 215, height 1.1 | 250 rebound | same | air 0.14, land sv -9; tile `press` -4 |
| Dice throw | 167 + die | **100 + die** | 100: Roll button sinks, camera starts | physics playback; reject throws over 1.6 s in `attempt()` | none | recorded | none |
| Result pop | 1030 | **470** | 0, starts as the die lies flat | 220 pop | hold 250 while camera leaves; tag fades 300 over first hop | `back` | die pulse 1 to 1.12 to 1, 160 |
| Roll 6 | 1030 | **590** | 0 | 240 pop to 1.7x, stop 60 | hold 290; own cup jumps on the spot (h 0.35, 280) | `backN(2.4)` | cup sv -8 |
| Roll 1 | 1030 | **520** | 0 | 240, tag drops in from +0.5, scale 1.0 | hold 280; tag tips 0.2 rad; cup droops (section 6) | `in`, then tilt spring k 90 c 5 | cup sv -4 |
| Landing to card | 417 | **200** | 0 | landing squash plays | tile glow 500 | n/a | n/a |
| Card deal | 633 | **480** | 60: dim starts, card edge peeks up 0.3 | 420 rise and flip | tilt spring 250 | rise `outQuint`, flip `io` | scale 0.92 to 1.03 to 1 |
| Card flip | 550 | **420** | 50 counter-turn -0.15 rad | 370 full spin, swap face at raw 0.5 | 200, 0.06 rad | `io` | scale dips to 0.96 mid-turn |
| Card hide | 300 | **180** | 0 | 180 up and out | next move starts at 120 | `in` | none |
| Drink, 2 gulps | 917 | **660** | 160 lift, tilt back -0.15 | 2 x 160 | 150 down + 30 stop; rebound 250 | `out` / sine / `in` | each gulp sv +2, table sv -8 |
| Drink, 3 / 4 gulps | 1100 / 1283 | **820 / 980** | same | 3 or 4 x 160 | same | same | same, table sv -9 / -11 |
| Shotgun, before card | 617 | **500** | 120 cup shivers +/-0.04 rad at 25 Hz, crouches | 80 stop, 300 spray and recoil | foam 500 | `out` | sv -11 then +9 |
| Push-ups, before card | 617 empty | **500** | 20 tip forward | 2 reps x 240: pivot x 1.25 to 1.0 rad, y dips 0.12 | after Done: flex (sv +9, one 0.25 hop), 400, free | sine | rep bottom sv -4 |
| Boost | 1017 | **830** | 120 deep crouch, stop 50 on release | 620 flight, height 2.7, one flip | stop 40, rebound 300 | x/z `io`, y `arc` | sv -11, air 0.2, land -11 |
| Back 5 | 750 | **670** | 80 teeter back 0.25 rad | 140, 120, 105, 95, 85 (speeds up) | stop 45, wobble 400 | y `in` on drops | -3 per step, final -9 |
| Swap | 1900 | **1100**, skip | 120 both crouch, lean to each other | 760 crossing arcs, 2 turns | stop 50, 170 beat, rebound 300 | `io` | sv -6, air 0.12, land -8 |
| Social | 1100 | **770** | 120 all crouch | 200 rise 0.6 and lean to centre, stop 50 at clink | 400 down; splash 500 free | `out` / `back` | sv -5, clink +6, table -7 |
| Water round | 500 + card | **200 + card** | 0 | cups ripple back to front, 30 apart, sv +5 | runs under the card | n/a | +5 |
| Bounce off Win | +200 | **+180** | 0 | stop 40, 140 teeter on the edge | next hop leaves backwards | tilt spring | land -9, tilt 0.3 rad |
| Win finale | 1800 | **1600**, skip | 140 crouch while bulbs go dark | 900 flight, height 3, 2 turns | stop 100, 460 beat; confetti free | x/z `io`, y `arc` | sv -11, air 0.18, land -11 |
| Cup joins | 420 free | **0** | shadow first, 60 | 320 fall | rebound 340; neighbours hop 0.1 | `in` (k^2) | land -8 |
| Cup leaves | 0 | **0** | 60 crouch | 220 pop up 0.8, shrink to 0, spin 1 turn | others slide in (exists) | `in` | -6, then air 0.2 |
| Lobby start | 1800 (3p) | **1200** (3p), max 1500, skip | 200 camera, 100 shared crouch | 560 hop, height 3.6, stagger `min(60, 420/(n-1))` | 220 beat | x/z `io`, y `arc` | -8, air 0.18, land -9 |
| Final stretch | none | **0** | | mood layer only, section 5 | | | |

"Cup leaves" must run in `world.step` from a `ghosts` list, not on the clock: removing the current player calls `halt()`, which clears the clock. Dispose materials when the ghost ends.

**Whole turn, median die, Roll tap to card up:**

| Roll | Today | New |
|---|---|---|
| 1 | 4.0 s | 1250 + 1433 + 50 (roll 1) + 290 = **3.0 s** |
| 3 | 4.6 s | 1250 + 1433 + 2 x 240 + 290 = **3.5 s** |
| 6 | 5.6 s | 1250 + 1433 + 120 (roll 6) + 5 x 240 + 290 = **4.3 s** |

1250 = 100 throw + 470 result + 200 landing + 480 card. If it feels rushed in testing, give time back to the result hold first (up to +150).

### 4b. Camera, shake, haptics, sound

- **Trauma:** keep `trauma^2`, max offset 0.3, roll 0.03, decay 1.5/s. Drop any value under 0.3, it cannot be seen. Pixels at the cup shot: 0.3 = 2, 0.4 = 3.6, 0.5 = 5.5, 0.6 = 8, 0.75 = 12.5. **Kick** is the small camera nudge from section 5, in world units. **Push** moves in by that share of distance.
- **Haptics:** web array in ms, then native. L/M/H = Capacitor Light/Medium/Heavy. R/S = iOS Rigid/Soft via a small plugin, falling back to M/L. **Sound** uses the existing helpers: `T` = `tone(from>to, length ms, vol)`, `H` = `hiss(freq>to, length, vol)`. Order is click, body, weight, tail.

| Action | Camera | Trauma | Stop | Web | Native | Sound layers |
|---|---|---|---|---|---|---|
| Hop, middle | follow | 0 | 0 | `10` | S | H 900/40/.18 + scale note up per step, +/-3% pitch |
| Hop, last | kick y -0.06 | 0 | 35 | `18` | M | H 1400/30/.3 + T 260>120/140/.35 + T 130>60/180/.4 |
| Throw / die hits | dice shot, time 0.3 | power x 0.45 if power > 0.67 | 0 | `6 + 12*power`, at most one per 60 ms, only power > 0.3 | R above 0.6, else L | exists; add H 3200/15/.2x power click |
| Result pop | start cup shot at +220 | 0 | 0 | `20` | L | exists |
| Roll 6 | push 4%, 300 | 0.4 | 60 | `[15,50,15,50,30]` | M, then Success | result(6) + octave + fifth, T rise 523>1046/250/.2, sparkle H 6000/300/.1 |
| Roll 1 | kick y -0.05 | 0 | 0 | `30` | S | result(1), then T 330>247/260/.2 triangle, no sparkle |
| Card deal | drift back 1% | 0 | 0 | `12` when flat | L | H 900>3800/200/.2, flick H 2600/40/.25 at 400 |
| Flip / hide | none | 0 | 0 | `10` / none | L / none | flick at mid-turn / H 3000>900/140/.12 |
| Drink | push 3% | 0 | 30 at table | gulp `10` each, table `20` | S each, M | gulp 170>330, each gulp +40 Hz, table = last-hop sound + splash |
| Shotgun | kick z -0.25 | 0.75 | 80 | `[20,60,50]` | H, then M at +80 | exists; add T 180>90/250/.35, crack H 7000/12/.5 |
| Push-ups | kick y -0.03 per rep | 0 | 0 | `12` per rep | M per rep | T 220>150/90/.3 + H 500/60/.15; flex: safe chord, 2 notes |
| Boost | board shot, time 0.45; kick y +0.15 | 0.5 on release, 0.4 on landing | 50 / 40 | `[25]`, landing `25` | H / M | charge T 120>260/120/.2, exists, landing = last-hop |
| Back 5 | kick z +0.1 per step | 0.4 at end | 45 | `10` per step, end `[25,50,15]` | L each, end Warning | one falling saw per step (now fixed 130 spacing), end `land` |
| Swap | board shot, time 0.45 | 0.35 | 50 | `[15,60,20]` at landing | M, M at +60 | exists at full 760 length; two landings 40 apart |
| Social | board shot | 0.3 | 50 | `[15,50,25]` at clink | M, then L at +60 | exists, plus one click per cup 12 to 25 apart (max 6), splash |
| Water round | board shot, time 0.5 | 0 | 0 | `15` | S | 3 drops T 600>900/70/.12, 90 apart |
| Bounce | kick z -0.12 | 0.4 | 40 | `[20,50,12]` | Warning | clonk T 420>300/80/.3 + `oops` |
| Win | win shot, time 0.9 | 0.3 take-off, 0.7 landing | 100 | landing `[30,60,30,60,90]` | H, then Success at +150 | riser H 400>5000/900/.15 in flight; fanfare starts at landing |
| Join / leave | none | 0 | 0 | `15` / `10` | M / L | `add(i)` + body T 240>130 / T 500>250/120/.2 |
| Lobby start | board shot, time 0.8 | 0.4 on last landing | 0 | `12` per landing, max 6 | L, last M | scale note per cup, last = land + chord |

Give Dare, Rule and Swap tiles their own `spark` sound: T 392 + T 587 at 60, 200 long, triangle, .22. Today they sound like a rolled 5.

**Settings to add:** a Haptics switch next to Sound, and rename "Camera shake" to "Less motion" (inverted). `buzz()` checks the haptics switch.

## 5. Camera kick, final stretch, less motion

```js
// kick: under-damped, additive, runs on real dt. k 200, c 17: 8% overshoot, settled in about 340 ms
cam.kv.addScaledVector(cam.k, -200 * h).multiplyScalar(Math.exp(-17 * h)); cam.k.addScaledVector(cam.kv, h);
const kick = (x, y, z) => { if (!calm) cam.kv.add(V(x, y, z).multiplyScalar(30)); };   // 30: peak is close to the value asked for
```
Add `cam.k` to both camera position and look-at so it slides, not tilts. Clamp to 0.35 units.

**Final stretch** (any player on tile 28 or higher, so a 6 can win; adds no blocking time):
- Heartbeat while waiting for the roll: two T 110>70 plus T 220>140 (audible on phones), 120 apart, every 900 ms, at .12. Haptic `[12,110,18]` every second beat, native S then M. Stop at the tap.
- Win tile glow `0.35 + 0.25*sin(2*PI*1.1*t)`. Sun dims 15% over 600 ms. Bulbs chase toward Win.
- Cup shot moves in 6%. The leader shivers: +/-0.012 rad at 9 Hz.
- If the roll lands exactly on Win: stop 80 and trauma 0.4 on the result, taken from its 250 hold.

**Less motion** (`calm`):

| Normal | Calm |
|---|---|
| Shake, kick, push, final-stretch zoom, idle sway, shiver, bulb chase | off |
| Camera travel between shots | 160 ms fade to the new shot, no swoop |
| Boost flip, swap spin, win spin, card spin | no rotation; card face cross-fades in 160 ms |
| Hop | keep (it is information), height x 0.6, squash x 0.5 |
| Hit-stop | keep, max 40 ms |
| Fireworks, flash | no flash, slow confetti only (haptics and sound keep their own switches) |

## 6. Idle life and emotion

Per cup keep `phi = hash(id) * 2*PI` so no two move together, and add springs that run in `world.step` (never on the clock, or the battery saver in `frame()` never kicks in). All in the fixed 1/120 s loop. Targets add up, then clamp.

Spring step: `v += (-(x - target) * k - v * c) * h; x += v * h`.

| Channel | k, c | Frequency, damping | Use |
|---|---|---|---|
| Squash `sq` | 330, 15 | 2.9 Hz, 0.41 | impacts, breathing target |
| Lean `lx, lz` (pivot x/z) | 60, 11 | 1.2 Hz, 0.71 | looking at things; 5% overshoot, settles 375 ms |
| Wobble `wz` (added to lean) | 90, 5 | 1.5 Hz, 0.26 | nudges; `v += 1.2` peaks 0.086 rad (5 deg), `2` peaks 0.143 |
| Mood droop `md` | 40, 5 | 1.0 Hz, 0.40 | slow sad or proud posture |
| Liquid `slx, slz` | 169, 3.1 | 2.1 Hz, 0.12 | replaces the fake `cos(time*13)` |

**Idle, always on**
- Breathing: `sqTarget = 0.012 * sin(2*PI*0.28*t + phi)`. Current player: 0.035 at 0.45 Hz, about 2 px on screen.
- Sway: `lzTarget += 0.018*sin(2*PI*0.17*t + phi) + 0.010*sin(2*PI*0.29*t + 1.7*phi)`.
- Watching: every cup leans `0.10 rad` toward the die while it rolls, then toward the moving cup. Direction `d = normalize(target.xz - cup.xz)`, `lxTarget += 0.10*d.z`, `lzTarget -= 0.10*d.x`. This does the most to make the cups feel alive.
- Waiting: after 6 s with no roll, the current cup hops in place (height 0.18, 260 ms, sv -5), then again every `rand(5, 8)` s. After 20 s it leans toward the Roll button.
- Neighbours: when a cup lands, cups within 1.6 units get `wv += 1.2 / (1 + dist)` away from it, delayed `dist * 40` ms.
- Liquid: each frame, `slv.z += 0.65 * dvx`, `slv.x -= 0.65 * dvz`, where `dv` is the change in cup speed (units/s). A hop start peaks near 0.25 rad. Clamp 0.4. Fades over about 2.5 s.

**Emotions** (pose, impulse, how long; all free, all cancelled by the next move)

| Feeling | When | Recipe |
|---|---|---|
| Proud | rolled 6, reached a new lead | mood +0.06 stretch for 1.5 s, one hop 0.35, half turn back and forth (y 0.3 rad, 2 swings at 3 Hz) |
| Gutted | rolled 1, Back 5 | mood squash -0.12 for 1.2 s (peaks -0.15), lean forward 0.18, breathing at half speed |
| Nervous | landed next to or on Shotgun or Chug | shiver `lz = 0.03*sin(2*PI*14*t)*exp(-4*t)` for 600 ms, squash -0.06 |
| Relieved | Safe | sv +5, then target -0.05 for 500 ms, lean back 0.08 |
| Cheeky | gained places in a swap | two quick tilts of 0.2 rad, 180 ms each, toward the loser |
| Cross | lost places in a swap | turn 0.6 rad away, squash -0.08, one stamp sv -8 at 300 ms |
| Woozy | grows with sips | `w = min(1, sips/20)`, sway adds `0.05*w*sin(2*PI*0.4*t + phi)`, landing wobble x (1 + w); falls 0.15 a turn, water round resets it |
| Excited | someone else within 6 of Win | small hops 0.08, `rand(700, 1400)` ms apart |
| Cheering | anyone wins | hop height `rand(0.3, 0.6)`, 320 ms, start offset `phi/(2*PI)*320`, every 700 ms for 4 s |

Cap at one emotion per cup at a time. With more than 8 cups on screen, halve the lean and skip neighbour nudges.

## 7. Build order and checks

First the clock work (carry, `hold`, skip, substeps, `halt()` reset): it fixes problems 1, 2 and 5 and buys the time budget. Then hop, result pop and landing wait, which show every turn. Then card, drink, watching lean and liquid. Then the special tiles. Last: win, final stretch, emotions, less motion, haptics switch.

Tests worth writing against `mount(root, { manual: true })`, stepping 1/60 s:
- Each action's blocking time is at or under the Block column plus 17 ms, and at or under Today.
- With `rate = 8`, swap, win and lobby start each finish in under 250 ms, and a chug still lasts its full time.
- After `clock.clear()` at any moment of any move, every cup is back on its tile within 500 ms.
- Peak squash at 60 Hz and 120 Hz differs by less than 2%.
- Then try it on a real Android phone and an iPhone. Headless timing says nothing about how it feels.
