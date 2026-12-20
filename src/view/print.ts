import * as T from 'three'

// Use Lambert's directional irradiance (including cast shadows), but print
// the albedo in discrete bands. Keep the warm key and blue fill at dusk.
export function celMaterial(material: T.Material) {
  const cut = material.onBeforeCompile.bind(material)
  material.onBeforeCompile = (shader, renderer) => {
    cut(shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float lit = dot(reflectedLight.directDiffuse,vec3(1.)) / max(0.003,dot(diffuseColor.rgb,vec3(1.)));
      float facing = dot(normal,isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition));
      float band1 = smoothstep(.058,.078,lit);
      float band2 = smoothstep(.34,.367,lit);
      float band3 = smoothstep(.608,.63,lit);
      vec3 shadow = vec3(.154,.185,.237);
      vec3 pigment = mix(shadow, vec3(.497,.483,.545), band1);
      pigment = mix(pigment,vec3(.99,.951,.82),band2);
      pigment = mix(pigment,vec3(1.19,1.116,.98),band3);
      vec3 keyColor = (reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)
        / max(vec3(.001),diffuseColor.rgb);
      vec3 tint = keyColor / max(.01,dot(keyColor,vec3(.3333)));
      outgoingLight = diffuseColor.rgb * pigment * mix(vec3(1.),tint,.84);
      outgoingLight *= .16+.84*smoothstep(.075,.112,abs(facing));
      // A strip of reflected sky makes black rubber read against ink.
      outgoingLight += vec3(.015,.023,.033) * step(.39,lit) * (1.-smoothstep(.033,.09,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))));
      #include <opaque_fragment>
      #ifdef RIDER_MASK
        gl_FragColor.a = 0.;
      #endif
    `,
    )
  }
  material.customProgramCacheKey = () => cut.name + ':comic-cel'
}

const inks = `
varying vec2 coord;
uniform sampler2D paints;
uniform sampler2D depths;
uniform vec2 pixel;
uniform vec2 clipPlanes;
uniform vec2 fogRange;
uniform float perspective;
uniform float closeUp;
uniform float density;
uniform float wet;
uniform float dusk;
uniform float night;

float grain(vec2 p) {
  vec3 t = fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
  t += dot(t,t.yzx + 19.19);
  return fract((t.x+t.y)*t.z);
}

float distanceToEye(vec2 coord) {
  float d = texture2D(depths,coord).r;
  float n=clipPlanes.x, f=clipPlanes.y;
  return mix(mix(n,f,d), (n*f)/max(.00001,f-(f-n)*d),perspective);
}

float luma(vec3 p) { return dot(p,vec3(.29,.58,.13)); }

// Hold open the shadows in dark clothing. The original bands of the cel
// shader carry the detail when there is less than a pixel per ink stroke.
vec3 riderColor(vec3 s) {
  vec3 ink = vec3(.054,.052,.089);
  vec3 warm = vec3(1.,.972,.912);
  vec3 paint = mix(vec3(luma(s)),s,1.08);
  return mix(ink,warm,clamp(paint*1.06,0.,1.));
}
`

// Silkscreen cutouts. Resolve the colour before drawing an outside keyline.
// A depth break inside the silhouette gets only a thin seam, so spokes,
// faces and fabric stay distinct even on a phone-sized podium.
const portrait =
  inks +
  `
void main() {
  vec2 dx = vec2(pixel.x,0.) * density;
  vec2 dy = vec2(0.,pixel.y) * density;
  vec4 color = texture2D(paints,coord);
  float a = color.a;
  vec4 cover = vec4(texture2D(paints,coord+dx).a, texture2D(paints,coord-dx).a,
                    texture2D(paints,coord+dy).a, texture2D(paints,coord-dy).a);
  float outline = max(max(cover.x,cover.y),max(cover.z,cover.w));
  float alpha = a+(1.-a)*outline*.91;
  if (alpha < .004) discard;
  vec3 p = riderColor(sRGBTransferOETF(vec4(color.rgb/max(.005,a),1.)).rgb);
  vec4 depth = vec4(distanceToEye(coord+dx),distanceToEye(coord-dx),
                    distanceToEye(coord+dy),distanceToEye(coord-dy));
  vec4 gaps = smoothstep(vec4(.14),vec4(.49),abs(depth-distanceToEye(coord)));
  float seam = max(max(gaps.x,gaps.y),max(gaps.z,gaps.w));
  vec3 ink = vec3(.052,.045,.074);
  p = mix(p,ink,seam*(.21+.22*closeUp));
  // Larger portraits still have a dry two-colour screen in the shadows.
  vec2 page = gl_FragCoord.xy/density;
  float tone = 1.-smoothstep(.18,.55,luma(p));
  float hatch=1.-smoothstep(.15,1.,abs(mod(page.x+.75*page.y,5.)-2.5));
  p = mix(p,ink,closeUp*tone*hatch*.28);
  p += (grain(gl_FragCoord.xy)-.5)*(.012+closeUp*.037);
  gl_FragColor = vec4(mix(ink,p,a/alpha),alpha);
}
`

const plate =
  inks +
  `
uniform bool softenRiders;
void main() {
  // All marks are fixed to the printed page. Static noise avoids temporal
  // shimmer on slow frames, and the live depth buffer keeps outlines true.
  vec2 page=gl_FragCoord.xy/density;
  float speck=grain(floor(gl_FragCoord.xy));
  float fibre=grain(floor(page*.53));
  vec2 warp=vec2(speck-.5,fibre-.5);
  vec4 center=texture2D(paints,coord);
  float rider=(1.-center.a)*(1.-closeUp);
  vec2 uv=coord+warp*pixel*(.48+.38*closeUp)*(1.-rider);
  vec4 color=texture2D(paints,uv);
  vec3 p=sRGBTransferOETF(color).rgb;

  float stroke=(.64+closeUp*.46+fibre*.43)*density;
  vec2 dx=vec2(pixel.x*stroke,0.);
  vec2 dy=vec2(0.,pixel.y*stroke);
  float d=distanceToEye(uv);
  vec4 edges=vec4(distanceToEye(uv+dx),distanceToEye(uv-dx),distanceToEye(uv+dy),distanceToEye(uv-dy));
  vec4 gaps=abs(edges-vec4(d));
  float diff=max(max(gaps.x,gaps.y),max(gaps.z,gaps.w));
  float scale=mix(.59,.112,closeUp)*mix(1.,clamp(d*.064,.55,3.0),perspective*closeUp);
  // Ink the near silhouette. Fade its key line along with the colour of
  // distant trees, especially when looking down from a mountain.
  float mist=smoothstep(fogRange.x,fogRange.y,min(d,min(min(edges.x, edges.y),min(edges.z,edges.w))));
  float contour=smoothstep(scale*.5,scale*1.42,diff);
  // Ink interior lines (workwear seams, tape or wheel rims) more
  // lightly than silhouettes. Ignore fine noise on the painted road.
  vec4 east=texture2D(paints,uv+dx), west=texture2D(paints,uv-dx);
  vec4 north=texture2D(paints,uv+dy), south=texture2D(paints,uv-dy);
  vec3 da=east.rgb-west.rgb, db=north.rgb-south.rgb;
  float edge=smoothstep(.28,.85,max(abs(luma(da)),abs(luma(db))));
  float line=max(contour,edge*(.36+.16*closeUp))*(1.-.96*mist);

  // Slight colour separation, a warm paper base and a strong key plate.
  float lum=luma(p);
  vec3 news=mix(vec3(.995,.911,.755),vec3(1.,.99,1.),night);
  vec3 black=mix(vec3(.048,.059,.075),vec3(.009,.014,.056),night);
  p=mix(vec3(lum),p,1.045);
  p=clamp((p-.502)*1.149+.494,0.,1.);
  p=mix(black,news,p);
  p+=vec3(.018,.001,-.007)*(1.-night);
  p+=da*vec3(.10,-.024,-.11);
  p=mix(p,p*vec3(.82,.95,1.18),wet);
  // Preserve the cool grass in the shadows under the warm Iowa sun.
  p=mix(p,p*vec3(.956,1.032,1.097)+vec3(.01,.015,.042)*(1.-lum),dusk);

  // Coarse Ben Day dots and two torn linescreen angles in the shadows.
  float shade=1.-smoothstep(.16,.71,lum);
  vec2 dotUV=mat2(.866,.50,-.50,.866)*page/4.72;
  float dotDistance=length(fract(dotUV+warp*.054)-.5);
  float dots=1.-smoothstep(.132+.16*shade,.245+.19*shade,dotDistance);
  // Unevenly spaced pen strokes thin out at the ends. Let a second set
  // break across the darkest areas to give cloth and terrain deeper blacks.
  float brush=sin(page.x*.048+page.y*.022)*1.8+sin(page.y*.014)*3.1;
  float rough=sin(page.x*.084)*.51 + warp.x*.88 + brush;
  float hatch=1.-smoothstep(.074,.93,abs(mod(page.x+.78*page.y+rough,4.86)-2.43));
  float cross=1.-smoothstep(.15,1.12,abs(mod(page.x-.54*page.y+rough,6.88)-3.44));
  float cut=clamp(.36+.31*brush+speck*.7,.02,1.);
  float pattern=dots*(.061+.168*shade)+hatch*shade*.73*cut+cross*shade*shade*.54;
  p=mix(p,black,pattern*(.49+.51*closeUp));
  line*=(1.-.13*step(.86,speck))*(1.-night*.78*smoothstep(.62,.95,lum));
  p=mix(p,black,line*(.74+.16*closeUp));
  p+=(speck-.5)*.069+(fibre-.5)*.042;
  p=mix(p,news,step(.9935,speck)*.31);
  p=mix(p,black,(1.-step(.005,speck))*.41);
  // Preserve the full printed texture on the course and close photographs.
  // Small riders keep their colour blocks with a fine depth outline.
  vec3 jersey=riderColor(sRGBTransferOETF(center).rgb);
  // Without multisampling, reuse the four ink samples above. The rider
  // mask has zero alpha. Average kit and scenery separately so grass and
  // dirt don't bleed through the spokes or wash out a dark jacket.
  float area=clamp(4.-(east.a+west.a+north.a+south.a),0.,4.);
  if (softenRiders && area>.03) {
    vec3 ground=east.rgb*east.a+west.rgb*west.a+north.rgb*north.a+south.rgb*south.a;
    vec3 kit=(east.rgb+west.rgb+north.rgb+south.rgb-ground)/area;
    float outside=1.-area*.25;
    vec3 border=ground/max(4.-area,.001);
    vec3 inner=mix(center.rgb,kit,.18);
    vec3 rim=mix(center.rgb,border,outside*.11);
    jersey=mix(riderColor(sRGBTransferOETF(vec4(inner,1.)).rgb),
               riderColor(sRGBTransferOETF(vec4(rim,1.)).rgb),outside*.36);
    vec3 ink=mix(black,riderColor(sRGBTransferOETF(vec4(kit,1.)).rgb),.72);
    p=mix(p,ink,(1.-rider)*min(area*.118,.45));
  }
  jersey=mix(jersey,black,line*.19);
  gl_FragColor=vec4(mix(p,jersey,rider*.94),1.);
}
`

/** One full-screen pass for the 3D art. Interface text is printed afterwards. */
export class PrintPass {
  readonly target = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
    colorSpace: T.SRGBColorSpace,
    samples: 4,
  })
  private readonly scene = new T.Scene()
  private readonly camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly uniforms = {
    paints: { value: this.target.texture },
    depths: { value: this.target.depthTexture },
    pixel: { value: new T.Vector2() },
    clipPlanes: { value: new T.Vector2() },
    fogRange: { value: new T.Vector2() },
    perspective: { value: 0 },
    closeUp: { value: 0 },
    softenRiders: { value: false },
    density: { value: 1 },
    wet: { value: 0 },
    dusk: { value: 0 },
    night: { value: 0 },
  }
  private readonly cutout: boolean
  constructor(cutout = false) {
    this.cutout = cutout
    const shader = new T.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: cutout,
      depthTest: false,
      depthWrite: false,
      vertexShader: `
        varying vec2 coord;
        void main(){ coord=uv; gl_Position=vec4(position.xy,0.,1.); }
      `,
      fragmentShader: cutout ? portrait : plate,
    })
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), shader)
    quad.frustumCulled = false
    this.scene.add(quad)
  }

  draw(
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    camera: T.PerspectiveCamera | T.OrthographicCamera,
    close: number,
    weather: string,
    width: number,
    height: number,
    output: T.WebGLRenderTarget | null = null,
  ) {
    const ratio = output ? 1 : renderer.getPixelRatio()
    const w = Math.max(1, Math.round(width * ratio)),
      h = Math.max(1, Math.round(height * ratio))
    // Resolve the small inset/podium at up to 2x for thin geometry. Avoid
    // enlarging the full-screen race buffer or an already dense display.
    const samples = this.cutout && !close && w * h <= 210000 && ratio <= 1.25 ? 2 : 1
    this.target.setSize(w * samples, h * samples)
    const u = this.uniforms
    u.pixel.value.set(1 / w, 1 / h)
    u.clipPlanes.value.set(camera.near, camera.far)
    if (scene.fog instanceof T.Fog) u.fogRange.value.set(scene.fog.near, scene.fog.far)
    else u.fogRange.value.set(camera.far, camera.far + 1)
    u.perspective.value = Number(camera instanceof T.PerspectiveCamera)
    u.closeUp.value = close
    u.softenRiders.value = !this.cutout && !output && this.target.samples === 0 && close < 0.01
    u.density.value = Math.min(1.65, Math.max(1, ratio * 0.88))
    u.wet.value = Number(weather === 'Rain')
    u.dusk.value = Number(weather === 'Sunset')
    u.night.value = Number(weather === 'Night')
    renderer.setRenderTarget(this.target)
    renderer.setClearColor(0x000000, 0)
    renderer.clear()
    renderer.render(scene, camera)
    renderer.setRenderTarget(output)
    renderer.render(this.scene, this.camera)
    if (output) renderer.setRenderTarget(null)
  }
}
