const fragment = `#version 300 es
precision highp float;
uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_mouse;
uniform float u_hover;
uniform float u_dpr;
uniform vec2 u_center;
out vec4 o;

// paleta de luz: quente, clara, fria, funda (trocada pelo painel)
uniform vec3 u_c1;
uniform vec3 u_c2;
uniform vec3 u_c3;
uniform vec3 u_c4;
#define CORAL u_c1
#define GELO u_c2
#define ANIL u_c3
#define ABISMO u_c4
#define CORAL2 mix(u_c1, u_c4, 0.16)

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return v;
}
// grão fixo na tela, um valor por pixel (hash inteiro: o de cima repete padrões em coordenadas grandes)
float grain(vec2 p) {
  uvec2 q = uvec2(ivec2(p) + 4096);
  uint h = (q.x * 1597334677u) ^ (q.y * 3812015801u);
  h = (h ^ (h >> 16u)) * 0x45d9f3bu;
  h ^= h >> 16u;
  return float(h) / 4294967295.0;
}

// Topografia: um mapa topográfico vivo. Curvas de nível de um terreno de ruído que respira devagar (morros sobem e
// afundam), uma curva mestra mais grossa a cada cinco e um sombreado de relevo fraco entre elas. As linhas são luz:
// finas, com espessura constante em px de tela (fwidth), e a cor segue a altitude: vale anil, encosta gelo, cume
// coral. O ponteiro levanta um morro onde está e as curvas se apertam em volta dele. A esquerda (no celular, o
// topo) é uma planície: menos curvas e mais apagadas, para o texto.
const float N = 28.0;      // curvas no intervalo de altura 0..1

// ruído de valor com interpolação quíntica: a curvatura não tem quebra na borda das células, então as curvas de
// nível saem lisas de ponta a ponta (com a cúbica do common aparecem cotovelos leves)
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}

// terreno de poucas formas grandes: três camadas largas e nenhuma oitava fina. Morros largos e vales longos dão
// curvas que correm em paralelo; as oitavas finas é que faziam ilhotas, laçinhos e dentes
float terrain(vec2 q) {
  float h = 0.64 * vnoise(q);
  h += 0.28 * vnoise(mat2(0.8, 0.6, -0.6, 0.8) * q * 1.85 + vec2(3.1, 7.7));
  h += 0.08 * vnoise(mat2(0.6, -0.8, 0.8, 0.6) * q * 3.3 + vec2(9.4, 1.3));
  return h;
}

float relief(vec2 p, float t, vec2 m) {
  vec2 q = p * 0.9;
  // torção de baixa frequência e amplitude pequena: os morros escorregam sem tremer as linhas
  vec2 w = vec2(vnoise(q * 0.45 + vec2(t, 3.1)), vnoise(q * 0.45 + vec2(7.4, -t))) - 0.5;
  float h = terrain(q + 0.22 * w + vec2(t * 0.5, -t * 0.3));
  // respiração: uma camada bem larga sobe e desce, então os cumes crescem e afundam no lugar
  h += 0.12 * (vnoise(q * 0.6 + vec2(11.0, 5.0)) - 0.5) * sin(t * 6.0 + vnoise(q * 0.35) * 6.28);
  // planície para o texto: no largo, a esquerda; no alto, o topo
  float asp = u_res.x / u_res.y;
  float side = asp > 1.0 ? smoothstep(-0.75, 0.4, p.x) : smoothstep(0.55, -0.15, p.y);
  h = mix(0.42 + 0.3 * (h - 0.42), h, 0.15 + 0.85 * side);
  // o morro do ponteiro: estreito no pico, para as curvas se apertarem em anéis
  vec2 d = p - m;
  h += 0.34 * u_hover * exp(-dot(d, d) * 12.0);
  return h;
}

void main() {
  float asp = u_res.x / u_res.y;
  vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / u_res.y;
  vec2 m = (u_mouse - 0.5) * vec2(asp, 1.0);
  float t = u_time * 0.05;
  // no celular em pé o mapa amplia um pouco: menos curvas espremidas na largura curta
  p *= asp < 1.0 ? 1.25 : 1.0;
  m *= asp < 1.0 ? 1.25 : 1.0;

  float h = relief(p, t, m);
  // sombreado de relevo por diferença finita (o dFdx num buffer de meia resolução fica em blocos)
  float e = 0.004;
  vec2 g = vec2(relief(p + vec2(e, 0.0), t, m) - h, relief(p + vec2(0.0, e), t, m) - h) / e;
  vec3 nrm = normalize(vec3(-g * 0.12, 1.0));
  float shade = dot(nrm, normalize(vec3(-0.6, 0.7, 0.55)));

  // distância à curva mais próxima em px do buffer: o fwidth faz a linha ter a mesma espessura no plano e no
  // morro íngreme
  float f = h * N;
  float fw = max(fwidth(f), 1e-4);
  float k = floor(f + 0.5);
  float dpx = abs(f - k) / fw;
  bool master = mod(k, 5.0) == 0.0;
  float px = max(u_dpr, 0.5);
  float hw = (master ? 1.25 : 0.55) * px;                    // meia espessura: 2,5 px a mestra, ~1 px as outras
  float core = 1.0 - smoothstep(hw - 0.5, hw + 0.7, dpx);
  float glow = exp(-dpx / ((master ? 7.0 : 3.5) * px));       // o brilho em volta, também em px
  // perto de um topo ou fundo de vale o declive some e a curva vira um laçinho minúsculo: apaga
  float slope = smoothstep(0.1, 0.32, length(g));
  core *= slope;
  glow *= slope;

  // cor pela altitude
  float a = clamp((h - 0.25) / 0.6, 0.0, 1.0);
  vec3 lc = mix(ANIL, GELO, smoothstep(0.1, 0.55, a));
  lc = mix(lc, CORAL, smoothstep(0.5, 0.82, a));

  // a planície acende menos
  float side = asp > 1.0 ? smoothstep(-0.75, 0.4, p.x) : smoothstep(0.7, -0.1, p.y);
  float lit = 0.25 + 0.75 * side;
  float strength = (master ? 1.0 : 0.62) * lit;

  vec3 bg = ABISMO * (0.55 + 0.35 * a);
  bg *= 0.6 + 0.8 * clamp(shade, 0.0, 1.0);                 // relevo entre as curvas
  bg += mix(ANIL, CORAL, a) * 0.035 * side;
  vec3 col = bg;
  col += lc * glow * (master ? 0.32 : 0.2) * lit;
  col = mix(col, mix(lc, vec3(1.0), master ? 0.25 : 0.1), core * strength);

  col *= smoothstep(2.0, 0.4, length(p * vec2(0.55, 0.9)));  // vinheta leve
  col += (grain(gl_FragCoord.xy) - 0.5) * 0.025;
  o = vec4(col, 1.0);
}`;

export function mountTopografia(host: HTMLElement): () => void {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  host.prepend(canvas);
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false });
  if (!gl) { host.classList.add("no-gl"); return () => canvas.remove(); }
  const shader = (type: number, source: string) => {
    const result = gl.createShader(type)!;
    gl.shaderSource(result, source); gl.compileShader(result);
    if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) { gl.deleteShader(result); throw new Error("Shader indisponível"); }
    return result;
  };
  let program: WebGLProgram;
  try {
    program = gl.createProgram()!;
    const vertex = shader(gl.VERTEX_SHADER, "#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.0-1.0,0,1);}");
    const pixel = shader(gl.FRAGMENT_SHADER, fragment);
    gl.attachShader(program, vertex); gl.attachShader(program, pixel); gl.linkProgram(program);
    gl.deleteShader(vertex); gl.deleteShader(pixel);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("WebGL indisponível");
  } catch { host.classList.add("no-gl"); gl.getExtension("WEBGL_lose_context")?.loseContext(); return () => canvas.remove(); }
  gl.useProgram(program);
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  ["ff6a1f", "f4e7c6", "3fb0a0", "0c2419"].forEach((hex, i) => gl.uniform3f(uniform(`u_c${i + 1}`), parseInt(hex.slice(0,2),16)/255, parseInt(hex.slice(2,4),16)/255, parseInt(hex.slice(4,6),16)/255));
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0, visible = true, disposed = false, last = performance.now();
  let x = .5, y = .5, tx = .5, ty = .5, hover = 0, targetHover = 0;
  const draw = (now: number) => {
    if (disposed) return;
    const dt = Math.min((now-last)/1000, .1); last = now;
    x += (tx-x)*(1-Math.pow(.94,dt*60)); y += (ty-y)*(1-Math.pow(.94,dt*60)); hover += (targetHover-hover)*(1-Math.pow(.96,dt*60));
    const dpr = Math.min(devicePixelRatio || 1,2)*.5;
    const width=Math.max(1,Math.round(host.clientWidth*dpr)),height=Math.max(1,Math.round(host.clientHeight*dpr));
    if(canvas.width!==width)canvas.width=width;if(canvas.height!==height)canvas.height=height;
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.uniform2f(uniform("u_res"),canvas.width,canvas.height); gl.uniform1f(uniform("u_time"),motion.matches ? 18 : now/1000);
    gl.uniform2f(uniform("u_mouse"),x,y); gl.uniform1f(uniform("u_hover"),hover); gl.uniform1f(uniform("u_dpr"),dpr); gl.uniform2f(uniform("u_center"),0,0);
    gl.drawArrays(gl.TRIANGLES,0,3);
  };
  const loop = (now: number) => { draw(now); if (visible && !motion.matches && !disposed) frame=requestAnimationFrame(loop); };
  const restart = () => { cancelAnimationFrame(frame); if (visible) { draw(performance.now()); if (!motion.matches) frame=requestAnimationFrame(loop); } };
  const move = (event: PointerEvent) => { const rect=host.getBoundingClientRect(); tx=(event.clientX-rect.left)/rect.width; ty=1-(event.clientY-rect.top)/rect.height; targetHover=1; if(motion.matches){x=tx;y=ty;hover=1;draw(performance.now());} };
  const leave = () => {targetHover=0;if(motion.matches){hover=0;draw(performance.now());}};
  const resize = new ResizeObserver(restart); resize.observe(host);
  const intersection = new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;restart();},{rootMargin:"100px"}); intersection.observe(host);
  const lost = (event: Event) => { event.preventDefault(); cancelAnimationFrame(frame); host.classList.add("no-gl"); };
  canvas.addEventListener("webglcontextlost",lost);
  host.addEventListener("pointermove",move);host.addEventListener("pointerleave",leave);motion.addEventListener("change",restart);restart();
  return () => {disposed=true;cancelAnimationFrame(frame);resize.disconnect();intersection.disconnect();host.removeEventListener("pointermove",move);host.removeEventListener("pointerleave",leave);motion.removeEventListener("change",restart);canvas.removeEventListener("webglcontextlost",lost);gl.deleteVertexArray(vao);gl.deleteProgram(program);gl.getExtension("WEBGL_lose_context")?.loseContext();canvas.remove();};
}
