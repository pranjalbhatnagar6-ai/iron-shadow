import * as THREE from 'three';

export class Renderer {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  moon: THREE.Mesh;
  halo: THREE.Mesh;
  sun: THREE.DirectionalLight;
  stars: THREE.Points;
  embers: THREE.Points;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(65, 1, 0.1, 1500);
    this.scene.add(this.camera);

    this.scene.fog = new THREE.Fog(0x0d2a22, 30, 175);
    this.scene.background = new THREE.Color(0x0d2a22);

    this.scene.add(new THREE.HemisphereLight(0x9dffc8, 0x0c1a10, 1.05));

    this.sun = new THREE.DirectionalLight(0xc8ffe0, 0.8);
    this.sun.position.set(-5, 10, 5);
    this.scene.add(this.sun);

    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(30, 20, 14),
      new THREE.MeshBasicMaterial({ color: 0xcaffd2, fog: false })
    );
    moon.position.set(-90, 90, -600);
    this.camera.add(moon);
    this.moon = moon;

    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(48, 20, 14),
      new THREE.MeshBasicMaterial({ color: 0x39ff7a, transparent: true, opacity: 0.14, fog: false, depthWrite: false })
    );
    halo.position.copy(moon.position);
    this.camera.add(halo);
    this.halo = halo;

    const sp: number[] = [];
    for (let i = 0; i < 260; i++)
      sp.push((Math.random() - 0.5) * 1200, Math.random() * 500 + 30, -300 - Math.random() * 400);
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xd8ffe0, size: 2.2, sizeAttenuation: false, fog: false }));
    this.camera.add(this.stars);

    const ep: number[] = [];
    for (let i = 0; i < 900; i++)
      ep.push((Math.random() - 0.5) * 30, Math.random() * 14, -Math.random() * 3600);
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3));
    this.embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({ color: 0x7dff5a, size: 0.35, transparent: true, opacity: 0.8 }));
    this.scene.add(this.embers);

    this.resize();
  }

  resize() {
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }

  setSunFlicker(intensity: number, haloOpacity: number) {
    this.sun.intensity = intensity;
    (this.halo.material as THREE.MeshBasicMaterial).opacity = haloOpacity;
  }
}
