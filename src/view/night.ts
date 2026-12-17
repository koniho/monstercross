import * as T from 'three'
import { canvasTexture, type XYZ } from './batch.ts'

// The generators, torches and signs don't move. Store their footprints in
// three channels of one floor plan. Moving riders sample it at their own
// world position, including when the trackside photographer takes a shot.
export type Pool = [kind: 'white' | 'fire' | 'neon', x: number, z: number, rx: number, rz: number, strength?: number]
type Surface = 'earth' | 'road' | 'props' | 'crowd' | 'rider'
const shade = {
  earth: 'vec3(.046,.06,.143)',
  road: 'vec3(.21,.24,.40)',
  props: 'vec3(.24,.22,.38)',
  crowd: 'vec3(.32,.31,.48)',
  rider: 'vec3(.96,.95,1.08)',
}

export class NightLight {
  readonly clock = { value: 0 }
  private readonly map: T.CanvasTexture
  private readonly restore: (() => void)[] = []

  constructor(pools: Pool[]) {
    this.map = canvasTexture(1024, 1024, (c) => {
      c.fillStyle = '#000'
      c.fillRect(0, 0, 1024, 1024)
      c.translate(512, 512)
      c.scale(1024 / 210, 1024 / 210)
      c.globalCompositeOperation = 'lighter'
      for (const [kind, x, z, rx, rz, strength = 1] of pools) {
        const color = kind === 'white' ? '#ff0000' : kind === 'fire' ? '#00ff00' : '#0000ff'
        c.save()
        c.translate(x, z)
        c.scale(rx, rz)
        c.globalAlpha = strength
        const grad = c.createRadialGradient(0, 0, 0, 0, 0, 1)
        grad.addColorStop(0, color)
        grad.addColorStop(0.34, color + 'dc')
        grad.addColorStop(0.68, color + '39')
        grad.addColorStop(1, color + '00')
        c.fillStyle = grad
        c.fillRect(-1, -1, 2, 2)
        c.restore()
      }
    })
    this.map.colorSpace = T.NoColorSpace
    this.map.flipY = false
    this.map.anisotropy = 1
  }

  apply(material: T.Material, surface: Surface) {
    const { onBeforeCompile, customProgramCacheKey } = material
    const key = material.customProgramCacheKey() + ':night:' + surface
    material.customProgramCacheKey = () => key
    material.onBeforeCompile = (shader, renderer) => {
      onBeforeCompile.call(material, shader, renderer)
      shader.uniforms.lightPlot = { value: this.map }
      shader.uniforms.burnTime = this.clock
      shader.vertexShader =
        'varying vec3 site;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `
        #include <project_vertex>
        site = cameraPosition + mvPosition.xyz * mat3(viewMatrix);
      `,
        )
      shader.fragmentShader =
        `
        varying vec3 site;
        uniform sampler2D lightPlot;
        uniform float burnTime;
      ` +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        vec3 pool=texture2D(lightPlot,site.xz/210.+.5).rgb;
        float flame=pool.g*(.95+.05*sin(site.z*6.+burnTime*14.+sin(3.*site.x+burnTime*21.)));
        vec3 flood=pool.r*vec3(1.12,1.24,1.36);
        vec3 reflected=flame*vec3(2.47,.49,.052)+pool.b*vec3(.89,.058,.39);
        outgoingLight=outgoingLight*(${shade[surface]}+flood+reflected);
        outgoingLight+=diffuseColor.rgb*(flood*.17+reflected*.14);
        outgoingLight+=flame*flame*vec3(.168,.017,.002);
        ${
          surface === 'rider' || surface === 'crowd'
            ? `
          float rim = pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
          outgoingLight+=rim*(.032*flood+.096*reflected+vec3(.018,.024,.069));
        `
            : ''
        }
        #include <opaque_fragment>
      `,
        )
    }
    material.needsUpdate = true
    this.restore.push(() => {
      material.onBeforeCompile = onBeforeCompile
      material.customProgramCacheKey = customProgramCacheKey
      // A rematch in reverse reuses the rider batches. Drop the old
      // uniforms even if the next shader will have the same program key.
      material.dispose()
    })
  }

  dispose() {
    this.restore.forEach((restore) => restore())
    this.map.dispose()
  }
}

// A single draw for all the light heads, torch jets and their drifting sparks.
// The flames start on the painted top edge. Like the riders, they depth-test
// so a bike cutting in front of the barrier stays fully visible.
export class Burners {
  private readonly centers: number[] = []
  private readonly sizes: number[] = []
  private readonly indices: number[] = []
  private readonly corners: number[] = []
  private add(p: XYZ, w: number, h: number, kind: number) {
    const i = this.centers.length / 3
    for (let j = 0; j < 4; j++) {
      this.centers.push(...p)
      this.sizes.push(w, h, kind, i * 0.317)
      this.corners.push(j === 0 || j === 3 ? -1 : 1, j < 2 ? 0 : 1)
    }
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  flame(p: XYZ, size: number) {
    this.add(p, size * 0.8, size * 1.57, 0)
  }
  lamp(p: XYZ, size: number) {
    this.add(p, size, size * 1.6, 1)
  }
  neon(p: XYZ, size: number) {
    this.add(p, size, size * 1.4, 2)
  }
  build(clock: { value: number }) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.centers, 3))
    g.setAttribute('jet', new T.Float32BufferAttribute(this.sizes, 4))
    g.setAttribute('corner', new T.Float32BufferAttribute(this.corners, 2))
    g.setIndex(this.indices)
    const material = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { clock },
      vertexShader: `
        attribute vec4 jet;
        attribute vec2 corner;
        varying vec4 span;
        void main() {
          vec4 view=modelViewMatrix*vec4(position,1.);
          vec2 offset=corner-vec2(0.,step(.5,jet.z)*.5);
          // A crosswind lays the tips over across the back straight.
          // From overhead a perfectly upright row reads as one solid bar.
          if(isOrthographic && jet.z<.5)offset.x+=(1.24+.4*sin(jet.w*2.))*corner.y;
          view.xy+=offset*jet.xy;
          span=vec4(corner,jet.zw);
          gl_Position=projectionMatrix*view;
        }
      `,
      fragmentShader: `
        uniform float clock;
        varying vec4 span;
        void main() {
          vec3 light;
          if(span.z<.5) {
            float seed=span.w;
            float t=clock*(8.2+sin(seed)*1.6)+seed*6.;
            float y=span.y;
            float x=span.x+y*(.32*sin(8.*y-t*1.22)+.17*sin(y*18.-t*1.45+seed)-.48);
            float lift=.87+.24*sin(t)+.16*sin(1.86*t+seed);
            float heat=1.-y*1.43/lift-abs(x)*2.23 + .082*sin(14.*x+y*12.-t);
            light=vec3(.97,.022,.0001)*smoothstep(-.17,.058,heat);
            light+=vec3(.53,.25,.007)*smoothstep(.21,.29,heat);
            light+=vec3(.54,.56,.20)*smoothstep(.55,.69,heat);
            light+=vec3(.35,.046,.001)*max(0.,1.-length(vec2(span.x,1.9*y)));
            float spark=fract(seed*3.1+clock*(.86+.37*cos(seed)));
            vec2 ember=vec2(x-.39*sin(seed*6.2+spark*3.), y-spark);
            light+=vec3(1.,.54,.09)*(1.-smoothstep(.037,.097,length(ember*vec2(1.,2.))))*(1.-spark);
          }else{
            vec2 q=span.xy*vec2(1.,2.)-vec2(0.,1.);
            float r=length(q);
            float glow=pow(max(0.,1.-r),3.);
            float flare=pow(max(0.,1.-abs(q.y-.13*q.x)),55.)*max(0.,1.-abs(q.x));
            light=span.z>1.5 ? vec3(.98,.035,.38)*(.34*glow+.13*flare) :
              vec3(.64,.84,1.)*(.62*glow+.38*flare+1.4*(1.-smoothstep(.04,.16,r)));
          }
          gl_FragColor=vec4(light,1.);
          #include <colorspace_fragment>
        }
      `,
    })
    const jets = new T.Mesh(g, material)
    jets.renderOrder = 1
    return jets
  }
}
