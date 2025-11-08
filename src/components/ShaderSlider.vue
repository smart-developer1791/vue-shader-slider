<template>
  <!-- 
    CYBERPUNK PRELOADER 
    Visible until all textures are loaded 
  -->
  <div v-if="!isLoaded" class="fixed inset-0 bg-black overflow-hidden z-50">
    <!-- Gradient overlay for depth -->
    <div
      class="absolute inset-0 bg-linear-to-br from-purple-900 via-black to-cyan-900 opacity-80"
    ></div>

    <!-- GLITCH TEXT EFFECT: "SHADER" in neon glitch style -->
    <div class="glitch absolute inset-0" data-text="SHADER"></div>

    <!-- CENTRAL NEON SPINNER: Triple-layer animated rings -->
    <div class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
      <div class="relative">
        <!-- Ping ring (expands) -->
        <div class="w-32 h-32 border-4 border-cyan-500 rounded-full animate-ping"></div>
        <!-- Slow rotating ring -->
        <div
          class="absolute inset-0 w-32 h-32 border-4 border-pink-500 rounded-full animate-spin-slow"
        ></div>
        <!-- Blurred pulsing core -->
        <div
          class="absolute inset-4 w-24 h-24 bg-linear-to-r from-cyan-500 to-pink-500 rounded-full blur-xl animate-pulse"
        ></div>
      </div>
    </div>

    <!-- SCANNING LINES: Matrix-style horizontal/vertical scanners -->
    <div
      class="absolute bottom-0 left-0 w-full h-1 bg-linear-to-r from-transparent via-cyan-500 to-transparent animate-scan"
    ></div>
    <div
      class="absolute top-0 right-0 w-1 h-full bg-linear-to-b from-transparent via-pink-500 to-transparent animate-scan-vertical"
    ></div>
  </div>

  <!-- 
    MAIN SLIDER 
    Always in DOM (hidden under preloader) 
    Ensures refs are available on mount 
  -->
  <div class="relative w-screen h-screen overflow-hidden bg-black">
    <div class="slider-wrapper">
      <!-- Splide.js carousel container -->
      <section ref="splideEl" class="splide h-full">
        <!-- Three.js canvas container — where magic happens -->
        <div id="canvas-container" ref="canvasEl" class="absolute inset-0 z-10"></div>

        <!-- Splide track with empty slides (filled by shader) -->
        <div class="splide__track">
          <ul class="splide__list">
            <li v-for="n in 5" :key="n" class="splide__slide"></li>
          </ul>
        </div>
      </section>

      <!-- LEFT ARROW: Cyber button with hover scale + glow -->
      <button
        @click="splide?.go('<')"
        class="absolute left-6 top-1/2 -translate-y-1/2 z-50 w-16 h-16 rounded-full bg-white/5 backdrop-blur-xl border-2 border-cyan-500/50 hover:border-cyan-400 flex items-center justify-center transition-all hover:scale-125 hover:bg-cyan-500/20 group cursor-pointer"
      >
        <svg
          class="w-8 h-8 text-cyan-400 group-hover:text-white transition-colors"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="3"
            d="M15 19l-7-7 7-7"
          />
        </svg>
      </button>

      <!-- RIGHT ARROW: Pink version -->
      <button
        @click="splide?.go('>')"
        class="absolute right-6 top-1/2 -translate-y-1/2 z-50 w-16 h-16 rounded-full bg-white/5 backdrop-blur-xl border-2 border-pink-500/50 hover:border-pink-400 flex items-center justify-center transition-all hover:scale-125 hover:bg-pink-500/20 group cursor-pointer"
      >
        <svg
          class="w-8 h-8 text-pink-400 group-hover:text-white transition-colors"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M9 5l7 7-7 7" />
        </svg>
      </button>

      <!-- PAGINATION: Neon dots with pulse on active -->
      <div class="absolute bottom-10 left-1/2 -translate-x-1/2 z-50 flex gap-4">
        <button
          v-for="(n, i) in 5"
          :key="i"
          @click="splide?.go(i)"
          class="relative w-3 h-3 rounded-full transition-all duration-500 hover:scale-150 cursor-pointer"
          :class="
            currentIndex === i
              ? 'bg-linear-to-r from-cyan-400 to-pink-400 shadow-lg shadow-cyan-500/50'
              : 'bg-white/30'
          "
        >
          <!-- Active dot pulse ring -->
          <span
            v-if="currentIndex === i"
            class="absolute inset-0 rounded-full bg-white/50 animate-ping"
          ></span>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
// Vue 3 + Vite + Three.js + Splide.js + TWEEN.js
import { ref, onMounted, onUnmounted, nextTick } from 'vue'
import * as THREE from 'three'
import TWEEN from 'tween.js'
import Splide from '@splidejs/splide'

// STATE
const isLoaded = ref(false) // Controls preloader visibility
const currentIndex = ref(0) // Tracks current slide
const canvasEl = ref(null) // Three.js canvas container
const splideEl = ref(null) // Splide.js root element

// CONFIG
const images = Array.from({ length: 5 }, (_, i) => ({
  img: `https://picsum.photos/1600/900?random=${i + 1}`,
}))
const dispImage = '/displacement.png' // Local displacement map (public/)

let changer = null // ImageChanger instance
let splide = null // Splide instance

/**
 * IMAGE CHANGER CLASS
 * Handles Three.js scene, shaders, transitions, and texture loading
 */
class ImageChanger {
  constructor(el, media, disp) {
    this.el = el
    this.media = media
    this.dispImage = disp
    this.current = 0
    this.transitionTween = null
    this.textures = []
    this.loadedPromise = null

    // THREE.JS SETUP
    this.scene = new THREE.Scene()
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1000)
    this.camera.position.z = 1

    // WebGL Renderer (transparent background)
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    this.renderer.setPixelRatio(window.devicePixelRatio)
    this.renderer.setSize(el.offsetWidth, el.offsetHeight)
    this.renderer.setClearColor(0x000000, 0)
    el.appendChild(this.renderer.domElement)

    // Texture loader
    this.loader = new THREE.TextureLoader()

    // LOAD IMAGES AS TEXTURES
    const loadPromises = media.map((m, i) => {
      return new Promise((resolve) => {
        const texture = this.loader.load(
          m.img,
          () => {
            texture.minFilter = THREE.LinearFilter
            this.textures[i] = texture
            resolve()
          },
          undefined,
          () => resolve(), // Continue even if one fails
        )
      })
    })

    // LOAD DISPLACEMENT MAP
    this.disp = this.loader.load(disp)
    this.disp.wrapS = this.disp.wrapT = THREE.RepeatWrapping

    // PROMISE: Wait for all textures to load
    this.loadedPromise = Promise.all(loadPromises).then(() => {
      // SHADER MATERIAL: Displacement transition effect
      this.material = new THREE.ShaderMaterial({
        uniforms: {
          dispFactor: { value: 0 },
          texture1: { value: this.textures[0] },
          texture2: { value: this.textures[1] || this.textures[0] },
          disp: { value: this.disp },
          angle1: { value: Math.PI / 4 },
          angle2: { value: (-Math.PI / 4) * 3 },
          intensity1: { value: 1 },
          intensity2: { value: 1 },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec2 vUv;
          uniform sampler2D texture1, texture2, disp;
          uniform float dispFactor, angle1, angle2, intensity1, intensity2;
          
          mat2 rot(float a) {
            float s = sin(a), c = cos(a);
            return mat2(c, -s, s, c);
          }
          
          void main() {
            vec4 d = texture2D(disp, vUv);
            vec2 dv = vec2(d.r, d.g);
            
            vec2 dp1 = vUv + rot(angle1) * dv * intensity1 * dispFactor;
            vec2 dp2 = vUv + rot(angle2) * dv * intensity2 * (1.0 - dispFactor);
            
            gl_FragColor = mix(
              texture2D(texture1, dp1),
              texture2D(texture2, dp2),
              dispFactor
            );
          }
        `,
      })

      // INITIAL PLANE
      this.geometry = new THREE.PlaneGeometry(2, 2)
      this.mesh = new THREE.Mesh(this.geometry, this.material)
      this.scene.add(this.mesh)

      // EVENT LISTENERS
      this.resize()
      window.addEventListener('resize', this.resize.bind(this))

      // INITIAL RENDER
      this.updateGeometry()
      this.render()
    })
  }

  // RESPONSIVE RESIZE
  resize() {
    const w = this.el.offsetWidth
    const h = this.el.offsetHeight
    this.renderer.setSize(w, h)
    this.camera.left = -w / 2
    this.camera.right = w / 2
    this.camera.top = h / 2
    this.camera.bottom = -h / 2
    this.camera.updateProjectionMatrix()
    this.updateGeometry()
  }

  // COVER-FIT GEOMETRY: Image fills container without distortion
  updateGeometry() {
    if (!this.textures[this.current]?.image) return
    const tex = this.textures[this.current]
    const imgAsp = tex.image.width / tex.image.height
    const conAsp = this.el.offsetWidth / this.el.offsetHeight
    let pw, ph

    if (conAsp > imgAsp) {
      pw = this.el.offsetWidth
      ph = pw / imgAsp
    } else {
      ph = this.el.offsetHeight
      pw = ph * imgAsp
    }

    this.geometry.dispose()
    this.geometry = new THREE.PlaneGeometry(pw, ph)
    this.mesh.geometry = this.geometry
    this.render()
  }

  // RENDER LOOP
  render() {
    this.renderer.render(this.scene, this.camera)
  }

  // SMOOTH TRANSITION BETWEEN SLIDES
  transition(to) {
    if (this.transitionTween) {
      this.transitionTween.stop()
      TWEEN.remove(this.transitionTween)
    }

    const from = this.current
    this.current = to
    const forward = to > from || (to === 0 && from === this.media.length - 1)

    if (!forward) {
      // BACKWARD: Reverse angles + start from 1
      this.material.uniforms.texture1.value = this.textures[to]
      this.material.uniforms.texture2.value = this.textures[from]
      this.material.uniforms.angle1.value = (-Math.PI / 4) * 3
      this.material.uniforms.angle2.value = Math.PI / 4
      this.material.uniforms.dispFactor.value = 1

      this.transitionTween = new TWEEN.Tween(this.material.uniforms.dispFactor)
        .to({ value: 0 }, 1400)
        .easing(TWEEN.Easing.Exponential.Out)
        .onUpdate(() => this.render())
        .onComplete(() => {
          this.material.uniforms.texture1.value = this.textures[this.current]
          this.material.uniforms.dispFactor.value = 0
          this.material.uniforms.angle1.value = Math.PI / 4
          this.material.uniforms.angle2.value = (-Math.PI / 4) * 3
          this.render()
        })
        .start()
    } else {
      // FORWARD: Normal flow
      this.material.uniforms.texture1.value = this.textures[from]
      this.material.uniforms.texture2.value = this.textures[to]
      this.material.uniforms.angle1.value = Math.PI / 4
      this.material.uniforms.angle2.value = (-Math.PI / 4) * 3
      this.material.uniforms.dispFactor.value = 0

      this.transitionTween = new TWEEN.Tween(this.material.uniforms.dispFactor)
        .to({ value: 1 }, 1600)
        .easing(TWEEN.Easing.Exponential.Out)
        .onUpdate(() => this.render())
        .onComplete(() => {
          this.material.uniforms.texture1.value = this.textures[this.current]
          this.material.uniforms.dispFactor.value = 0
          this.render()
        })
        .start()
    }
    this.updateGeometry()
  }
}

// LIFECYCLE: Mount
onMounted(async () => {
  await nextTick() // Wait for DOM to render

  // SAFETY: Ensure canvas exists
  if (!canvasEl.value) {
    console.error('Canvas container not found in DOM!')
    return
  }

  // INIT SHADER ENGINE
  changer = new ImageChanger(canvasEl.value, images, dispImage)

  // WAIT FOR TEXTURES
  try {
    await changer.loadedPromise
    console.log('All textures loaded — showing slider!')
    isLoaded.value = true // Hide preloader
  } catch (err) {
    console.error('Texture load failed:', err)
    isLoaded.value = true // Show anyway
  }

  // INIT SPLIDE CAROUSEL
  splide = new Splide(splideEl.value, {
    type: 'loop',
    perPage: 1,
    arrows: false,
    pagination: false,
    drag: false,
  })

  // SYNC SPLIDE → SHADER
  splide.on('move', (newIndex) => {
    currentIndex.value = newIndex
    changer.transition(newIndex)
  })

  splide.mount()

  // TWEEN ANIMATION LOOP
  const animate = () => {
    requestAnimationFrame(animate)
    TWEEN.update()
  }
  animate()
})

// LIFECYCLE: Cleanup
onUnmounted(() => {
  window.removeEventListener('resize', changer?.resize.bind(changer))
  changer?.renderer?.dispose()
  changer?.geometry?.dispose()
  changer?.material?.dispose()
  splide?.destroy()
})
</script>

<style scoped>
/* FULLSCREEN LAYOUT */
.slider-wrapper {
  width: 100vw;
  height: 100vh;
  position: relative;
  overflow: hidden;
}

/* CANVAS POSITIONING */
#canvas-container {
  position: absolute;
  inset: 0;
  z-index: 1;
}
canvas {
  pointer-events: none;
}

/* GLITCH TEXT EFFECT */
.glitch {
  font-family: 'Courier New', monospace;
  font-size: 8rem;
  font-weight: 900;
  color: transparent;
  background: linear-gradient(45deg, #00ff88, #ff00ff, #00ffff);
  background-clip: text;
  -webkit-background-clip: text;
  animation: glitch 3s infinite;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
}

/* ANIMATIONS */
@keyframes glitch {
  0%,
  100% {
    clip-path: inset(0 0 0 0);
    transform: translate(-50%, -50%) skew(0);
  }
  10% {
    clip-path: inset(2% 0 98% 0);
    transform: translate(-50%, -50%) skew(1deg);
  }
  20% {
    clip-path: inset(98% 0 2% 0);
    transform: translate(-50%, -50%) skew(-1deg);
  }
  30% {
    clip-path: inset(50% 0 50% 0);
  }
  40% {
    clip-path: inset(0 98% 0 2%);
  }
  50% {
    clip-path: inset(80% 0 20% 0);
  }
  60% {
    clip-path: inset(20% 0 80% 0);
  }
  70% {
    clip-path: inset(0 0 0 98%);
  }
  80% {
    clip-path: inset(98% 2% 0 0);
  }
  90% {
    clip-path: inset(2% 98% 0 0);
  }
}

@keyframes spin-slow {
  to {
    transform: rotate(360deg);
  }
}
@keyframes scan {
  0% {
    transform: translateX(-100%);
  }
  100% {
    transform: translateX(100%);
  }
}
@keyframes scan-vertical {
  0% {
    transform: translateY(-100%);
  }
  100% {
    transform: translateY(100%);
  }
}

.animate-spin-slow {
  animation: spin-slow 8s linear infinite;
}
.animate-scan {
  animation: scan 4s linear infinite;
}
.animate-scan-vertical {
  animation: scan-vertical 6s linear infinite;
}
</style>
