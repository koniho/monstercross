import * as T from 'three'
import type { Course } from '../game/course.ts'
import { mudColumns, mudRows, type MudTracks } from '../game/mud.ts'

// Only update the small pressure texture when a tyre has rolled across
// a new row. Keep the large illustrated course texture untouched.
export function mudPrint(material: T.MeshLambertMaterial, course: Course) {
  const rows = mudRows(course)
  const columns = mudColumns(course)
  const data = new Uint8Array(rows * columns)
  const pressure = new T.DataTexture(data, columns, rows, T.RedFormat)
  pressure.wrapT = T.RepeatWrapping
  pressure.minFilter = pressure.magFilter = T.LinearFilter
  // The two soils share one texture upload. Only the pigment changes.
  const pits = course.segments.flatMap(({ start, surface }, i) =>
    surface === 'sand' ? [new T.Vector2(start, course.segments[i + 1]?.start ?? course.length)] : [],
  )
  const sand = course.field
    ? 'true'
    : pits.map((_, i) => `(m>=pits[${i}].x && m<pits[${i}].y)`).join(' || ') || 'false'
  material.customProgramCacheKey = () => 'tyre-marks-' + (course.field ? 'field' : pits.length)
  material.onBeforeCompile = (shader) => {
    shader.uniforms.traffic = { value: pressure }
    shader.uniforms.trackLength = { value: course.length }
    shader.uniforms.pits = { value: pits }
    shader.fragmentShader =
      `
      uniform sampler2D traffic;
      uniform float trackLength;
      ${pits.length ? `uniform vec2 pits[${pits.length}];` : ''}
    ` +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec2 tyre = ${course.field ? 'vec2(1.-vMapUv.y,vMapUv.x-.5)' : 'vec2(vMapUv.x,1.-vMapUv.y)'};
      float depth=texture2D(traffic,tyre).r;
      if(depth>.008){
        // Use the original clay and puddles as pigment. Shallow tracks
        // turn brown. Repeated passes cut a deep, damp centre with light
        // catching on the churned lip. Marks stay in world coordinates.
        float m = tyre.y*trackLength;
        float x = tyre.x*${course.field ? '64.' : '11.'};
        float torn = sin(m*17.+x*31.) * sin(x*29.-m*7.);
        float p = clamp(depth*(1.+.113*torn),0.,1.);
        float cut=smoothstep(.015,.69,p);
        vec2 stepAcross=vec2(${course.field ? '.003' : '.014'},0.);
        float left=texture2D(traffic,tyre-stepAcross).r;
        float right=texture2D(traffic,tyre+stepAcross).r;
        float lip=smoothstep(.033,.195,left-right);
        float gleam=smoothstep(.54,.96,sin(m*3.8+x*9.+torn*.64));
        float wet=smoothstep(.54,.9,depth);
        vec3 base=diffuseColor.rgb;
        if (${sand}) {
          // A dark compressed tread with broken, sunlit edges. Leave
          // the yellow-and-black seam at the beach exit readable.
          vec3 track=base*vec3(.37,.22,.21);
          vec3 ridge=vec3(.33,.175,.039)*lip*(.5+.5*gleam);
          vec3 grit=mix(base,track,cut)+ridge;
          diffuseColor.rgb=mix(base,grit,smoothstep(.01,.045,base.b));
        } else {
        vec3 clay=base*vec3(.16,.11,.17)+vec3(.007,.003,.005);
        vec3 packed=mix(base,clay,cut);
        packed+=vec3(.27,.135,.054)*lip*(.24+.76*gleam);
        packed+=vec3(.06,.047,.043)*wet*gleam*gleam;
        // Let the cross-course remount tape show through.
        diffuseColor.rgb=mix(packed,base,smoothstep(.29,.54,base.g));
        }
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
