// Sky: two HDRIs are baked into one equirect (clear golden gradient + sunset clouds), sun raised to our elevation.
import { THREE, U, HAZE_GLSL, SUN_AZ, SUN_EL, sunDir, glv, assetURL } from './core.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

export async function buildSky(renderer, scene) {
  const ld = new HDRLoader(); ld.setDataType?.(THREE.HalfFloatType);
  const [base, cloud] = await Promise.all(['hilly_terrain_01', 'grasslands_sunset'].map(n => ld.loadAsync(assetURL(`hdr/${n}.hdr`))));
  for (const t of [base, cloud]) { t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; }
  const rt = new THREE.WebGLRenderTarget(4096, 2048, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
  const bake = new THREE.ShaderMaterial({ depthTest: false, uniforms: { A: { value: base }, B: { value: cloud }, uGround: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 vUv; uniform sampler2D A,B; uniform float uGround; ${HAZE_GLSL}
      float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ float s=0.,a=.5; for(int i=0;i<6;i++){ s+=a*n2(p); p=mat2(1.62,1.18,-1.18,1.62)*p+3.1; a*=.5; } return s; }
      float den(vec2 p){ vec2 w=vec2(fb(p*.9+7.),fb(p*.9+31.)); float big=fb(p*.28+2.); return smoothstep(.50,.78,fb(p+w*.9)+ (big-.5)*.75); }
      void main(){ float az=(vUv.x-.5)*6.2831853, el=(vUv.y-.5)*3.14159265;
        vec3 d=vec3(cos(el)*cos(az),sin(el),cos(el)*sin(az));
        float s=max(dot(d,${glv(sunDir)}),0.); float u=(az-(${SUN_AZ.toFixed(5)})+0.6259)/6.2831853+.5;
        float e=max(el,0.0); float k=mix(0.1994/${SUN_EL.toFixed(5)},1.,smoothstep(${SUN_EL.toFixed(5)},1.2,e));
        vec3 a=texture2D(A,vec2(u,max(e*k,.075)/3.14159265+.5)).rgb; a=min(a,vec3(1.7));
        vec3 g=texture2D(B,vec2(u,e/3.14159265+.5)).rgb; float gl=dot(g,vec3(.2126,.7152,.0722));
        float m=smoothstep(1.75,1.15,g.b/max(g.r,.001))*smoothstep(.07,.30,e)*(1.-.92*pow(s,1.6));
        vec3 cl=(.52+.80*smoothstep(.7,2.4,gl))*mix(vec3(1.12,.94,.90),vec3(1.75,1.05,.66),.12+.88*pow(s,2.5));
        float al=dot(a,vec3(.2126,.7152,.0722)); a=mix(vec3(al),a,1.3)*mix(vec3(.80,.94,1.20),vec3(1.10,.80,.68),.12+.8*pow(s,3.))*(1.-.30*pow(s,2.));
        vec3 c=a;
        vec2 cp=d.xz/(max(d.y,0.)+.16)*1.05+vec2(3.7,1.2); vec2 sdv=normalize(vec2(${sunDir.x.toFixed(4)},${sunDir.z.toFixed(4)}));
        float dn=den(cp), dl=den(cp+sdv*.22)*.6+den(cp+sdv*.5)*.4; float lit=exp(-dl*1.7-dn*.35);
        vec3 cs=mix(vec3(.40,.44,.60),vec3(.80,.56,.50),pow(s,2.)), cb=mix(vec3(1.30,1.06,.92),vec3(2.3,1.42,.80),pow(s,2.5)); vec3 cc=mix(cs,cb,lit); cc+=vec3(1.,.66,.34)*pow(s,14.)*(1.-dn)*1.4;
        float ci=smoothstep(.45,.85,fb(vec2(dot(cp,vec2(.8,.6))*.5,dot(cp,vec2(-.6,.8))*2.6)+fb(cp)*.8))*.32; c=mix(c,mix(vec3(1.05,.92,.90),vec3(1.9,1.2,.75),pow(s,2.)),ci*smoothstep(.08,.35,d.y));
        c=mix(c,cc,dn*smoothstep(.035,.20,d.y)*.93);
        vec3 grd=mix(vec3(.10,.115,.05),vec3(.26,.2,.1),.5+.5*dot(normalize(vec3(d.x,0.,d.z)+1e-4),-normalize(vec3(${sunDir.x.toFixed(4)},0.,${sunDir.z.toFixed(4)}))));
        if(uGround>.5) c=mix(c,grd,smoothstep(.01,-.12,el));
        gl_FragColor=vec4(c,1.); }` });
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bake); q.frustumCulled = false;
  renderer.setRenderTarget(rt); renderer.render(q, cam);
  // environment light, with ground bounce below the horizon
  const rt2 = new THREE.WebGLRenderTarget(512, 256, { type: THREE.HalfFloatType, depthBuffer: false }); rt2.texture.mapping = THREE.EquirectangularReflectionMapping;
  bake.uniforms.uGround.value = 1; renderer.setRenderTarget(rt2); renderer.render(q, cam); renderer.setRenderTarget(null);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(rt2.texture).texture; pm.dispose(); rt2.dispose(); base.dispose(); cloud.dispose(); bake.dispose();

  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, uniforms: { T: { value: rt.texture }, ...U },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform sampler2D T; uniform float uTime,uGlare; ${HAZE_GLSL}
      void main(){ vec3 d=normalize(vD); float u=atan(d.z,d.x)/6.2831853+.5, v=asin(clamp(d.y,-1.,1.))/3.14159265+.5;
        vec3 c=textureGrad(T,vec2(u,v),vec2(.0004,0.),vec2(0.,.0004)).rgb;
        float s=max(dot(d,${glv(sunDir)}),0.);
        c=mix(c*.80,hazeColor(d),.94*exp(-max(d.y,0.)*13.));
        c+=uGlare*vec3(1.,.72,.40)*(pow(s,12.)*.10+pow(s,110.)*.30+pow(s,900.)*1.6)+vec3(1.,.82,.58)*smoothstep(.99972,.99988,s)*26.;
        gl_FragColor=vec4(c,1.); }` });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat); mesh.frustumCulled = false; mesh.renderOrder = 10; mesh.layers.enable(1); scene.add(mesh);
  return { mesh };
}

export function buildLights(scene) {
  const key = new THREE.DirectionalLight(new THREE.Color(1, .68, .37), 8.6), dyn = new THREE.DirectionalLight('#000', 0);
  for (const l of [dyn, key]) { l.position.copy(sunDir).multiplyScalar(400); l.layers.enable(1); scene.add(l, l.target); }
  const a = key.shadow.camera; a.left = -190; a.right = 190; a.top = 105; a.bottom = -62; a.near = 50; a.far = 800; key.shadow.autoUpdate = false; key.shadow.bias = -.0004; key.shadow.normalBias = .18; key.shadow.radius = 2.2;
  const b = dyn.shadow.camera; b.near = 10; b.far = 800; dyn.shadow.bias = -.00025; dyn.shadow.normalBias = .028; dyn.shadow.radius = 1.6;
  scene.environmentIntensity = .56; const sk = new THREE.HemisphereLight('#6d9ae6', '#4a4a3a', .85); sk.layers.enable(1); scene.add(sk);
  const r = new THREE.Vector3(), up = new THREE.Vector3(), f = new THREE.Vector3(); r.set(sunDir.z, 0, -sunDir.x).normalize(); up.crossVectors(sunDir, r).normalize();
  return { key, dyn,
    setQuality(q) { for (const [l, w, h] of [[key, q.bake, q.bake / 2], [dyn, q.shadow, q.shadow]]) { l.castShadow = q.shadow > 0; if (l.shadow.mapSize.x !== w) { l.shadow.mapSize.set(w, h); l.shadow.map?.dispose(); l.shadow.map = null; } } const R = q.shadow > 2048 ? 60 : 44; b.left = b.bottom = -R; b.right = b.top = R; this.R = R; this.n = q.shadow; b.updateProjectionMatrix(); },
    // keep the riders' shadow map centred ahead of the camera, snapped to texels so it does not shimmer
    follow(cam) { f.set(0, 0, -1).applyQuaternion(cam.quaternion).multiplyScalar(this.R * .62).add(cam.position); const t = 2 * this.R / this.n; const x = Math.round(f.dot(r) / t) * t, y = Math.round(f.dot(up) / t) * t, z = f.dot(sunDir);
      dyn.target.position.set(0, 0, 0).addScaledVector(r, x).addScaledVector(up, y).addScaledVector(sunDir, z); dyn.position.copy(dyn.target.position).addScaledVector(sunDir, 400); } };
}
