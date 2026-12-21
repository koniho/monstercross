import * as T from 'three'
import { randomSource, TAU } from '../game/math.ts'
import { Batch, canvasTexture, type XYZ } from './batch.ts'
import { Burners } from './night.ts'
import { marquee, palm, skyline } from './vegas.ts'

// Sample the original mesh coordinates. The jacket stretches with every
// breath, so even its scale would slide the pattern across the fabric.
export function muddyKit(kit: Batch) {
  const dirt = canvasTexture(384, 384, (c) => {
    const rand = randomSource(984)
    c.fillStyle = '#000'
    c.fillRect(0, 0, 384, 384)
    for (let i = 0; i < 145; i++) {
      const x = 384 * rand(),
        y = 384 * rand()
      const r = 1.6 + 11 * rand() ** 3
      for (let n = 0; n < 21; n++) {
        const a = TAU * rand(),
          d = r * rand() ** 2 * 3.2
        const size = 0.49 + r * rand() ** 3 * 0.83
        c.fillStyle = n % 4 ? '#ef6151' : '#ffa581'
        c.beginPath()
        c.ellipse(x + d * Math.cos(a), y + d * Math.sin(a), size, size * 0.76, a, 0, TAU)
        c.fill()
      }
    }
  })
  dirt.wrapS = dirt.wrapT = T.RepeatWrapping
  const material = kit.material
  material.defines = { ...material.defines, RIDER_MASK: 1 }
  const ink = material.onBeforeCompile
  material.customProgramCacheKey = () => 'reunion-mud'
  material.onBeforeCompile = (shader, renderer) => {
    ink.call(material, shader, renderer)
    shader.uniforms.splash = { value: dirt }
    shader.vertexShader =
      'varying vec3 stain;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec2 cloth = vec2(position.z * .25 + position.x * .195, position.y * .81 - position.x * .105);
      stain.xy = cloth + instanceColor.rg * vec2(7.71, 2.3) + instanceColor.b * vec2(.71, 1.43);
      // Extra dirt on the boots. Spare small details like eyes and fingertips.
      float low = 1. - smoothstep(.85, 2.35, instanceMatrix[3].y);
      float radius = max(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz));
      stain.z = (.67 + .49 * low) * smoothstep(.09, .21, radius);
    `,
      )
    shader.fragmentShader =
      'uniform sampler2D splash; varying vec3 stain;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec3 fleck = texture2D(splash,stain.xy).rgb;
      vec3 dirt = mix(vec3(.075,.027,.016),vec3(.38,.157,.067),fleck.g * 2.);
      diffuseColor.rgb = mix(diffuseColor.rgb,dirt,min(1.,stain.z * fleck.r));
    `,
      )
  }
  return dirt
}

function infield() {
  return canvasTexture(1536, 1024, (c) => {
    const rand = randomSource(269)
    const color = c.createRadialGradient(768, 523, 80, 768, 510, 710)
    color.addColorStop(0, '#af6b4c')
    color.addColorStop(0.52, '#794346')
    color.addColorStop(1, '#1c1833')
    c.fillStyle = color
    c.fillRect(0, 0, 1536, 1024)
    for (let i = 0; i < 13500; i++) {
      c.fillStyle = ['#ffbb8c32', '#190d2244', '#2e10244c', '#fd7b9221'][i % 4]
      c.fillRect(1536 * rand(), 1024 * rand(), rand() ** 4 * 18 + 1, rand() * 4 + 0.4)
    }
    // Two sets of knobby tyre tracks curve around the empty infield.
    for (let i = 0; i < 4; i++) {
      c.save()
      c.translate(695, 660 + i * 48)
      c.rotate(0.09 - i * 0.122)
      for (let j = -110; j < 110; j++) {
        const rise = Math.sin(j * 0.037) * 39
        c.fillStyle = '#2e162773'
        c.fillRect(j * 9, rise, 7, 5)
        c.fillRect(j * 9 + 3, rise - 5, 5, 4)
        c.fillRect(j * 9 - 2, rise + 5, 4, 4)
      }
      c.restore()
    }
  })
}

// Reuse the actual night course scenery. Only the infield behind the
// empty tape is needed, leaving the race renderer free to warm Chicago.
export function afterHours(scene: T.Scene) {
  const b = new Batch(false)
  const neon = new Batch(false, new T.MeshBasicMaterial())
  const glow = new Burners()
  scene.fog = new T.Fog(0x3f2554, 22, 101)
  const sky = canvasTexture(512, 512, (c) => {
    const dusk = c.createLinearGradient(0, 0, 0, 512)
    dusk.addColorStop(0, '#060525')
    dusk.addColorStop(0.43, '#29133f')
    dusk.addColorStop(0.6, '#9c3b63')
    dusk.addColorStop(0.78, '#471b49')
    c.fillStyle = dusk
    c.fillRect(0, 0, 512, 512)
    const rand = randomSource(146)
    c.fillStyle = '#ffc9b373'
    for (let i = 0; i < 151; i++) c.fillRect(rand() * 512, rand() * 256, rand() + 0.2, 0.95)
  })
  scene.background = sky
  const ground = new T.Mesh(new T.PlaneGeometry(42, 28), new T.MeshBasicMaterial({ map: infield() }))
  ground.rotation.x = -Math.PI / 2
  b.box('#492837', 0, -0.12, -32, 180, 0.22, 80)
  b.push(11, 0, 0)
  neon.push(11, 0, 0)
  skyline(b, neon, glow)
  b.pop()
  neon.pop()
  for (const [x, z, h] of [
    [-15, -7, 1.71],
    [-9, -24, 1.45],
    [18, -20, 2.21],
    [15, -7, 1.36],
    [24, -12, 1.9],
  ])
    palm(b, x, 0, z, h)
  for (let j = -8; j <= 8; j++) {
    const x = j * 3.4
    for (const [z, h] of [
      [-5, 1.42],
      [-19, 1.18],
    ]) {
      b.box('#181324', x, h / 2, z, 0.113, h, 0.113)
      b.box('#ffc966', x, h, z, 0.145, 0.124, 0.145)
      for (let k = 0; k < 4; k++) {
        b.box(
          (j + k) % 2 ? '#f9ceb0' : '#ea3154',
          x + k * 0.85 + 0.425,
          h - 0.17 - (k === 1 || k === 2 ? 0.064 : 0),
          z,
          0.86,
          0.168,
          0.038,
          0,
          0,
          (k - 1.5) * 0.059,
        )
      }
    }
    b.box('#221a32', x, 1.51, -13, 3.39, 2.98, 0.42)
    neon.box(j % 2 ? '#19cbcb' : '#ef355e', x, 2.95, -12.75, 3.37, 0.094, 0.065)
  }
  const sign = new T.Mesh(
    new T.PlaneGeometry(6.9, 3.45),
    new T.MeshBasicMaterial({ map: marquee(), alphaTest: 0.42 }),
  )
  sign.position.set(-9.56, 6.95, -8)
  for (const side of [-1, 1]) {
    const x = sign.position.x + side * 1.41
    b.box('#181624', x, 3.4, -8.22, 0.25, 6.62, 0.28)
    neon.box('#52e3f4', x, 3.4, -8.06, 0.09, 6.62, 0.08)
    glow.neon([sign.position.x + side * 3, 6.98, -7.96], 1.55)
  }
  // The volunteers have left one sagging strand of work lights on.
  let last: XYZ | undefined
  for (let j = -14; j <= 14; j++) {
    const p: XYZ = [j * 1.46, 8.59 + j * j * 0.018 + j * 0.025, -5.68 + j * 0.21]
    if (last) b.beam('#171124', last, p, 0.032)
    last = p
    b.box('#1b192d', p[0], p[1] - 0.089, p[2], 0.094, 0.19, 0.096)
    neon.ball('#ffe2af', p[0], p[1] - 0.23, p[2], 0.087, 0.113, 0.087)
    glow.lamp([p[0], p[1] - 0.23, p[2]], 0.85)
  }
  const jets = glow.build({ value: 0 })
  b.end()
  neon.end()
  scene.add(ground, b, neon, jets, sign)
  return () => {
    b.dispose()
    neon.dispose()
    sky.dispose()
    jets.geometry.dispose()
    jets.material.dispose()
    for (const m of [sign, ground]) {
      m.geometry.dispose()
      m.material.map?.dispose()
      m.material.dispose()
    }
  }
}
