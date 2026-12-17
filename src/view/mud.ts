import * as T from 'three'
import type { Course } from '../game/course.ts'
import { mudColumns, mudRows, type MudTracks } from '../game/mud.ts'

// Only update the small pressure texture when a tyre has rolled across
// a new row. Keep the large illustrated course texture untouched.
export function mudPrint(material: T.MeshLambertMaterial, course: Course) {
  const rows = mudRows(course)
  const data = new Uint8Array(rows * mudColumns)
  const pressure = new T.DataTexture(data, mudColumns, rows, T.RedFormat)
  pressure.wrapT = T.RepeatWrapping
  pressure.minFilter = pressure.magFilter = T.LinearFilter
  material.customProgramCacheKey = () => 'wet-peat'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.traffic = { value: pressure }
    shader.uniforms.trackLength = { value: course.length }
    shader.fragmentShader =
      `
      uniform sampler2D traffic;
      uniform float trackLength;
    ` +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec2 tyre = vec2(vMapUv.x,1.-vMapUv.y);
      float depth=texture2D(traffic,tyre).r;
      if(depth>.008){
        // Use the original clay and puddles as pigment. Shallow tracks
        // turn brown. Repeated passes cut a deep, damp centre with light
        // catching on the churned lip. Marks stay in world coordinates.
        float m = tyre.y*trackLength;
        float x = tyre.x*11.;
        float torn = sin(m*17.+x*31.) * sin(x*29.-m*7.);
        float p = clamp(depth*(1.+.113*torn),0.,1.);
        float cut=smoothstep(.015,.69,p);
        float left=texture2D(traffic,tyre-vec2(.014,0.)).r;
        float right=texture2D(traffic,tyre+vec2(.014,0.)).r;
        float lip=smoothstep(.033,.195,left-right);
        float gleam=smoothstep(.54,.96,sin(m*3.8+x*9.+torn*.64));
        float wet=smoothstep(.54,.9,depth);
        vec3 base=diffuseColor.rgb;
        vec3 clay=base*vec3(.16,.11,.17)+vec3(.007,.003,.005);
        vec3 packed=mix(base,clay,cut);
        packed+=vec3(.27,.135,.054)*lip*(.24+.76*gleam);
        packed+=vec3(.06,.047,.043)*wet*gleam*gleam;
        // Let the cross-course remount tape show through.
        diffuseColor.rgb=mix(packed,base,smoothstep(.29,.54,base.g));
      }
    `,
      )
  }
  let active: MudTracks | undefined,
    revision = -1
  return {
    update(mud: MudTracks) {
      if (active === mud && revision === mud.revision) return
      active = mud
      revision = mud.revision
      data.set(mud.depth)
      pressure.needsUpdate = true
    },
    dispose() {
      pressure.dispose()
    },
  }
}
