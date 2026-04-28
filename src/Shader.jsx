import { useEffect, useRef } from 'react'

const VERT = `attribute vec2 a_pos; void main(){ gl_Position=vec4(a_pos,0.,1.); }`

// Pass 1: render source image/video with wave distortion
const DISTORT_FRAG = `
precision highp float;
uniform sampler2D u_src;
uniform vec2      u_res;
uniform float     u_time;
uniform float     u_choppy;
uniform float     u_aspect;

void main() {
  vec2 uv = gl_FragCoord.xy / u_res;

  // object-fit: cover
  float ca = u_res.x / u_res.y;
  if (ca > u_aspect) {
    float s = ca / u_aspect;
    uv.y = (uv.y - 0.5) / s + 0.5;
  } else {
    float s = u_aspect / ca;
    uv.x = (uv.x - 0.5) / s + 0.5;
  }

  // wave distortion driven by choppy
  float d = u_choppy * 0.026;
  float t = u_time;
  uv.x += sin(uv.y * 9.0  + t * 1.10) * d + sin(uv.y * 4.1 + t * 0.60) * d * 0.4;
  uv.y += cos(uv.x * 9.0  + t * 0.85) * d + cos(uv.x * 3.9 + t * 0.50) * d * 0.4;

  uv = clamp(uv, 0.001, 0.999);
  gl_FragColor = texture2D(u_src, uv);
}
`

// Pass 2: anime-style sparkle overlay (same as portfolio WaterShader star pass)
const SPARKLE_FRAG = `
precision highp float;
uniform sampler2D u_tex;
uniform vec2      u_res;
uniform float     u_sparkle;
uniform float     u_time;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

float sparkleShape(vec2 delta, float size) {
  float r     = length(delta);
  float theta = atan(delta.y, delta.x);
  float arms4     = pow(abs(cos(2.0 * theta)), 16.0);
  float spike     = arms4 * size / (r + size * 0.06);
  float arms4d    = pow(abs(sin(2.0 * theta)), 16.0);
  float spikeDiag = arms4d * (size * 0.38) / (r + size * 0.10);
  float bloom     = size * 0.22 / (r + size * 0.07);
  bloom *= bloom;
  return (spike + spikeDiag + bloom) * smoothstep(size * 2.4, 0.0, r);
}

void main() {
  vec2 uv    = gl_FragCoord.xy / u_res;
  vec3 scene = texture2D(u_tex, uv).rgb;

  float cellPx = 18.0;
  vec2  cell   = floor(gl_FragCoord.xy / cellPx);
  float thresh = mix(0.84, 0.64, u_sparkle);
  vec3  glow   = vec3(0.0);

  for (int cx = -2; cx <= 2; cx++) {
    for (int cy = -2; cy <= 2; cy++) {
      vec2 c = cell + vec2(float(cx), float(cy));

      vec2 jitter  = vec2(hash(c), hash(c + vec2(17.3, 41.7)));
      vec2 candPx  = (c + jitter) * cellPx;
      vec2 candUV  = candPx / u_res;

      if (candUV.x < 0.01 || candUV.x > 0.99 ||
          candUV.y < 0.01 || candUV.y > 0.99) continue;

      float cl = luma(texture2D(u_tex, candUV).rgb);
      if (cl < thresh) continue;

      vec2  px  = 5.0 / u_res;
      float avg = (luma(texture2D(u_tex, candUV + vec2( px.x, 0.0)).rgb)
                 + luma(texture2D(u_tex, candUV - vec2( px.x, 0.0)).rgb)
                 + luma(texture2D(u_tex, candUV + vec2(0.0,  px.y)).rgb)
                 + luma(texture2D(u_tex, candUV - vec2(0.0,  px.y)).rgb)) * 0.25;
      if (cl < avg + 0.07) continue;

      float phase   = hash(c + vec2(5.3,  13.7)) * 6.2832;
      float rate    = 0.9 + hash(c + vec2(2.9,   7.1)) * 1.4;
      float twinkle = pow(0.5 + 0.5 * sin(u_time * rate + phase), 2.0);
      if (twinkle < 0.005) continue;

      float size  = (3.5 + cl * 10.5) * mix(0.45, 1.0, u_sparkle);
      vec2  delta = gl_FragCoord.xy - candPx;
      float shape = sparkleShape(delta, size);
      if (shape < 0.002) continue;

      float hv    = hash(c + vec2(11.1, 23.3));
      vec3  color = mix(vec3(0.88, 0.95, 1.00), vec3(0.95, 0.88, 1.00), hv * 0.45);
      glow += color * shape * twinkle;
    }
  }

  float intensity = mix(0.35, 1.4, u_sparkle);
  gl_FragColor = vec4(clamp(scene + glow * intensity, 0.0, 1.0), 1.0);
}
`

function makeProgram(gl, vert, frag) {
  function compile(type, src) {
    const s = gl.createShader(type)
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
      console.error(gl.getShaderInfoLog(s))
    return s
  }
  const prog = gl.createProgram()
  gl.attachShader(prog, compile(gl.VERTEX_SHADER,   vert))
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, frag))
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
    console.error(gl.getProgramInfoLog(prog))
  return prog
}

function makeTexture(gl) {
  const tex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return tex
}

export default function Shader({ media, sparkle, choppy }) {
  const canvasRef  = useRef(null)
  const sparkleRef = useRef(sparkle)
  const choppyRef  = useRef(choppy)
  const mediaRef   = useRef(media)

  useEffect(() => { sparkleRef.current = sparkle }, [sparkle])
  useEffect(() => { choppyRef.current  = choppy  }, [choppy])
  useEffect(() => { mediaRef.current   = media   }, [media])

  useEffect(() => {
    const canvas = canvasRef.current
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl')
    if (!gl) return

    const distortProg = makeProgram(gl, VERT, DISTORT_FRAG)
    const sparkleProg = makeProgram(gl, VERT, SPARKLE_FRAG)

    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW)

    function bindQuad(prog) {
      const loc = gl.getAttribLocation(prog, 'a_pos')
      gl.enableVertexAttribArray(loc)
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    }

    // Source texture (user image or video frame)
    const srcTex = makeTexture(gl)
    gl.bindTexture(gl.TEXTURE_2D, srcTex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0,0,0,255]))

    // FBO texture (distort pass output)
    const fboTex = makeTexture(gl)
    const fbo    = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fboTex, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)

    // Load image source once
    if (media.type === 'image') {
      const img = new Image()
      img.onload = () => {
        gl.bindTexture(gl.TEXTURE_2D, srcTex)
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
      }
      img.src = media.url
    }

    // Uniform locations
    const uDistSrc    = gl.getUniformLocation(distortProg, 'u_src')
    const uDistRes    = gl.getUniformLocation(distortProg, 'u_res')
    const uDistTime   = gl.getUniformLocation(distortProg, 'u_time')
    const uDistChoppy = gl.getUniformLocation(distortProg, 'u_choppy')
    const uDistAspect = gl.getUniformLocation(distortProg, 'u_aspect')

    const uSparkTex  = gl.getUniformLocation(sparkleProg, 'u_tex')
    const uSparkRes  = gl.getUniformLocation(sparkleProg, 'u_res')
    const uSparkSp   = gl.getUniformLocation(sparkleProg, 'u_sparkle')
    const uSparkTime = gl.getUniformLocation(sparkleProg, 'u_time')

    const start = performance.now()
    let raf

    function resize() {
      const dpr = window.devicePixelRatio || 1
      const w = Math.round(canvas.offsetWidth  * dpr)
      const h = Math.round(canvas.offsetHeight * dpr)
      canvas.width  = w
      canvas.height = h
      gl.viewport(0, 0, w, h)
      gl.bindTexture(gl.TEXTURE_2D, fboTex)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    }

    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    resize()

    function render() {
      const t   = (performance.now() - start) / 1000
      const w   = canvas.width
      const h   = canvas.height
      const cur = mediaRef.current

      // Upload video frame each render
      if (cur.type === 'video' && cur.element && cur.element.readyState >= 2) {
        gl.bindTexture(gl.TEXTURE_2D, srcTex)
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cur.element)
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
      }

      // Pass 1: distort source → FBO
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
      gl.useProgram(distortProg)
      bindQuad(distortProg)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, srcTex)
      gl.uniform1i(uDistSrc,    0)
      gl.uniform2f(uDistRes,    w, h)
      gl.uniform1f(uDistTime,   t)
      gl.uniform1f(uDistChoppy, choppyRef.current)
      gl.uniform1f(uDistAspect, cur.aspect)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

      // Pass 2: sparkle on FBO → screen
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.useProgram(sparkleProg)
      bindQuad(sparkleProg)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, fboTex)
      gl.uniform1i(uSparkTex,  0)
      gl.uniform2f(uSparkRes,  w, h)
      gl.uniform1f(uSparkSp,   sparkleRef.current)
      gl.uniform1f(uSparkTime, t)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

      raf = requestAnimationFrame(render)
    }
    render()

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      gl.deleteTexture(srcTex)
      gl.deleteTexture(fboTex)
      gl.deleteFramebuffer(fbo)
      gl.deleteProgram(distortProg)
      gl.deleteProgram(sparkleProg)
    }
  }, [media])

  return (
    <canvas
      ref={canvasRef}
      style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', display: 'block' }}
    />
  )
}
