import { initEroomMeter, markStep, setCalm } from '../shared/eroom-meter';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const scrolly = $('scrolly');
const canvas = $<HTMLCanvasElement>('monolith');
const cue = $('cue');
const dial = $<HTMLInputElement>('dial');
const dialOut = $('dial-out');
const sndBtn = $<HTMLButtonElement>('snd');
const acts = Array.from(document.querySelectorAll<HTMLElement>('.act')).map(el => ({
  el,
  a: +(el.dataset.a ?? 0),
  b: +(el.dataset.b ?? 1),
  stay: el.dataset.stay === '1',
}));
const railBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('#rail button'));
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

/* ---------- Moteur 3D WebGL Natif : SDF Raymarching Studio (Titane brossé & Verre noir) ---------- */
const VS = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uTime;
uniform float uScroll;
uniform float uHeat;
uniform vec2 uRot;

mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float sdTorus(vec3 p,vec2 t){return length(vec2(length(p.xz)-t.x,p.y))-t.y;}

float coreDisp(vec3 p){
  float t=uTime*(0.7+uHeat*1.5);
  float w=sin(p.x*4.8+t)*sin(p.y*4.8-t*0.8)*sin(p.z*4.8+t*0.6);
  float w2=sin(p.x*10.5-t*1.6)*cos(p.y*10.5+t*1.2);
  float breathe=sin(p.y*2.4+uTime*0.9)*0.016*(1.0-uHeat);
  return (w*0.145+w2*0.042)*uHeat+breathe;
}

vec2 map(vec3 p){
  float open=smoothstep(0.45,0.82,uScroll);
  float calm=smoothstep(0.80,0.98,uScroll);
  float rad=mix(1.02,0.68,open)-calm*0.14+uHeat*0.08;
  float disp=coreDisp(p);
  float dCore=length(p)-rad+disp;
  vec2 res=vec2(dCore,0.0);

  float ringVis=smoothstep(0.16,0.34,uScroll);
  if(ringVis>0.01 && length(p)<2.55){
    float align=calm*(1.0-uHeat*0.7);
    float spin=uTime*(0.28+uHeat*0.95)*(1.0-align*0.75);
    float thick=mix(0.002,0.022,ringVis);

    vec3 q1=p;
    q1.xy*=rot(mix(0.65+sin(spin)*0.35,0.22,align));
    q1.yz*=rot(mix(0.55+spin*0.4,0.0,align));
    float r1=sdTorus(q1,vec2(mix(1.22,1.26,open),thick));

    vec3 q2=p;
    q2.xy*=rot(mix(-0.85-cos(spin*0.8)*0.4,0.22,align));
    q2.xz*=rot(mix(0.9-spin*0.55,0.0,align));
    float r2=sdTorus(q2,vec2(mix(1.48,1.54,open),thick*0.85));

    vec3 q3=p;
    q3.yz*=rot(mix(1.1+spin*0.35,0.22,align));
    q3.xy*=rot(mix(0.35-spin*0.4,0.0,align));
    float r3=sdTorus(q3,vec2(mix(1.74,1.82,open),thick*0.72));

    float dR=min(r1,min(r2,r3));
    if(dR<res.x) res=vec2(dR,1.0);
  }
  return res;
}

vec3 calcNormal(vec3 p){
  vec2 e=vec2(0.0018,-0.0018);
  return normalize(
    e.xyy*map(p+e.xyy).x+e.yyx*map(p+e.yyx).x+
    e.yxy*map(p+e.yxy).x+e.xxx*map(p+e.xxx).x
  );
}

void main(){
  vec2 uv=(gl_FragCoord.xy-0.5*uRes)/min(uRes.x,uRes.y);
  float dive=sin(smoothstep(0.18,0.52,uScroll)*3.14159)*0.55;
  vec3 ro=vec3(0.0,0.0,4.15-dive);
  vec3 rd=normalize(vec3(uv,-1.65));

  // Rotation interactive (glisser + parallaxe souris + dérive calme)
  float rx=uRot.x;
  float ry=uRot.y;
  ro.yz*=rot(rx); rd.yz*=rot(rx);
  ro.xz*=rot(ry); rd.xz*=rot(ry);

  // Halo atmosphérique ultra-subtil dans le noir pur
  float bgR=length(uv);
  vec3 silver=vec3(0.875,0.906,0.933);
  vec3 copper=vec3(0.910,0.514,0.290);
  vec3 tint=mix(silver,copper,uHeat);
  vec3 col=tint*exp(-bgR*3.4)*(0.065+uHeat*0.095);

  // Test rapide de sphère englobante (zéro coût sur les pixels de fond)
  float b=dot(ro,rd);
  float c=dot(ro,ro)-5.76;
  float h=b*b-c;
  if(h>0.0){
    float t=max(0.0,-b-sqrt(h));
    float tMax=-b+sqrt(h);
    float mat=-1.0;
    for(int i=0;i<54;i++){
      vec3 p=ro+rd*t;
      vec2 d=map(p);
      if(d.x<0.0016){mat=d.y;break;}
      t+=d.x*0.86;
      if(t>tMax) break;
    }

    if(mat>-0.5){
      vec3 p=ro+rd*t;
      vec3 n=calcNormal(p);
      vec3 v=-rd;
      float ndv=max(dot(n,v),0.0);
      float fres=pow(1.0-ndv,3.2);

      // Éclairage studio 3 points
      vec3 lKey=normalize(vec3(-0.65,0.82,0.85));
      vec3 lFill=normalize(vec3(0.85,-0.45,0.40));
      vec3 lRim=normalize(vec3(0.15,0.75,-0.85));
      float dKey=max(dot(n,lKey),0.0);
      float dFill=max(dot(n,lFill),0.0);
      float dRim=max(dot(n,lRim),0.0);
      float specKey=pow(max(dot(n,normalize(lKey+v)),0.0),56.0);
      float specFill=pow(max(dot(n,normalize(lFill+v)),0.0),24.0);

      if(mat<0.5){
        // Monolithe : titane noir brossé + fissures cuivre incandescentes si uHeat > 0
        float brush=0.92+0.08*sin(p.y*64.0);
        vec3 base=vec3(0.045,0.048,0.056)*brush;
        vec3 lit=base*(0.35+dKey*1.35+dFill*0.35);
        lit+=mix(silver,vec3(1.0,0.86,0.76),uHeat)*specKey*0.95;
        lit+=silver*specFill*0.18;
        lit+=tint*fres*(0.62+dRim*0.55);
        float disp=coreDisp(p);
        float fissure=smoothstep(0.015,-0.12,disp)*uHeat;
        lit+=copper*fissure*2.35;
        col=lit;
      } else {
        // Anneaux : titane brossé clair
        vec3 base=mix(vec3(0.26,0.28,0.31),vec3(0.38,0.22,0.14),uHeat*0.65);
        vec3 lit=base*(0.4+dKey*1.2+dFill*0.45);
        lit+=mix(silver,vec3(1.0,0.8,0.65),uHeat)*specKey*1.15;
        lit+=tint*fres*0.85;
        col=lit;
      }
      // Fondu atmosphérique doux sur les bords lointains
      col=mix(col,vec3(0.0),smoothstep(4.2,6.4,t)*0.45);
    }
  }

  // Tone mapping filmique doux + gamma
  col=col/(col+vec3(0.68));
  col=pow(max(col,0.0),vec3(0.4545));
  gl_FragColor=vec4(col,1.0);
}
`;

interface Renderer {
  resize(w: number, h: number): void;
  draw(time: number, scroll: number, heat: number, rx: number, ry: number): void;
}

function createWebGL(el: HTMLCanvasElement): Renderer | null {
  let gl: WebGLRenderingContext | null = null;
  try {
    gl = el.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  } catch { return null; }
  if (!gl) return null;

  const compile = (type: number, src: string) => {
    const sh = gl!.createShader(type);
    if (!sh) return null;
    gl!.shaderSource(sh, src);
    gl!.compileShader(sh);
    if (!gl!.getShaderParameter(sh, gl!.COMPILE_STATUS)) {
      gl!.deleteShader(sh);
      return null;
    }
    return sh;
  };

  const vs = compile(gl.VERTEX_SHADER, VS);
  const fs = compile(gl.FRAGMENT_SHADER, FS);
  if (!vs || !fs) return null;

  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }

  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'a');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(prog, 'uRes');
  const uTime = gl.getUniformLocation(prog, 'uTime');
  const uScroll = gl.getUniformLocation(prog, 'uScroll');
  const uHeat = gl.getUniformLocation(prog, 'uHeat');
  const uRot = gl.getUniformLocation(prog, 'uRot');

  let pw = 1, ph = 1;
  return {
    resize(w, h) {
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      pw = Math.max(1, Math.round(w * dpr));
      ph = Math.max(1, Math.round(h * dpr));
      el.width = pw;
      el.height = ph;
      gl!.viewport(0, 0, pw, ph);
    },
    draw(time, scroll, heat, rx, ry) {
      gl!.uniform2f(uRes, pw, ph);
      gl!.uniform1f(uTime, time);
      gl!.uniform1f(uScroll, scroll);
      gl!.uniform1f(uHeat, heat);
      gl!.uniform2f(uRot, rx, ry);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    },
  };
}

/* ---------- Fallback Canvas 2D haute précision si WebGL indisponible ---------- */
function createFallback2D(oldCanvas: HTMLCanvasElement): Renderer {
  // Remplace le canvas pour obtenir un contexte 2D propre même après échec WebGL
  const el = oldCanvas.cloneNode(false) as HTMLCanvasElement;
  oldCanvas.replaceWith(el);
  const ctx = el.getContext('2d')!;
  let W = 1, H = 1;

  return {
    resize(w, h) {
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      W = Math.max(1, w);
      H = Math.max(1, h);
      el.width = Math.round(W * dpr);
      el.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    },
    draw(time, scroll, heat, rx, ry) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      const cx = W * 0.5, cy = H * 0.5;
      const baseR = Math.min(W, H) * 0.24;
      const open = smoothstep(0.45, 0.82, scroll);
      const calm = smoothstep(0.80, 0.98, scroll);
      const r = baseR * (1.02 - open * 0.34 - calm * 0.14 + heat * 0.08);
      const rgb = heat > 0.01
        ? `${Math.round(223 + 9 * heat)},${Math.round(231 - 100 * heat)},${Math.round(238 - 164 * heat)}`
        : '223,231,238';

      // Halo ambiant
      const halo = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, baseR * 2.4);
      halo.addColorStop(0, `rgba(${rgb},${0.16 + heat * 0.16})`);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, W, H);

      // Sphère monolithique titane noir
      const sx = cx - r * 0.32 + Math.sin(ry) * r * 0.18;
      const sy = cy - r * 0.36 + Math.sin(rx) * r * 0.18;
      const grad = ctx.createRadialGradient(sx, sy, r * 0.08, cx, cy, r);
      grad.addColorStop(0, heat > 0.3 ? '#4c3429' : '#3a3e46');
      grad.addColorStop(0.55, '#111216');
      grad.addColorStop(1, '#020203');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      // Rim Fresnel
      ctx.strokeStyle = `rgba(${rgb},${0.52 + heat * 0.3})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      // Anneaux titane concentriques
      const ringVis = smoothstep(0.16, 0.34, scroll);
      if (ringVis > 0.01) {
        const align = calm * (1 - heat * 0.7);
        for (let i = 0; i < 3; i++) {
          const rad = baseR * (1.25 + i * 0.28);
          const tilt = (1 - align) * (0.55 + i * 0.42) + align * 0.14;
          const rotA = (1 - align) * (ry * 0.5 + time * (0.25 + i * 0.15) * (1 + heat) + i * 1.1) + align * 0.18;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(rotA);
          ctx.scale(1, Math.max(0.22, Math.abs(Math.cos(tilt + rx * 0.35))));
          ctx.strokeStyle = `rgba(${rgb},${ringVis * (0.55 - i * 0.12)})`;
          ctx.lineWidth = 2.2 - i * 0.4;
          ctx.beginPath();
          ctx.arc(0, 0, rad, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }
    },
  };
}

const renderer = createWebGL(canvas) ?? createFallback2D(canvas);
const activeCanvas = $<HTMLCanvasElement>('monolith');

/* ---------- Scrollytelling + Inertie + Son synthétique Web Audio ---------- */
let targetScroll = 0, curScroll = 0;
let manualHeat: number | null = null;
let curHeat = 0;
let rotX = 0.18, rotY = 0, velX = 0, velY = 0, parX = 0, parY = 0;
let drag = false, px = 0, py = 0;
let calmSaved = false;
let stageVisible = true;
let audio: AudioContext | null = null;

function playTone(freq: number, dur = 0.45, vol = 0.035) {
  if (!audio) return;
  const o = audio.createOscillator(), g = audio.createGain(), now = audio.currentTime;
  o.type = 'sine';
  o.frequency.setValueAtTime(freq, now);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(vol, now + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  o.connect(g).connect(audio.destination);
  o.start(now);
  o.stop(now + dur + 0.04);
}

sndBtn.onclick = () => {
  if (audio) {
    void audio.close();
    audio = null;
  } else {
    audio = new AudioContext();
    [220, 330, 440].forEach((f, i) => setTimeout(() => playTone(f, 0.7, 0.03), i * 85));
  }
  sndBtn.setAttribute('aria-pressed', String(!!audio));
  sndBtn.textContent = audio ? 'Son : actif' : 'Son : coupé';
};

function scrollHeat(s: number): number {
  return smoothstep(0.18, 0.34, s) * (1 - smoothstep(0.46, 0.84, s));
}

function measureScroll() {
  const rect = scrolly.getBoundingClientRect();
  const span = Math.max(1, scrolly.offsetHeight - window.innerHeight);
  targetScroll = clamp(-rect.top / span, 0, 1);
  if (targetScroll < 0.76) manualHeat = null;
}

function updateActs(s: number) {
  cue.style.opacity = String(clamp(1 - s * 10, 0, 1));
  const railIdx = s < 0.21 ? 0 : s < 0.48 ? 1 : s < 0.80 ? 2 : 3;
  railBtns.forEach((b, i) => b.setAttribute('aria-current', String(i === railIdx)));

  for (const act of acts) {
    const fadeIn = act.a === 0 ? 1 : smoothstep(act.a + 0.004, act.a + 0.03, s);
    const fadeOut = act.stay ? 1 : 1 - smoothstep(act.b - 0.03, act.b - 0.004, s);
    const op = clamp(fadeIn * fadeOut, 0, 1);
    const shift = reduced ? 0 : (1 - fadeIn) * 26 - (1 - fadeOut) * 18;
    act.el.style.opacity = op.toFixed(3);
    act.el.style.transform = `translate3d(0,${shift.toFixed(1)}px,0)`;
    act.el.classList.toggle('live', act.stay && op > 0.5);
  }

  if (s > 0.80 && !calmSaved && (manualHeat === null || manualHeat < 0.15)) {
    calmSaved = true;
    setCalm(true);
    markStep('hall');
  }
}

dial.addEventListener('input', () => {
  const v = +dial.value;
  manualHeat = v / 100;
  dialOut.textContent = v < 12 ? `Calme · ${v} %` : v > 70 ? `Surcharge · ${v} %` : `Transition · ${v} %`;
  setCalm(v < 15);
  if (v < 15) markStep('hall');
  playTone(170 + manualHeat * 460, 0.14, 0.02);
});

function jumpTo(p: number) {
  const span = Math.max(1, scrolly.offsetHeight - window.innerHeight);
  const top = scrolly.offsetTop + p * span;
  window.scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' });
}
railBtns.forEach(b => { b.onclick = () => jumpTo(+(b.dataset.p ?? 0)); });
document.querySelectorAll<HTMLElement>('[data-jump]').forEach(b => {
  b.onclick = () => jumpTo(+(b.dataset.jump ?? 0));
});

/* ---------- Interactions pointeur (glisser + parallaxe douce) ---------- */
activeCanvas.addEventListener('pointerdown', e => {
  drag = true; px = e.clientX; py = e.clientY;
  activeCanvas.setPointerCapture(e.pointerId);
});
activeCanvas.addEventListener('pointermove', e => {
  const r = activeCanvas.getBoundingClientRect();
  parY = ((e.clientX - r.left) / r.width - 0.5) * 0.45;
  parX = ((e.clientY - r.top) / r.height - 0.5) * 0.35;
  if (!drag) return;
  const dx = e.clientX - px, dy = e.clientY - py;
  px = e.clientX; py = e.clientY;
  velY = dx * 0.008; velX = dy * 0.008;
  rotY += velY; rotX = clamp(rotX + velX, -1.1, 1.1);
});
activeCanvas.addEventListener('pointerup', () => { drag = false; });
activeCanvas.addEventListener('pointercancel', () => { drag = false; });

function syncSize() {
  const b = activeCanvas.getBoundingClientRect();
  renderer.resize(b.width || window.innerWidth, b.height || window.innerHeight);
}
new ResizeObserver(syncSize).observe(activeCanvas);
new IntersectionObserver(([e]) => { stageVisible = e.isIntersecting; }).observe(scrolly);
window.addEventListener('scroll', measureScroll, { passive: true });

/* ---------- Premier rendu immédiat à t = 0 + boucle 60 FPS ---------- */
initEroomMeter(16 * 1024);
syncSize();
measureScroll();
curScroll = targetScroll;
curHeat = scrollHeat(curScroll);
updateActs(curScroll);
renderer.draw(0, curScroll, curHeat, rotX, rotY);

let last = performance.now();
let tSec = 0;
function loop(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (stageVisible && !document.hidden) {
    const k = reduced ? 0.35 : 0.095;
    curScroll += (targetScroll - curScroll) * k;
    const goalHeat = manualHeat !== null ? manualHeat : scrollHeat(curScroll);
    curHeat += (goalHeat - curHeat) * 0.08;

    if (!drag) {
      rotY += velY + (reduced ? 0.06 : 0.18 + curHeat * 0.45) * dt;
      rotX += velX + (0.18 - rotX) * 0.02;
      velX *= 0.93; velY *= 0.93;
    }
    tSec += dt * (reduced ? 0.25 : 1);
    updateActs(curScroll);
    renderer.draw(tSec, curScroll, curHeat, rotX + parX, rotY + parY + curScroll * 2.4);
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
