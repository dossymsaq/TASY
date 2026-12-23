// Басты беттегі балалар: бір суретті (kids.webp) WebGL арқылы тірілтеді.
// Координаттар – суреттің өз пикселі (1536×1024). WebGL болмаса немесе қозғалыс өшірулі болса, суреттің өзі тұрады.
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D img; uniform float t, arm, hand, blinkB, blinkG; uniform vec2 size; out vec4 col;
const vec2 ELBOW = vec2(1362., 868.), WRIST = vec2(1350., 640.);
float up(float a, float b, float x) { return smoothstep(a, b, x); }
vec2 rot(vec2 p, vec2 c, float a) { float s = sin(a), k = cos(a); p -= c; return c + vec2(k * p.x + s * p.y, k * p.y - s * p.x); }
// Қол мен шаштың арасындағы сызық: оң жағы қолға жатады
float gap(float y) { return y < 480. ? 1262. : y < 530. ? mix(1262., 1281., (y - 480.) / 50.) : y < 575. ? mix(1281., 1305., (y - 530.) / 45.) : y < 604. ? mix(1305., 1312., (y - 575.) / 29.) : mix(1312., 1299., clamp((y - 604.) / 14., 0., 1.)); }
bool isHand(vec2 q) { return q.y < 706. && q.x > gap(q.y); }
vec2 eye(vec2 q, vec2 c, float tilt, float hw, float hi, float lo, float b) {
  vec2 p = rot(q, c, tilt) - c; float a = 1. - (p.x * p.x) / (hw * hw);
  if (a <= 0. || b <= 0.) return q;
  float top = -hi * a - 9., bot = -hi * a + 3., s = top - 13., low = lo * a, d = b * .9 * max(low - bot, 0.), v = p.y;
  if (v > s && v < top + d) v = mix(s, top, (v - s) / (top + d - s));
  else if (v >= top + d && v < bot + d) v -= d;
  else if (v >= bot + d && v < low) v = mix(bot, low, (v - bot - d) / max(low - bot - d, .5));
  return rot(c + vec2(p.x, v), c, -tilt);
}
vec4 tex(vec2 q) { vec2 u = q / vec2(1536., 1024.); vec4 c = texture(img, u); return (u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1.) ? vec4(0.) : c; }
void main() {
  vec2 p = vec2(-20., -30.) + vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size * vec2(1660., 1054.);
  float breath = 3.5 * sin(t * 1.5);
  vec2 q = p, b;
  for (int i = 0; i < 5; i++) {
    b = p; b.y -= breath * up(1024., 640., q.y);
    float sleeve = up(1195., 1296., q.x) * up(585., 632., q.y) * up(905., 735., q.y);
    vec2 r = rot(b, ELBOW, arm * sleeve);
    float boy = up(520., 400., q.y) * up(772., 750., q.x), girl = up(760., 470., q.y) * up(752., 776., q.x) * up(1300., 1200., q.x);
    r = rot(r, vec2(470., 500.), boy * .026 * sin(t * .9));
    r = rot(r, vec2(1010., 610.), girl * .03 * sin(t * 1.05 + 1.));
    r.x -= 4. * sin(t * 1.9 + q.y * .012) * up(210., 20., q.y) * up(772., 750., q.x);
    r.x -= 5. * sin(t * 1.6 - q.y * .011) * up(1130., 1235., q.x) * up(300., 460., q.y) * up(606., 560., q.y);
    q = r;
  }
  vec2 e = eye(q, vec2(473., 275.), .30, 40., 29., 25., blinkB); e = eye(e, vec2(603., 316.), .30, 36., 27., 25., blinkB);
  e = eye(e, vec2(901., 421.), -.36, 44., 33., 28., blinkG); e = eye(e, vec2(1032., 370.), -.36, 44., 33., 28., blinkG);
  vec4 body = tex(e); if (isHand(q) && q.y < 690.) body = vec4(0.);
  vec2 h = p; h.y -= breath * .9; h = rot(h, ELBOW, arm);
  for (int i = 0; i < 1; i++) h = rot(h, WRIST, hand * up(650., 560., h.y));
  vec4 palm = tex(h); if (!isHand(h)) palm = vec4(0.);
  col = palm + body * (1. - palm.a);
}`;
const ease = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
// Жыпылықтау: тез жабылып, сәл баяу ашылады
const blink = (t, every, at) => { const x = ((t + every - at) % every); return ease(0, 0.07, x) * (1 - ease(0.1, 0.24, x)); };

export function pose(t) {
  const x = t % 5.6, on = ease(0.3, 0.8, x) * (1 - ease(3.7, 4.5, x)), w = 2 * Math.PI * 1.35;
  return { arm: on * (0.045 + 0.125 * Math.sin(w * x)), hand: on * 0.17 * Math.sin(w * x - 0.75), blinkB: blink(t, 4.3, 1.9), blinkG: Math.max(blink(t, 3.7, 2.8), blink(t, 11.1, 3.12)) };
}

export function animateKids(box) {
  const img = box.querySelector('img'), cv = box.querySelector('canvas');
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const start = () => {
    const gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false }); if (!gl) return;
    const pr = gl.createProgram();
    for (const [k, src] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}'], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(pr, s); }
    gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
    gl.useProgram(pr); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); } catch { return; }
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    const u = (n) => gl.getUniformLocation(pr, n), U = { t: u('t'), size: u('size'), arm: u('arm'), hand: u('hand'), blinkB: u('blinkB'), blinkG: u('blinkG') };
    const draw = (t) => {
      const k = Math.min(devicePixelRatio || 1, 2), W = Math.round(cv.clientWidth * k), H = Math.round(cv.clientHeight * k); if (!W) return;
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      gl.viewport(0, 0, W, H); gl.uniform1f(U.t, t); gl.uniform2f(U.size, W, H);
      const p = pose(t); for (const n in p) gl.uniform1f(U[n], p[n]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    cv.addEventListener('webglcontextlost', () => { box.classList.remove('live'); });
    let t0; draw(0); box.classList.add('live'); box.draw = draw;
    const loop = (now) => { if (!cv.isConnected) { gl.getExtension('WEBGL_lose_context')?.loseContext(); return; } t0 ??= now; const r = cv.getBoundingClientRect(); if (!box.still && r.bottom > 0 && r.top < innerHeight) draw((now - t0) / 1000); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  };
  if (img.complete && img.naturalWidth) start(); else img.addEventListener('load', start, { once: true });
}
