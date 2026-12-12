// Post: HDR scene -> bloom + sun shafts -> tone map (AgX) + grade. Own small pipeline, cheaper than EffectComposer.
import { THREE, sunDir } from './core.js';
const VS = 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
export function buildPost(renderer) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
  const sm = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vUv;\n' + fs, uniforms: u, depthTest: false, depthWrite: false });
  const V = v => ({ value: v }), v2 = () => ({ value: new THREE.Vector2() });
  const down = sm(`uniform sampler2D t; uniform vec2 px; uniform float first;
    vec3 s(vec2 o){ vec3 c=texture2D(t,vUv+o*px).rgb; if(first>.5){ c=min(c,vec3(40.)); float b=max(c.r,max(c.g,c.b)); float k=clamp(b-1.0,0.,1.6); c*=max(k*k/3.2,b-1.8)/max(b,1e-4); c/=1.+.12*max(c.r,max(c.g,c.b)); } return c; }
    void main(){ vec3 c=s(vec2(0.))*.125; c+=(s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)))*.125; c+=(s(vec2(-2.,0.))+s(vec2(2.,0.))+s(vec2(0.,2.))+s(vec2(0.,-2.)))*.0625+(s(vec2(-2.,-2.))+s(vec2(2.,-2.))+s(vec2(-2.,2.))+s(vec2(2.,2.)))*.03125; gl_FragColor=vec4(c,1.); }`, { t: V(null), px: v2(), first: V(0) });
  const up = sm(`uniform sampler2D t; uniform vec2 px; uniform float w; vec3 s(float x,float y){return texture2D(t,vUv+vec2(x,y)*px).rgb;}
    void main(){ vec3 c=s(0.,0.)*4.+(s(-1.,0.)+s(1.,0.)+s(0.,1.)+s(0.,-1.))*2.+s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.); gl_FragColor=vec4(c/16.*w,1.); }`, { t: V(null), px: v2(), w: V(1) });
  up.blending = THREE.CustomBlending; up.blendSrc = up.blendDst = THREE.OneFactor; up.blendEquation = THREE.AddEquation; up.transparent = true;
  const mask = sm(`uniform sampler2D t,d; uniform vec2 sun; uniform float asp; void main(){ float z=texture2D(d,vUv).r; vec2 q=(vUv-sun)*vec2(asp,1.); float f=exp(-dot(q,q)*5.); vec3 c=min(texture2D(t,vUv).rgb,vec3(3.)); gl_FragColor=vec4(z>.99999?c*f:vec3(0.),1.); }`, { t: V(null), d: V(null), sun: v2(), asp: V(1) });
  const ray = sm(`uniform sampler2D t; uniform vec2 sun; uniform float len; void main(){ vec2 st=(sun-vUv)*len/12.; vec2 p=vUv; vec3 c=vec3(0.); float w=1.,n=0.; for(int i=0;i<12;i++){ c+=texture2D(t,p).rgb*w; n+=w; w*=.94; p+=st; } gl_FragColor=vec4(c/n,1.); }`, { t: V(null), sun: v2(), len: V(.9) });
  const final = sm(`uniform sampler2D t,b,r; uniform vec2 res; uniform float bloom,rays,boost,time,flash,fxaa,exposure,calm; uniform vec3 flashCol;
    vec3 agx(vec3 v){ v=mat3(0.842479062253094,0.0423282422610123,0.0423756549057051,0.0784335999999992,0.878468636469772,0.0784336,0.0792237451477643,0.0791661274605434,0.879142973793104)*v;
      v=clamp((log2(max(v,vec3(1e-10)))+12.47393)/16.5,0.,1.); vec3 x2=v*v,x4=x2*x2; v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232;
      float l=dot(v,vec3(.2126,.7152,.0722)); v=pow(max(v,vec3(0.)),vec3(1.32)); l=dot(v,vec3(.2126,.7152,.0722)); v=l+1.26*(v-l);
      return mat3(1.19687900512017,-0.0528968517574562,-0.0529716355144438,-0.0980208811401368,1.15190312990417,-0.0980434501171241,-0.0990297440797205,-0.0989611768448433,1.15107367264116)*v; }
    float h(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
    vec3 sc(vec2 u){ return texture2D(t,u).rgb; }
    float lm(vec3 c){ c=c/(1.+c); return dot(c,vec3(.3,.59,.11)); }
    void main(){ vec2 dv=vUv-.5; float rr=dot(dv,dv); vec3 c;
      if(boost>.004){ float k=boost*smoothstep(.03,.42,rr)*.085, j=h(gl_FragCoord.xy); c=vec3(0.); for(int i=0;i<7;i++) c+=min(sc(vUv-dv*k*(float(i)+j)/7.),vec3(8.)); c/=7.; }
      else if(fxaa>.5){ vec2 p=1./res; vec3 m=sc(vUv); float a=lm(sc(vUv+vec2(-p.x,-p.y))),b2=lm(sc(vUv+vec2(p.x,-p.y))),c2=lm(sc(vUv+vec2(-p.x,p.y))),d=lm(sc(vUv+p)),e=lm(m); vec2 g=vec2(-((a+b2)-(c2+d)),(a+c2)-(b2+d)); float rd=max((a+b2+c2+d)*.03125,.0078); g=clamp(g/(min(abs(g.x),abs(g.y))+rd),-8.,8.)*p; vec3 A=.5*(sc(vUv-g/6.)+sc(vUv+g/6.)); vec3 B=A*.5+.25*(sc(vUv-g*.5)+sc(vUv+g*.5)); float lb=lm(B),mn=min(e,min(min(a,b2),min(c2,d))),mx=max(e,max(max(a,b2),max(c2,d))); c=lb<mn||lb>mx?A:B; }
      else c=sc(vUv);
      c+=texture2D(b,vUv).rgb*bloom; c+=texture2D(r,vUv).rgb*vec3(1.,.70,.44)*rays; c+=flashCol*flash*(.15+rr);
      c*=exposure*(1.-smoothstep(.16,.62,rr)*.34)*mix(vec3(1.),vec3(.86,.88,.93),calm);
      c=agx(c); c=mix(c,c*c*(3.-2.*c),.42);
      float l=dot(c,vec3(.3,.59,.11)); c+=mix(vec3(-.014,.000,.026),vec3(.026,.002,-.020),smoothstep(.04,.75,l));
      c+=(h(gl_FragCoord.xy+fract(time)*61.)-.5)/200.;
      gl_FragColor=vec4(clamp(c,0.,1.),1.); }`,
    { t: V(null), b: V(null), r: V(null), res: v2(), bloom: V(.5), rays: V(0), boost: V(0), time: V(0), flash: V(0), flashCol: V(new THREE.Color()), fxaa: V(0), exposure: V(1.20), calm: V(0) });
  let scene, mips = [], rm, rr2, Q, W = 1, H = 1;
  const draw = (m, rt, clear = true) => { quad.material = m; renderer.setRenderTarget(rt); renderer.autoClear = clear; renderer.render(quad, cam); renderer.autoClear = true; };
  const sv = new THREE.Vector3(), fw = new THREE.Vector3();
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
  return { final,
    setSize(w, h, q) { W = w; H = h; Q = q; scene?.dispose(); mips.forEach(m => m.dispose()); rm?.dispose(); rr2?.dispose();
      const hf = { type: THREE.HalfFloatType, depthBuffer: false };
      scene = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: q.samples, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
      mips = []; for (let i = 0; i < q.bloom; i++) mips.push(new THREE.WebGLRenderTarget(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)), hf));
      rm = new THREE.WebGLRenderTarget(w >> 2, h >> 2, hf); rr2 = new THREE.WebGLRenderTarget(w >> 2, h >> 2, hf);
      final.uniforms.res.value.set(w, h); final.uniforms.fxaa.value = q.samples ? 0 : 1; },
    target: () => scene,
    render(camera, time) {
      down.uniforms.first.value = 1; let src = scene; for (const m of mips) { down.uniforms.t.value = src.texture; down.uniforms.px.value.set(1 / src.width, 1 / src.height); draw(down, m); down.uniforms.first.value = 0; src = m; }
      for (let i = mips.length - 1; i > 0; i--) { up.uniforms.t.value = mips[i].texture; up.uniforms.px.value.set(1 / mips[i].width, 1 / mips[i].height); up.uniforms.w.value = .85; draw(up, mips[i - 1], false); }
      const u = final.uniforms; u.t.value = scene.texture; u.b.value = mips[0].texture; u.bloom.value = .15; u.time.value = time; u.r.value = black; u.rays.value = 0;
      if (Q.rays) { fw.set(0, 0, -1).applyQuaternion(camera.quaternion); const facing = fw.dot(sunDir); sv.copy(sunDir).multiplyScalar(1000).add(camera.position).project(camera);
        if (facing > .15) { const k = THREE.MathUtils.smoothstep(facing, .15, .75); mask.uniforms.t.value = scene.texture; mask.uniforms.d.value = scene.depthTexture; mask.uniforms.asp.value = W / H; const s = mask.uniforms.sun.value.set(sv.x * .5 + .5, sv.y * .5 + .5); draw(mask, rm);
          ray.uniforms.sun.value.copy(s); ray.uniforms.t.value = rm.texture; ray.uniforms.len.value = .75; draw(ray, rr2); ray.uniforms.t.value = rr2.texture; ray.uniforms.len.value = .22; draw(ray, rm); u.r.value = rm.texture; u.rays.value = .34 * k * (1 - .6 * u.calm.value); } }
      draw(final, null);
    } };
}
