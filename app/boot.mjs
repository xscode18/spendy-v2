// The loading screen, shared by the page (app/layout.tsx) and the script that draws the icons and
// launch images (scripts/brand/render.mjs), so an iPhone's launch image and this screen line up exactly.
export const BLUE = '#122257';
const paint = () => `radial-gradient(ellipse 90% 46% at 50% 38%,rgba(255,206,140,.42),rgba(255,170,110,.1) 55%,transparent 75%),radial-gradient(ellipse at 50% 42%,transparent 34%,rgba(8,3,38,.8) 100%),var(--boards) 50% 50%/cover,#2350c8`;

export const bootCss = ({ bg, cup, word }) => `
html{--boards:url("${bg}");background:${BLUE};height:100%;overflow:hidden;overscroll-behavior:none;-webkit-text-size-adjust:100%}
body{margin:0;height:100%;overflow:hidden;overscroll-behavior:none;background:${BLUE};touch-action:manipulation;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
#boot{--u:min(1vw,.52vh);position:fixed;inset:0;z-index:50;overflow:hidden;background:${paint()};color:#f3ead9;font:600 17px/1.4 Barlow,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center;transition:opacity .5s ease-in;user-select:none;-webkit-user-select:none}
#boot.out{opacity:0;pointer-events:none}#boot.gone{display:none}
#boot>*{position:absolute;left:50%;top:50%;margin:0}
#boot .b-cup,#boot .b-word{transform-origin:0 0;transition:transform .5s cubic-bezier(.3,.9,.3,1)}
#boot .b-cup{width:calc(82*var(--u));height:calc(82*var(--u));transform:translateY(var(--by,0px)) scale(var(--bs,1)) translate(-50%,-78%);background:url("${cup}") center/contain no-repeat;filter:drop-shadow(calc(2*var(--u)) calc(4*var(--u)) calc(3*var(--u)) rgba(4,0,30,.7))}
#boot .b-word{width:calc(84*var(--u));height:calc(30*var(--u));transform:translateY(var(--by,0px)) scale(var(--bs,1)) translate(-50%,46%);background:url("${word}") center/contain no-repeat}
#boot .b-say{width:min(30ch,86vw);transform:translate(-50%,0);margin-top:calc(47*var(--u));text-shadow:0 1px 3px rgba(4,0,20,.85)}
#boot .b-bulbs{display:flex;gap:calc(5*var(--u));transform:translateX(-50%);margin-top:calc(47*var(--u) + 48px)}
#boot .b-bulbs i{position:relative;width:11px;height:11px;border-radius:50%;background:radial-gradient(circle at 36% 30%,#c79a5c,#6d3f1c 70%);box-shadow:0 2px 3px rgba(4,0,20,.6)}
#boot .b-bulbs i::after{content:"";position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle at 40% 34%,#fffbe9,#ffd27a 70%);box-shadow:0 0 10px 3px rgba(255,196,96,.75),0 0 26px 9px rgba(255,160,60,.34);animation:b-lit 1.5s cubic-bezier(.5,0,.3,1) infinite both;animation-delay:calc(var(--i)*.15s)}
@keyframes b-lit{0%,72%,100%{opacity:.08}18%,40%{opacity:1}}
#boot.under{z-index:0;pointer-events:none}#boot.under .b-say{display:none}#boot.under .b-bulbs{transform:translate(-50%,var(--bb))}#boot.bare>*{opacity:0}
#boot button{display:none;transform:translateX(-50%);margin-top:calc(47*var(--u) + 68px);min-height:54px;padding:12px 30px;border:0;border-radius:15px;color:#fff4e0;font:700 19px/1.2 Barlow,-apple-system,"Segoe UI",Roboto,sans-serif;background:linear-gradient(rgba(255,255,255,.34),rgba(255,255,255,.05) 20%,transparent 36%),linear-gradient(#d0203a,#b01024);box-shadow:inset 0 0 0 1.5px rgba(60,0,10,.5),0 5px 0 #7d0a18,0 11px 16px rgba(6,2,14,.55);touch-action:manipulation;cursor:pointer}
#boot button:active{transform:translate(-50%,4px);box-shadow:inset 0 0 0 1.5px rgba(60,0,10,.5),0 1px 0 #7d0a18}
#boot button:focus-visible{outline:3px solid #ffd76a;outline-offset:3px}
#boot.failed .b-bulbs{display:none}#boot.failed button{display:block}
#turn{display:none;position:fixed;inset:0;z-index:60;background:${paint()};color:#f3ead9;font:600 22px/1.4 Barlow,-apple-system,"Segoe UI",Roboto,sans-serif;text-shadow:0 1px 3px rgba(4,0,20,.85);place-content:center;justify-items:center;gap:26px;text-align:center}
#turn svg{width:128px;height:128px;overflow:visible;filter:drop-shadow(0 7px 6px rgba(4,0,30,.65));animation:b-turn 2.6s cubic-bezier(.6,0,.2,1.2) infinite}
@keyframes b-turn{0%,18%{transform:rotate(-90deg)}55%,100%{transform:none}}
@media (orientation:landscape) and (min-aspect-ratio:3/2) and (max-height:480px) and (pointer:coarse){html:not(.native) #turn{display:grid}}
@media (prefers-reduced-motion:reduce){#boot .b-bulbs i::after{animation:none;opacity:.8}#turn svg{animation:none}#boot{transition-duration:.15s}#boot .b-cup,#boot .b-word{transition:none}}
`.replace(/\n/g, '');

// The lobby opens before the table behind it is finished. This screen then stays up behind it, with the cup and the name moved
// into the part the lobby leaves free: `top` and `bottom` are what it covers, in pixels.
/** @param {HTMLElement | null} el @param {number} top @param {number} bottom */
export function stepBack(el, top, bottom) {
  if (!el) return; const w = innerWidth, h = innerHeight, u = Math.min(w / 100, h * 0.0052), free = h - top - bottom - 34, s = Math.min(1, free / (112 * u)), set = (/** @type {string} */ k, /** @type {string | number} */ v) => el.style.setProperty(k, String(v));
  set('--bs', s.toFixed(3)); set('--by', `${Math.round(top + free / 2 - h / 2 + 10 * u * s)}px`); set('--bb', `${Math.round(h / 2 - bottom - 26 - 47 * u - 48)}px`); el.classList.add('under'); el.classList.toggle('bare', s < 0.35 || w > h * 1.2);
}

// Runs before anything else loads. It says where the art lives, owns up to a slow or broken download, and
// stops the pinch and double tap zoom that iPhones allow whatever the viewport says.
export const bootJs = ({ assets }) => `(function(w,d){w.SENDY_ASSETS=${JSON.stringify(assets)};
var b=function(){return d.getElementById('boot')},say=function(t){var e=b(),p=e&&!e.classList.contains('out')&&e.querySelector('.b-say:not(.b-lost)');if(p)p.textContent=t};
w.sendyFail=function(){var e=b();if(!e||e.classList.contains('out')||e.querySelector('.b-lost'))return;e.classList.remove('under','bare');e.classList.add('failed');say(navigator.onLine===false?'You are offline, and this phone has not finished saving Sendy yet.':'Sendy did not finish loading. Check the connection and try again.')};
w.addEventListener('error',function(e){var t=e.target;if(t&&t.tagName==='SCRIPT')w.sendyFail()},true);
setTimeout(function(){if(b()&&!b().classList.contains('failed'))say('Still setting the table. The first time takes the longest.')},9000);
d.addEventListener('click',function(e){if(e.target&&e.target.id==='boot-again')location.reload()});
['gesturestart','gesturechange'].forEach(function(n){d.addEventListener(n,function(e){e.preventDefault()},{passive:false})});
d.addEventListener('dblclick',function(e){e.preventDefault()});
d.addEventListener('contextmenu',function(e){if(!/^(INPUT|TEXTAREA)$/.test(e.target.tagName))e.preventDefault()});
})(window,document)`.replace(/\n/g, '');

export const bootHtml = '<div class="b-cup"></div><div class="b-word" role="img" aria-label="Sendy"></div><p class="b-say" role="status">Setting the table</p><div class="b-bulbs" aria-hidden="true"><i style="--i:0"></i><i style="--i:1"></i><i style="--i:2"></i><i style="--i:3"></i><i style="--i:4"></i></div><button type="button" id="boot-again">Try again</button><noscript><style>#boot .b-say,#boot .b-bulbs{display:none}#boot .b-no{width:80vw;transform:translateX(-50%);margin-top:calc(47*var(--u))}</style><p class="b-no">Sendy needs JavaScript. Turn it on in your browser settings, then reload.</p></noscript>';

// iPhone and iPad portrait screens: [width, height, pixel ratio] in CSS pixels. iOS only uses an exact match.
export const SCREENS = [[440, 956, 3], [420, 912, 3], [402, 874, 3], [430, 932, 3], [393, 852, 3], [428, 926, 3], [390, 844, 3], [375, 812, 3], [414, 896, 3], [414, 896, 2], [414, 736, 3], [375, 667, 2], [320, 568, 2], [744, 1133, 2], [768, 1024, 2], [810, 1080, 2], [820, 1180, 2], [834, 1194, 2], [834, 1210, 2], [1024, 1366, 2], [1032, 1376, 2]];
/** @param {number[]} s */
export const splashFile = (s) => `splash/${s[0] * s[2]}x${s[1] * s[2]}.jpg`;
