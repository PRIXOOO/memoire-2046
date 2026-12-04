import { initEroomMeter, markStep, readStory, saveStory, setCalm, type ChoiceVal, type StoryState } from '../shared/eroom-meter';
import { HallAudio } from './audio';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const scrolly = $('scrolly');
const canvas = $<HTMLCanvasElement>('monolith');
const wmYear = $('wm-year');
const cue = $('cue');
const epilogueEl = $('epilogue');
const sndBtn = $<HTMLButtonElement>('snd');
const acts = Array.from(document.querySelectorAll<HTMLElement>('.act')).map(el => ({
  el,
  a: +(el.dataset.a ?? 0),
  b: +(el.dataset.b ?? 1),
  stay: el.dataset.stay === '1',
  interactive: el.dataset.interactive === '1',
}));
const railBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('#rail button'));
const pickBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.pick'));
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const reduced = motion.matches;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

/* ---------- Moteur 3D WebGL Natif : Morphing continu en 5 formes symboliques ---------- */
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
uniform vec2 uRot;
uniform vec2 uPulse; // x: intensite 0..1, y: -1 cuivre / +1 emeraude-argent

mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float sdTorus(vec3 p,vec2 t){return length(vec2(length(p.xz)-t.x,p.y))-t.y;}
float sdRoundBox(vec3 p,vec3 b,float r){vec3 q=abs(p)-b;return length(max(q,0.0))+min(max(q.x,max(q.y,q.z)),0.0)-r;}
float sdCapsule(vec3 p,vec3 a,vec3 b,float r){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.0,1.0);return length(pa-ba*h)-r;}
float smin(float a,float b,float k){float h=clamp(0.5+0.5*(b-a)/k,0.0,1.0);return mix(b,a,h)-k*h*(1.0-h);}

float crackField(vec3 p){
  float t=uTime*1.55;
  float w=sin(p.x*5.2+t)*sin(p.y*5.2-t*0.8)*sin(p.z*5.2+t*0.6);
  float w2=sin(p.x*11.0-t*1.7)*cos(p.y*11.0+t*1.1);
  return w*0.14+w2*0.045;
}

vec2 map(vec3 p){
  // Poids continus entre les 5 formes (2006 -> 2026 -> 2034 -> 2036 -> 2046)
  float t01=smoothstep(0.16,0.26,uScroll);
  float t12=smoothstep(0.38,0.48,uScroll);
  float t23=smoothstep(0.60,0.70,uScroll);
  float t34=smoothstep(0.80,0.90,uScroll);

  float d=10.0;
  float mat=0.0;

  // 1) 2006 : Anneau fin en titane argente
  if(t01<0.999){
    vec3 q=p;
    q.yz*=rot(0.38+sin(uTime*0.5)*0.12);
    q.xy*=rot(0.18);
    d=sdTorus(q,vec2(1.06,0.072));
  }

  // 2) 2026 : Monolithe cubique arrondi (boite noire IA)
  if(t01>0.001 && t12<0.999){
    float d1=sdRoundBox(p,vec3(0.66,0.88,0.66),0.14);
    d=t01<0.999 ? mix(d,d1,t01) : d1;
  }

  // 3) 2034 : Monolithe tordu et fracture + eclats orbitaux rapides
  float hotW=t12*(1.0-t23);
  if(t12>0.001 && t23<0.999){
    vec3 q=p;
    q.xz*=rot(p.y*1.25*sin(uTime*0.85));
    float d2=sdRoundBox(q,vec3(0.62,0.86,0.62),0.10)+crackField(q)*hotW;
    d=t12<0.999 ? mix(d,d2,t12) : d2;
  }

  // 4) 2036 : Capsule organique corallienne (Corail-Pulse)
  if(t23>0.001 && t34<0.999){
    float body=sdCapsule(p,vec3(0.0,-0.56,0.0),vec3(0.0,0.56,0.0),0.34);
    float b1=sdCapsule(p,vec3(0.0,0.18,0.0),vec3(0.56,0.64,0.22),0.11);
    float b2=sdCapsule(p,vec3(0.0,0.08,0.0),vec3(-0.54,0.58,-0.25),0.10);
    float b3=sdCapsule(p,vec3(0.0,-0.12,0.0),vec3(0.18,0.34,-0.58),0.095);
    float coral=smin(body,min(b1,min(b2,b3)),0.22);
    vec3 qr=p; qr.yz*=rot(0.25);
    float ring=sdTorus(qr,vec2(0.76,0.032));
    float d3=min(coral,ring);
    d=t23<0.999 ? mix(d,d3,t23) : d3;
  }

  // 5) 2046 : Deux anneaux face a face avec du VIDE au centre (sans serveur)
  if(t34>0.001){
    float sway=sin(uTime*0.75)*0.24;
    vec3 pa=p-vec3(-0.78,0.0,0.0);
    pa.xy*=rot(1.5708);
    pa.xz*=rot(0.3+sway);
    float ra=sdTorus(pa,vec2(0.62,0.056));

    vec3 pb=p-vec3(0.78,0.0,0.0);
    pb.xy*=rot(1.5708);
    pb.xz*=rot(-0.3-sway);
    float rb=sdTorus(pb,vec2(0.62,0.056));

    float d4=min(ra,rb);
    d=t34<0.999 ? mix(d,d4,t34) : d4;
  }

  // Eclats orbitaux rapides pendant 2034 (surchauffe)
  if(hotW>0.04 && length(p)<2.5){
    float sh=10.0;
    for(int k=0;k<4;k++){
      float fk=float(k);
      float ang=uTime*(1.4+fk*0.35)+fk*1.5708;
      vec3 o=vec3(cos(ang)*1.42,sin(ang*1.3+fk)*0.68,sin(ang)*1.42);
      vec3 sp=p-o;
      sp.xy*=rot(uTime*1.8+fk);
      sh=min(sh,sdRoundBox(sp,vec3(0.11,0.06,0.09)*hotW,0.02));
    }
    if(sh<d){d=sh;mat=1.0;}
  }

  return vec2(d,mat);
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
  float w26=smoothstep(0.16,0.28,uScroll)*(1.0-smoothstep(0.38,0.48,uScroll));
  float w34=smoothstep(0.38,0.48,uScroll)*(1.0-smoothstep(0.60,0.70,uScroll));
  float w36=smoothstep(0.60,0.70,uScroll)*(1.0-smoothstep(0.80,0.90,uScroll));
  float w46=smoothstep(0.80,0.90,uScroll);

  float dive=w34*0.58;
  vec3 ro=vec3(0.0,0.0,4.2-dive);
  vec3 rd=normalize(vec3(uv,-1.68));
  ro.yz*=rot(uRot.x); rd.yz*=rot(uRot.x);
  ro.xz*=rot(uRot.y); rd.xz*=rot(uRot.y);

  vec3 silver=vec3(0.875,0.906,0.933);
  vec3 copper=vec3(0.910,0.514,0.290);
  vec3 emerald=vec3(0.188,0.820,0.345);
  vec3 pulseTint=uPulse.y<0.0 ? copper : mix(silver,emerald,0.55);

  float heat=clamp(w34+max(0.0,-uPulse.y)*uPulse.x*0.9,0.0,1.0);
  vec3 accent=mix(silver,copper,heat);
  accent=mix(accent,emerald,w36*0.48+max(0.0,uPulse.y)*uPulse.x*0.5);

  // Halo atmospherique + impulsion radiale lors d'un micro-choix
  float bgR=length(uv);
  vec3 col=accent*exp(-bgR*3.2)*(0.06+heat*0.1+w36*0.04);
  if(uPulse.x>0.01){
    float ring=exp(-abs(bgR-(1.0-uPulse.x)*1.15)*16.0)*uPulse.x;
    col+=pulseTint*ring*0.45;
  }

  // Onde subtile entre les deux anneaux a 2046 (vide au centre)
  if(w46>0.05){
    float wave=exp(-abs(uv.y)*18.0)*smoothstep(0.34,0.0,abs(uv.x))*0.5*(0.5+0.5*sin(abs(uv.x)*28.0-uTime*3.6));
    col+=silver*wave*w46*0.22;
  }

  float b=dot(ro,rd);
  float c=dot(ro,ro)-6.25;
  float h=b*b-c;
  if(h>0.0){
    float t=max(0.0,-b-sqrt(h));
    float tMax=-b+sqrt(h);
    float mat=-1.0;
    for(int i=0;i<56;i++){
      vec3 p=ro+rd*t;
      vec2 res=map(p);
      if(res.x<0.0018){mat=res.y;break;}
      t+=res.x*0.84;
      if(t>tMax) break;
    }

    if(mat>-0.5){
      vec3 p=ro+rd*t;
      vec3 n=calcNormal(p);
      vec3 v=-rd;
      float ndv=max(dot(n,v),0.0);
      float fres=pow(1.0-ndv,3.1);

      vec3 lKey=normalize(vec3(-0.65,0.82,0.85));
      vec3 lFill=normalize(vec3(0.85,-0.45,0.40));
      vec3 lRim=normalize(vec3(0.15,0.75,-0.85));
      float dKey=max(dot(n,lKey),0.0);
      float dFill=max(dot(n,lFill),0.0);
      float dRim=max(dot(n,lRim),0.0);
      float specKey=pow(max(dot(n,normalize(lKey+v)),0.0),56.0);
      float specFill=pow(max(dot(n,normalize(lFill+v)),0.0),24.0);

      // Titane plus clair sur les anneaux (2006 / 2046), obsidienne profonde sur 2026 / 2034
      float metalLight=clamp(1.0-w26*0.78-w34*0.8-w36*0.45,0.18,0.95);
      float brush=0.93+0.07*sin(p.y*60.0);
      vec3 base=mix(vec3(0.045,0.048,0.056),vec3(0.27,0.29,0.33),metalLight)*brush;
      if(mat>0.5) base=vec3(0.32,0.18,0.12);

      vec3 lit=base*(0.38+dKey*1.3+dFill*0.38);
      lit+=mix(silver,vec3(1.0,0.85,0.74),heat)*specKey*(0.9+metalLight*0.3);
      lit+=silver*specFill*0.18;
      lit+=accent*fres*(0.65+dRim*0.5);

      // 2026 : pulsations lumineuses regulieres de serveur sur la boite noire
      if(w26>0.02){
        float scan=pow(0.5+0.5*sin(p.y*16.0-uTime*3.0),10.0)*w26;
        lit+=silver*scan*0.42;
      }

      // 2034 : fissures cuivre incandescentes
      if(w34>0.02){
        float fis=smoothstep(0.02,-0.12,crackField(p))*w34;
        lit+=copper*fis*2.55;
      }

      // 2036 : pulsation douce argente/emeraude sur Corail-Pulse
      if(w36>0.02){
        float bio=0.5+0.5*sin(uTime*2.1-length(p)*4.0);
        lit+=emerald*fres*bio*w36*0.55;
      }

      // Flash subtil de choix utilisateur
      if(uPulse.x>0.01){
        lit+=pulseTint*fres*uPulse.x*1.2;
      }

      col=mix(lit,vec3(0.0),smoothstep(4.4,6.6,t)*0.42);
    }
  }

  col=col/(col+vec3(0.68));
  col=pow(max(col,0.0),vec3(0.4545));
  gl_FragColor=vec4(col,1.0);
}
`;

interface Renderer {
  resize(w: number, h: number): void;
  draw(time: number, scroll: number, rx: number, ry: number, pulseI: number, pulsePol: number): void;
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
  const uRot = gl.getUniformLocation(prog, 'uRot');
  const uPulse = gl.getUniformLocation(prog, 'uPulse');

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
    draw(time, scroll, rx, ry, pulseI, pulsePol) {
      gl!.uniform2f(uRes, pw, ph);
      gl!.uniform1f(uTime, time);
      gl!.uniform1f(uScroll, scroll);
      gl!.uniform2f(uRot, rx, ry);
      gl!.uniform2f(uPulse, pulseI, pulsePol);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    },
  };
}

/* ---------- Fallback Canvas 2D haute précision : les 5 silhouettes symboliques ---------- */
function createFallback2D(oldCanvas: HTMLCanvasElement): Renderer {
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
    draw(time, scroll, rx, ry, pulseI, pulsePol) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      const cx = W * 0.5, cy = H * 0.5;
      const R = Math.min(W, H) * 0.24;
      const stage = scroll < 0.20 ? 0 : scroll < 0.42 ? 1 : scroll < 0.64 ? 2 : scroll < 0.84 ? 3 : 4;
      const rgb = stage === 2 ? '232,131,74' : stage === 3 ? '48,209,88' : '223,231,238';

      const halo = ctx.createRadialGradient(cx, cy, R * 0.15, cx, cy, R * 2.2);
      halo.addColorStop(0, `rgba(${rgb},${stage === 2 ? 0.24 : 0.14})`);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, W, H);

      if (pulseI > 0.02) {
        ctx.strokeStyle = `rgba(${pulsePol < 0 ? '232,131,74' : '48,209,88'},${(pulseI * 0.65).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, R * (0.4 + (1 - pulseI) * 2.1), 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(cx, cy);
      if (stage === 0) {
        // 2006 : anneau fin titane
        ctx.rotate(ry * 0.2);
        ctx.scale(1, 0.58 + Math.sin(time * 0.6) * 0.06);
        ctx.strokeStyle = 'rgba(223,231,238,0.88)';
        ctx.lineWidth = Math.max(8, R * 0.12);
        ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.stroke();
      } else if (stage === 1 || stage === 2) {
        // 2026 : boîte noire / 2034 : fracture cuivre + éclats
        const w = R * 1.15, h = R * 1.5;
        ctx.rotate(stage === 2 ? Math.sin(time * 1.3) * 0.12 + ry * 0.12 : ry * 0.08);
        ctx.fillStyle = '#0e0f14';
        ctx.strokeStyle = stage === 2 ? '#e8834a' : 'rgba(223,231,238,0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 20); ctx.fill(); ctx.stroke();
        const py = ((time * 50) % h) - h / 2;
        ctx.strokeStyle = stage === 2 ? 'rgba(232,131,74,0.85)' : 'rgba(223,231,238,0.35)';
        ctx.beginPath(); ctx.moveTo(-w * 0.42, py); ctx.lineTo(w * 0.42, py); ctx.stroke();
        if (stage === 2) {
          for (let k = 0; k < 4; k++) {
            const a = time * (1.4 + k * 0.3) + k * 1.57;
            ctx.fillStyle = '#e8834a';
            ctx.fillRect(Math.cos(a) * R * 1.35 - 7, Math.sin(a * 1.3) * R * 0.7 - 4, 14, 8);
          }
        }
      } else if (stage === 3) {
        // 2036 : capsule organique Corail-Pulse
        ctx.strokeStyle = 'rgba(48,209,88,0.7)';
        ctx.fillStyle = '#111618';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(-R * 0.38, -R * 0.85, R * 0.76, R * 1.7, R * 0.38); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(223,231,238,0.6)';
        ctx.beginPath(); ctx.ellipse(0, 0, R * 0.9, R * 0.28, rx * 0.3, 0, Math.PI * 2); ctx.stroke();
      } else {
        // 2046 : deux anneaux face à face avec du vide au centre
        ctx.strokeStyle = 'rgba(223,231,238,0.85)';
        ctx.lineWidth = Math.max(6, R * 0.08);
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.ellipse(s * R * 0.88, 0, R * 0.36, R * 0.68, s * Math.sin(time * 0.7) * 0.14, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
    },
  };
}

const renderer = createWebGL(canvas) ?? createFallback2D(canvas);
const activeCanvas = $<HTMLCanvasElement>('monolith');

/* ---------- Narration : 3 micro-choix, profil localStorage (m2046_story) & épilogue ---------- */
const ECHO_COPY: Record<'c26' | 'c34' | 'c36', Record<ChoiceVal, string>> = {
  c26: {
    ai: 'En 2046, les décisions sont confiées au cloud et les datacenters consomment davantage.',
    sober: 'En 2046, l’IA aide au diagnostic et les soignants gardent le dernier mot.',
  },
  c34: {
    ai: 'Dans la salle Artefact, Corail-Pulse démarrera avec l’IA cloud active.',
    sober: 'Dans la salle Artefact, l’IA cloud de Corail-Pulse sera déjà coupée.',
  },
  c36: {
    ai: 'En 2046, la surveillance du récif dépend encore d’un datacenter.',
    sober: 'En 2046, la bouée surveille le récif en autonomie avec 1 000 fois moins d’énergie.',
  },
};

const story: { c26?: ChoiceVal; c34?: ChoiceVal; c36?: ChoiceVal } = {};
const existing = readStory();
if (existing) {
  story.c26 = existing.c26;
  story.c34 = existing.c34;
  story.c36 = existing.c36;
}

function buildStoryState(): StoryState {
  const vals = [story.c26, story.c34, story.c36].filter(Boolean) as ChoiceVal[];
  const soberCount = vals.filter(v => v === 'sober').length;
  const aiCount = vals.filter(v => v === 'ai').length;
  if (vals.length === 0) {
    return {
      ...story,
      profile: 'Visiteur',
      epilogue: 'Vous n’avez pas encore voté : passez à l’étape 2 pour tester la coupure IA en direct.',
    };
  }
  if (aiCount === 0 && soberCount >= 2) {
    return {
      ...story,
      profile: 'Choix sobre',
      epilogue: `Vous avez choisi la sobriété (${soberCount}/3) : l’IA cloud sera déjà coupée sur Corail-Pulse à l’étape 2.`,
    };
  }
  if (aiCount >= 2) {
    return {
      ...story,
      profile: 'Tout-IA',
      epilogue: `Vous avez gardé l’IA cloud (${aiCount}/3) : testez son vrai coût énergétique sur Corail-Pulse à l’étape 2.`,
    };
  }
  return {
    ...story,
    profile: 'Équilibré',
    epilogue: 'Vous avez mixé IA et sobriété : vérifiez la différence d’énergie sur Corail-Pulse à l’étape 2.',
  };
}

function syncStoryUI(persist = false) {
  pickBtns.forEach(btn => {
    const q = btn.dataset.q as 'c26' | 'c34' | 'c36';
    const val = btn.dataset.val as ChoiceVal;
    btn.setAttribute('aria-pressed', String(story[q] === val));
  });
  (['c26', 'c34', 'c36'] as const).forEach(q => {
    const v = story[q];
    const echo = $(`echo-${q}`);
    const copy = v ? ECHO_COPY[q][v] : '';
    if (echo.textContent === copy) return;
    echo.textContent = copy;
    if (!motion.matches) echo.animate([{ opacity: 0.4 }, { opacity: 1 }], 200);
  });
  const st = buildStoryState();
  epilogueEl.innerHTML = `<strong>Profil · ${st.profile}</strong><p>${st.epilogue}</p>`;
  if (persist) {
    saveStory(st);
    setCalm(story.c34 === 'sober' || (story.c34 !== 'ai' && st.profile === 'Choix sobre'));
  }
}

/* ---------- Préférence sonore et reprise à la première interaction ---------- */
const audioKey = 'm2046_sound';
let soundEnabled = true;
try { soundEnabled = localStorage.getItem(audioKey) !== 'off'; } catch { /* Stockage indisponible. */ }
const sound = new HallAudio(soundEnabled);
function syncSoundUI() {
  const on = sound.enabled;
  const label = on ? 'Couper l’ambiance sonore' : 'Activer l’ambiance sonore';
  sndBtn.setAttribute('aria-pressed', String(on));
  sndBtn.setAttribute('aria-label', label);
  sndBtn.title = label;
  sndBtn.textContent = on ? '🔊' : '🔇';
}
sndBtn.onclick = () => {
  sound.toggle();
  syncSoundUI();
  try { localStorage.setItem(audioKey, sound.enabled ? 'on' : 'off'); } catch { /* Stockage indisponible. */ }
};
for (const type of ['pointerdown', 'click', 'keydown', 'touchstart']) {
  document.addEventListener(type, e => {
    if (!e.isTrusted) return;
    if (e.target === sndBtn && (!(e instanceof KeyboardEvent) || e.key === 'Enter' || e.key === ' ')) return;
    sound.start();
  }, { capture: true, passive: true });
}
syncSoundUI();
sound.start();

/* ---------- Réaction 3D + sonore aux micro-choix ---------- */
let pulseI = 0, pulsePol = 1;
pickBtns.forEach(btn => {
  btn.onclick = () => {
    const q = btn.dataset.q as 'c26' | 'c34' | 'c36';
    const val = btn.dataset.val as ChoiceVal;
    story[q] = val;
    pulseI = motion.matches ? 0 : 0.4;
    pulsePol = val === 'sober' ? 1 : -1;
    syncStoryUI(true);
    sound.playChoice(val);
  };
});

/* ---------- Horloge temporelle fluide 2006 → 2046 + Scrollytelling ---------- */
const KNOTS: [number, number][] = [[0, 2006], [0.22, 2026], [0.45, 2034], [0.68, 2036], [0.92, 2046], [1, 2046]];
function scrollToYear(s: number): number {
  for (let i = 1; i < KNOTS.length; i++) {
    if (s <= KNOTS[i][0]) {
      const [s0, y0] = KNOTS[i - 1], [s1, y1] = KNOTS[i];
      const u = clamp((s - s0) / Math.max(0.001, s1 - s0), 0, 1);
      return Math.round(y0 + (y1 - y0) * u);
    }
  }
  return 2046;
}

let targetScroll = 0, curScroll = 0, lastYear = 2006;
let rotX = 0.16, rotY = 0, velX = 0, velY = 0, parX = 0, parY = 0;
let drag = false, px = 0, py = 0;
let stageVisible = true, reachedEnd = false;

function measureScroll() {
  const rect = scrolly.getBoundingClientRect();
  const span = Math.max(1, scrolly.offsetHeight - window.innerHeight);
  targetScroll = clamp(-rect.top / span, 0, 1);
}

function updateActs(s: number) {
  cue.style.opacity = String(clamp(1 - s * 10, 0, 1));

  const yr = scrollToYear(s);
  if (yr !== lastYear) {
    lastYear = yr;
    wmYear.textContent = String(yr);
  }
  wmYear.classList.toggle('hot', s >= 0.40 && s <= 0.64);

  const railIdx = s < 0.20 ? 0 : s < 0.42 ? 1 : s < 0.64 ? 2 : s < 0.84 ? 3 : 4;
  railBtns.forEach((b, i) => b.setAttribute('aria-current', String(i === railIdx)));

  for (const act of acts) {
    const fadeIn = act.a === 0 ? 1 : smoothstep(act.a + 0.005, act.a + 0.032, s);
    const fadeOut = act.stay ? 1 : 1 - smoothstep(act.b - 0.032, act.b - 0.005, s);
    const op = clamp(fadeIn * fadeOut, 0, 1);
    const shift = reduced ? 0 : (1 - fadeIn) * 24 - (1 - fadeOut) * 16;
    act.el.style.opacity = op.toFixed(3);
    act.el.style.transform = `translate3d(0,${shift.toFixed(1)}px,0)`;
    act.el.classList.toggle('live', act.interactive && op > 0.55);
  }

  if (s > 0.84 && !reachedEnd) {
    reachedEnd = true;
    markStep('hall');
    if (story.c34 !== 'ai') setCalm(true);
  }
}

function jumpTo(p: number) {
  const span = Math.max(1, scrolly.offsetHeight - window.innerHeight);
  window.scrollTo({ top: scrolly.offsetTop + p * span, behavior: motion.matches ? 'instant' : 'smooth' });
}
railBtns.forEach(b => { b.onclick = () => jumpTo(+(b.dataset.p ?? 0)); });
document.querySelectorAll<HTMLElement>('[data-jump]').forEach(b => {
  b.onclick = () => jumpTo(+(b.dataset.jump ?? 0));
});

let nextActJump = 0;
document.addEventListener('keydown', e => {
  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
  if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
  const field = e.target;
  if (field instanceof HTMLElement && (field.isContentEditable || field.matches('input, textarea, select'))) return;

  const rect = scrolly.getBoundingClientRect();
  if (rect.top >= innerHeight || rect.bottom < innerHeight) return;
  const now = performance.now();
  if (e.repeat || now < nextActJump) {
    e.preventDefault();
    return;
  }
  measureScroll();
  const current = acts.findIndex(act => targetScroll < act.b);
  const next = railBtns[current + (e.key === 'ArrowDown' ? 1 : -1)];
  if (!next) return;
  e.preventDefault();
  nextActJump = now + (motion.matches ? 240 : 600);
  jumpTo(+(next.dataset.p ?? 0));
});

/* ---------- Interactions pointeur (glisser + parallaxe douce) ---------- */
activeCanvas.addEventListener('pointerdown', e => {
  drag = true; px = e.clientX; py = e.clientY;
  activeCanvas.setPointerCapture(e.pointerId);
});
activeCanvas.addEventListener('pointermove', e => {
  const r = activeCanvas.getBoundingClientRect();
  parY = ((e.clientX - r.left) / r.width - 0.5) * 0.42;
  parX = ((e.clientY - r.top) / r.height - 0.5) * 0.32;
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
initEroomMeter(18 * 1024);
syncStoryUI(false);
syncSize();
measureScroll();
curScroll = targetScroll;
updateActs(curScroll);
renderer.draw(0, curScroll, rotX, rotY, 0, 1);

let last = performance.now();
let tSec = 0;
function loop(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (stageVisible && !document.hidden) {
    curScroll += (targetScroll - curScroll) * (reduced ? 0.35 : 0.095);
    if (pulseI > 0.001) pulseI = Math.max(0, pulseI - dt * 0.95);

    if (!drag) {
      const spin = curScroll > 0.40 && curScroll < 0.64 ? 0.48 : 0.16;
      rotY += velY + (reduced ? 0.05 : spin) * dt;
      rotX += velX + (0.16 - rotX) * 0.02;
      velX *= 0.93; velY *= 0.93;
    }
    tSec += dt * (reduced ? 0.25 : 1);
    updateActs(curScroll);
    sound.update(curScroll);
    renderer.draw(tSec, curScroll, rotX + parX, rotY + parY + curScroll * 2.1, pulseI, pulsePol);
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
