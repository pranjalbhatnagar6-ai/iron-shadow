// src/entities/burningHeart.ts
// Lightweight port of the Burning Solid Anatomical Heart reference.
// Geometry, shader materials, and the 150 ember positions are built once;
// tick() only updates existing uniforms and typed-array entries.
import * as THREE from 'three';

export interface BurningHeart {
  group: THREE.Group;
  light: THREE.PointLight;
  tick(dt: number, time: number): void;
}

const flameVertex = `
varying vec2 vUv;
uniform float uTime;
uniform float uSeed;
void main() {
  vUv = uv;
  vec3 pos = position;
  float sway = sin(uTime * 3.1 + uv.y * 5.2 + uSeed) * 0.22 * pow(uv.y, 1.35);
  pos.x += sway;
  pos.z += cos(uTime * 2.5 + uv.y * 4.4 + uSeed) * 0.15 * pow(uv.y, 1.35);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}`;
const flameFragment = `
varying vec2 vUv;
uniform float uTime;
uniform float uSeed;
uniform float uIntensity;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y); }
float fbm(vec2 p) { float v=0.0, a=0.5; for(int i=0;i<4;i++){v+=a*noise(p);p*=2.05;a*=0.5;} return v; }
void main() {
  vec2 uv=vUv; float d=abs(uv.x-.5)*2.0;
  float n=fbm(vec2(uv.x*3.2+uSeed,uv.y*2.5-uTime*2.3));
  float fade=smoothstep(0.0,.18,uv.y)*smoothstep(1.0,.18,uv.y);
  float width=mix(.95,.22,pow(uv.y,.85));
  float alpha=smoothstep(width,.04,d+(n-.45)*.68)*fade*uIntensity;
  if(alpha<.01) discard;
  vec3 c=mix(vec3(.96,.28,.02),vec3(1,.68,.12),smoothstep(.15,.55,alpha));
  c=mix(c,vec3(1,.96,.72),smoothstep(.55,.92,alpha));
  gl_FragColor=vec4(c,clamp(alpha*.74,0.,.92));
}`;

export function makeBurningHeart(): BurningHeart {
  const group = new THREE.Group();
  const muscle = new THREE.MeshStandardMaterial({ color: 0x8e1e14, emissive: 0x2d0703, emissiveIntensity: .32, metalness: .16, roughness: .28 });
  const vessel = new THREE.MeshStandardMaterial({ color: 0xb89c82, emissive: 0x220c05, emissiveIntensity: .22, metalness: .22, roughness: .25 });
  const atrium = new THREE.MeshStandardMaterial({ color: 0x6e1710, emissive: 0x220502, emissiveIntensity: .25, metalness: .18, roughness: .32 });
  const coronary = new THREE.MeshStandardMaterial({ color: 0xf6c989, emissive: 0x7c3305, emissiveIntensity: .45, metalness: .35, roughness: .3 });
  const tube = (points: THREE.Vector3[], radius: number, mat: THREE.Material, segments = 24) => group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), segments, radius, 12, false), mat));

  const vg = new THREE.SphereGeometry(.95, 32, 24);
  const p = vg.attributes.position;
  for (let i=0;i<p.count;i++) { let x=p.getX(i), y=p.getY(i), z=p.getZ(i); const taper=y<0?1+y*.52:1-y*.08; x*=taper*.94; z*=taper*.8; y*=1.3; if(y<0)x+=Math.pow(Math.abs(y),1.3)*.24; z-=Math.exp(-Math.pow(x-.08-y*.14,2)*18)*(z>0?.07:.035); p.setXYZ(i,x,y,z); }
  vg.computeVertexNormals(); const vm=new THREE.Mesh(vg,muscle); vm.position.set(0,-.35,0); vm.rotation.z=.22; group.add(vm);
  const ra=new THREE.Mesh(new THREE.SphereGeometry(.49,24,16),atrium); ra.scale.set(.95,1.15,.88); ra.position.set(-.62,.26,-.05); group.add(ra);
  const la=new THREE.Mesh(new THREE.SphereGeometry(.45,24,16),atrium); la.scale.set(1,.95,.92); la.position.set(.54,.38,-.22); group.add(la);
  tube([new THREE.Vector3(.05,.15,.18),new THREE.Vector3(-.08,.84,.22),new THREE.Vector3(.18,1.25,.05),new THREE.Vector3(.42,1.05,-.28),new THREE.Vector3(.32,.45,-.52)],.23,vessel,40);
  tube([new THREE.Vector3(-.02,1.05,.14),new THREE.Vector3(-.12,1.58,.15)],.115,vessel,16);
  tube([new THREE.Vector3(.15,1.22,.06),new THREE.Vector3(.16,1.68,.05)],.095,vessel,16);
  tube([new THREE.Vector3(.31,1.15,-.1),new THREE.Vector3(.4,1.56,-.14)],.1,vessel,16);
  tube([new THREE.Vector3(-.22,.12,.35),new THREE.Vector3(.18,.62,.44),new THREE.Vector3(.68,.8,.2),new THREE.Vector3(.92,.78,.05)],.195,vessel,28);
  tube([new THREE.Vector3(-.58,.28,-.05),new THREE.Vector3(-.62,.92,-.04),new THREE.Vector3(-.65,1.38,-.05)],.175,vessel,20);
  const coronaryPaths = [[[-.08,.18,.78],[.05,-.22,.82],[.18,-.68,.67],[.3,-1.1,.38],[.34,-1.36,.14]], [[.05,-.22,.82],[.34,-.35,.74],[.58,-.58,.47]], [[.18,-.68,.67],[.42,-.82,.52],[.56,-.96,.26]], [[-.08,.18,.78],[-.38,-.08,.7],[-.56,-.45,.5]]];
  coronaryPaths.forEach((a, i) => tube(a.map(v=>new THREE.Vector3(v[0],v[1],v[2])), i===0?.025:.014, coronary, 20));

  const flames = new THREE.Group();
  const specs = [[-.15,2.3,0,2.2,3.3,1.2],[.2,2.5,-.1,2,3.6,4.5],[-.35,1.98,.15,1.8,2.7,8.1],[.1,2.1,.1,2.4,3,12.4],[-.52,.78,.25,1.5,2.2,15.8],[.48,.68,.22,1.5,2.1,19.3]];
  const flameMats: THREE.ShaderMaterial[]=[];
  specs.forEach(s=>{const m=new THREE.ShaderMaterial({uniforms:{uTime:{value:0},uSeed:{value:s[5]},uIntensity:{value:1}},vertexShader:flameVertex,fragmentShader:flameFragment,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}); flameMats.push(m); const f=new THREE.Mesh(new THREE.PlaneGeometry(s[3],s[4],10,18),m); f.position.set(s[0],s[1],s[2]); f.rotation.y=s[5]; flames.add(f);});
  group.add(flames);

  const count=150, positions=new Float32Array(count*3), speeds=new Float32Array(count), phases=new Float32Array(count);
  for(let i=0;i<count;i++){positions[i*3]=(Math.random()-.5)*2.4;positions[i*3+1]=(Math.random()-.3)*4.6;positions[i*3+2]=(Math.random()-.5)*2.2;speeds[i]=.6+Math.random()*1.4;phases[i]=Math.random()*Math.PI*2;}
  const eg=new THREE.BufferGeometry(); eg.setAttribute('position',new THREE.BufferAttribute(positions,3));
  const embers=new THREE.Points(eg,new THREE.PointsMaterial({color:0xffd27a,size:.055,transparent:true,opacity:.88,blending:THREE.AdditiveBlending,depthWrite:false})); flames.add(embers);
  const light=new THREE.PointLight(0xff7b24,5,12,1.6); light.position.set(0,2.4,.8); group.add(light);

  return { group, light, tick(dt,time) { const pulse=Math.exp(-Math.pow(((time*1.05)%1-.14)*14,2))+Math.exp(-Math.pow(((time*1.05)%1-.30)*16,2))*.65; const scale=1+pulse*.036; flames.scale.setScalar(scale); light.intensity=3.4+pulse*2.1; flameMats.forEach(m=>{m.uniforms.uTime.value=time;m.uniforms.uIntensity.value=1;}); for(let i=0;i<count;i++){const j=i*3;positions[j+1]+=dt*speeds[i]*.9;positions[j]+=Math.sin(time*2+phases[i])*dt*.18;positions[j+2]+=Math.cos(time*1.7+phases[i])*dt*.14;if(positions[j+1]>3.6){positions[j+1]=-.8+Math.random()*.8;positions[j]=(Math.random()-.5)*1.4;positions[j+2]=(Math.random()-.5)*1.2;}} eg.attributes.position.needsUpdate=true; } };
}
