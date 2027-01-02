// المصباح في يد اللاعب (منظور أول): نموذج خفيف مرتبط بالكاميرا، لا يشارك في شعاع التفاعل
import * as THREE from './three.module.min.js';
import { bake } from './props.js';

const POWER = 17;

export function createFlashlightRig(camera, light) {
  const rig = new THREE.Group();       // موضع اليد على الشاشة
  const model = new THREE.Group();     // حركة المشي والنظر
  rig.add(model); camera.add(rig);
  rig.visible = false;

  const metal = new THREE.MeshPhongMaterial({ color: 0x4a4d50, emissive: 0x0d0e10, specular: 0x998866, shininess: 45 });
  const brass = new THREE.MeshPhongMaterial({ color: 0x8a6c35, emissive: 0x160f04, specular: 0xffe0a0, shininess: 60 });
  const glove = new THREE.MeshLambertMaterial({ color: 0x5a3d2a, emissive: 0x160e08 });
  const sleeve = new THREE.MeshLambertMaterial({ color: 0x1f2422, emissive: 0x070807 });
  const lens = new THREE.MeshBasicMaterial({ color: 0x222018 });

  const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); model.add(m); return m;
  };
  // الجسم: مقطع دوراني يشير نحو -Z
  const profile = [[0, -0.062], [0.013, -0.062], [0.0145, -0.056], [0.012, -0.052], [0.012, 0.012], [0.0135, 0.016], [0.0135, 0.022],
    [0.021, 0.04], [0.023, 0.058], [0.022, 0.062], [0.018, 0.062]].map(([r, y]) => new THREE.Vector2(r, y));
  add(new THREE.LatheGeometry(profile, 14), metal, 0, 0, 0, -Math.PI / 2);
  for (const z of [0.035, 0.028, 0.021]) add(new THREE.TorusGeometry(0.0126, 0.0012, 5, 14), brass, 0, 0, z);
  add(new THREE.TorusGeometry(0.0215, 0.0022, 6, 16), brass, 0, 0, -0.062);
  add(new THREE.BoxGeometry(0.006, 0.004, 0.014), brass, 0, 0.0135, -0.002);
  const glass = add(new THREE.CircleGeometry(0.019, 16), lens, 0, 0, -0.0615, 0, Math.PI, 0);
  glass.userData.keep = true;
  // اليد: راحة وأربع أصابع ملتفة وإبهام وساعد
  add(new THREE.CapsuleGeometry(0.018, 0.03, 3, 8), glove, 0.007, -0.018, 0.022, Math.PI / 2);
  for (let i = 0; i < 4; i++) add(new THREE.TorusGeometry(0.0168, 0.0064, 6, 12, Math.PI * 1.3), glove, 0, 0, 0.002 + i * 0.0108, 0, 0, Math.PI * 0.85);
  add(new THREE.CapsuleGeometry(0.0062, 0.022, 3, 8), glove, -0.006, 0.0145, 0.022, Math.PI / 2, 0, -0.2);
  // الساعد يبدأ من المعصم وينزل نحو اللاعب (الطرف الضيق عند اليد)
  add(new THREE.CylinderGeometry(0.018, 0.029, 0.15, 10), sleeve, 0.036, -0.061, 0.102, -1.05, 0, 0.35);
  bake(model);
  model.traverse((o) => { o.castShadow = o.receiveShadow = false; o.raycast = () => {}; });

  let carried = false, on = false, equip = 0, switchT = 1, swayX = 0, swayY = 0;

  /** يضبط موضع اليد حسب أبعاد الشاشة: أسفل اليمين دون تغطية المنتصف أو الأزرار */
  function layout() {
    const d = 0.2, hh = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * d, hw = hh * camera.aspect;
    const tall = camera.aspect < 1;
    let x = hw * 0.38, y = -hh * 0.68, scale = 0.78;
    if (tall) {
      // بالطول: يتّسع المصباح للفراغ بين العصا (150 بكسل) والأزرار (90 بكسل)، فيصغر على الشاشات الضيقة
      scale = 0.35 * THREE.MathUtils.clamp((innerWidth - 250) / (0.17 * innerHeight), 0.5, 1);
      const px = innerWidth / 2 + 30 - 0.046 * innerHeight * (scale / 0.35);
      x = hw * (px / innerWidth * 2 - 1); y = -hh * 0.52;
    }
    rig.position.set(x, y, -d);
    rig.scale.setScalar(scale);
    rig.rotation.set(0.2, 0.3, tall ? -0.28 : 0);     // بالطول: الساعد ينزل بين العصا والأزرار
    light.position.set(x * 0.8, y * 0.8, -d - 0.05);
    light.target.position.set(0, 0, -6);
  }

  return {
    object: rig, layout,
    set(isCarried, isOn, snap = false) {
      if (isOn !== on && !snap) switchT = 0;
      if (isCarried && !carried) equip = snap ? 1 : 0;
      carried = isCarried; on = isOn; rig.visible = carried;
      if (snap) { switchT = 1; swayX = swayY = 0; }
      this.update(0, 0, 0, 0);
    },
    update(dt, walk, lookX, lookY) {
      equip = Math.min(1, equip + dt * 2.2);
      switchT = Math.min(1, switchT + dt * 5);
      const k = Math.min(1, dt * 10);
      swayX += (THREE.MathUtils.clamp(lookX * 0.00025, -0.008, 0.008) - swayX) * k;
      swayY += (THREE.MathUtils.clamp(lookY * 0.00025, -0.008, 0.008) - swayY) * k;
      const drop = (1 - equip) ** 2;
      model.position.set(swayX + Math.sin(walk) * 0.0022, -swayY - Math.abs(Math.cos(walk)) * 0.0028 - drop * 0.09, 0);
      model.rotation.x = -drop * 0.9 - Math.sin(switchT * Math.PI) * 0.07;
      // ومضة قصيرة عند التشغيل
      const gain = !on ? 0 : switchT < 0.45 ? (switchT < 0.2 ? 0.9 : 0.25) : 1;
      light.intensity = POWER * gain * (carried ? 1 : 0);
      lens.color.setHex(on && gain > 0.5 ? 0xfff1c4 : 0x222018);
    },
  };
}
