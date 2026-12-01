import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { scenicFinishes, type ScenicShape } from '../../utils/scenicCatalog';
import { scenicAssetLimit, type ScenicObject } from '../../utils/scenery';

const stageWidth = 20;
const stageDepth = 14;
export { stageWidth, stageDepth };

const defaultShapes: Record<ScenicObject['kind'], ScenicShape> = {
  wall: 'flat', tower: 'tower', platform: 'rostrum', water: 'pond', tree: 'tree',
  door: 'arch', curtain: 'curtain', camera: 'camera', light: 'spotlight', prop: 'crate',
};

export function disposeModel(model: T.Object3D) {
  const textures = new Set<T.Texture>();
  model.traverse((child) => {
    if (!(child instanceof T.Mesh || child instanceof T.Line || child instanceof T.Points)) return;
    child.geometry.dispose();
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of materials) {
      for (const value of Object.values(material)) if (value instanceof T.Texture) textures.add(value);
      material.dispose();
    }
  });
  for (const texture of textures) {
    if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap) texture.image.close();
    texture.dispose();
  }
}

export function createModel(item: ScenicObject): T.Group {
  const model = new T.Group();
  const finish = scenicFinishes[item.finish ?? -1];
  const material = new T.MeshStandardMaterial({ color: item.color, roughness: finish?.[2] ?? .72, metalness: finish?.[3] ?? .04 });
  const trim = new T.MeshStandardMaterial({ color: new T.Color(item.color).multiplyScalar(.55), roughness: .75 });
  function part(geometry: T.BufferGeometry, x: number, y: number, z: number, darker = false) {
    const mesh = new T.Mesh(geometry, darker ? trim : material);
    mesh.position.set(x, y, z);
    model.add(mesh);
    return mesh;
  }
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, dark = false) =>
    part(new T.BoxGeometry(w, h, d), x, y, z, dark);
  const cylinder = (y: number, radius: number, h: number, top = radius, dark = false) =>
    part(new T.CylinderGeometry(top, radius, h, 24), 0, y, 0, dark);
  const frame = (lintel = true) => {
    for (const x of [-.4, .4]) box(x, .45, 0, .16, .9, .35);
    if (lintel) box(0, .92, 0, .96, .16, .35);
  };
  const legs = (y: number, h: number) => {
    for (const x of [-.38, .38]) for (const z of [-.38, .38]) box(x, y, z, .12, h, .12, true);
  };
  const tripod = () => {
    for (let index = 0; index < 3; index++) {
      const angle = index * Math.PI * 2 / 3;
      const foot = new T.Vector3(Math.cos(angle) * .44, 0, Math.sin(angle) * .44);
      const joint = new T.Vector3(0, .70, 0);
      const mid = foot.clone().add(joint).multiplyScalar(.5);
      const leg = part(new T.CylinderGeometry(.025, .038, foot.distanceTo(joint), 8), mid.x, mid.y, mid.z, true);
      leg.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), joint.sub(foot).normalize());
    }
  };

  switch (item.shape ?? defaultShapes[item.kind]) {
    case 'flat': box(0, .5, 0, 1, 1, .15); break;
    case 'pillar': cylinder(.5, .36, 1, .30); cylinder(.07, .5, .14, .5, true); cylinder(.94, .48, .12, .48, true); break;
    case 'arch':
      frame(false);
      for (let index = 0; index < 9; index++) {
        const a = index * Math.PI / 8;
        box(Math.cos(a) * .4, .86 + Math.sin(a) * .39, 0, .16, .18, .35).rotation.z = a;
      }
      break;
    case 'doorway': frame(); break;
    case 'stairs':
      for (let index = 0; index < 5; index++) box(0, (index + 1) / 10, .4 - index * .2, 1, (index + 1) / 5, .2, index % 2 === 0);
      break;
    case 'ramp': {
      const profile = new T.Shape();
      profile.moveTo(-.5, 0); profile.lineTo(.5, 0); profile.lineTo(-.5, 1); profile.closePath();
      const ramp = new T.ExtrudeGeometry(profile, { depth: 1, bevelEnabled: false });
      ramp.rotateY(Math.PI / 2);
      part(ramp, -.5, 0, 0);
      break;
    }
    case 'rostrum': box(0, .43, 0, .92, .86, .92, true); box(0, .92, 0, 1, .16, 1); break;
    case 'drum': cylinder(.43, .45, .86); cylinder(.93, .5, .14, .5, true); break;
    case 'tower': cylinder(.34, .39, .68, .35); cylinder(.82, .5, .36, 0, true); break;
    case 'battlement':
      box(0, .38, 0, 1, .76, .28);
      for (const x of [-.41, -.14, .14, .41]) box(x, .87, 0, .16, .22, .28, true);
      break;
    case 'tree':
      cylinder(.32, .09, .64, .064, true);
      part(new T.SphereGeometry(.46, 16, 12), 0, .69, 0);
      break;
    case 'fir':
      cylinder(.22, .085, .44, .06, true);
      for (let index = 0; index < 3; index++) cylinder(.42 + index * .20, .46 - index * .09, .44, 0);
      break;
    case 'rock':
      part(new T.DodecahedronGeometry(.48, 0), 0, .36, 0).rotation.z = .3;
      break;
    case 'planter':
      cylinder(.18, .36, .36, .46, true);
      for (const x of [-.22, 0, .22]) part(new T.IcosahedronGeometry(.25, 1), x, .49 + (.22 - Math.abs(x)), 0);
      break;
    case 'pond': cylinder(.04, .50, .08); break;
    case 'fountain':
      cylinder(.12, .5, .24, .5, true); cylinder(.25, .43, .05);
      cylinder(.45, .09, .44, .09, true); cylinder(.70, .23, .09, .29); cylinder(.89, .033, .32);
      break;
    case 'bench':
      legs(.22, .44); box(0, .48, 0, 1, .12, 1);
      for (const x of [-.38, .38]) box(x, .69, -.41, .12, .53, .12, true);
      box(0, .84, -.41, 1, .21, .12);
      break;
    case 'table': legs(.42, .84); box(0, .9, 0, 1, .13, 1); break;
    case 'barrel': cylinder(.5, .39, 1, .4); cylinder(.24, .43, .08, .43, true); cylinder(.75, .43, .08, .43, true); break;
    case 'curtain':
      for (let index = 0; index < 16; index++) box((index - 7.5) / 16, .5, Math.cos(index * 1.6) * .12, .072, 1, .18, index % 2 === 0);
      break;
    case 'truss':
      frame();
      for (const x of [-.4, .4]) for (let index = 0; index < 4; index++) {
        box(x, .12 + index * .22, .22, .19, .055, .09, true).rotation.z = index % 2 ? .7 : -.7;
      }
      break;
    case 'spotlight':
      tripod(); cylinder(.75, .07, .25, .07, true);
      part(new T.CylinderGeometry(.25, .18, .32, 20), 0, .94, 0).rotation.x = Math.PI / 2;
      break;
    case 'camera':
      tripod(); box(0, .83, 0, .46, .26, .40);
      part(new T.CylinderGeometry(.16, .11, .30, 16), 0, .82, .29, true).rotation.x = Math.PI / 2;
      break;
    default:
      box(0, .5, 0, .92, .92, .92);
      for (const y of [.10, .90]) box(0, y, 0, 1, .12, 1, true);
  }
  return model;
}

export async function parseScenicAsset(asset: NonNullable<ScenicObject['asset']>) {
  const bytes = Uint8Array.from(atob(asset.data), (character) => character.charCodeAt(0));
  if (!bytes.length || bytes.length > scenicAssetLimit) throw new Error('El modelo rebasa el tamaño permitido.');
  let model: T.Object3D;
  if (asset.format === 'obj') {
    model = new OBJLoader().parse(new TextDecoder().decode(bytes));
  } else {
    const manager = new T.LoadingManager();
    manager.setURLModifier((url) => {
      if (!/^(blob:|data:)/i.test(url)) throw new Error('El modelo contiene recursos externos.');
      return url;
    });
    const header = new DataView(bytes.buffer);
    if (bytes.length < 20 || header.getUint32(0, true) !== 0x46546c67 ||
        header.getUint32(4, true) !== 2 || header.getUint32(8, true) !== bytes.length ||
        header.getUint32(16, true) !== 0x4e4f534a || header.getUint32(12, true) > bytes.length - 20) {
      throw new Error('El archivo debe ser un GLB 2.0 válido.');
    }
    const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + header.getUint32(12, true))));
    if ([...(json.buffers ?? []), ...(json.images ?? [])].some((resource) => typeof resource.uri === 'string')) {
      throw new Error('El modelo debe contener sus recursos dentro del GLB.');
    }
    model = (await new GLTFLoader(manager).parseAsync(bytes.buffer, '')).scene;
  }
  const bounds = new T.Box3().setFromObject(model);
  if (bounds.isEmpty() || ![...bounds.min.toArray(), ...bounds.max.toArray()].every(Number.isFinite)) {
    disposeModel(model);
    throw new Error('El archivo no contiene geometría válida.');
  }
  return model;
}

export function fitScenicModel(model: T.Object3D) {
  const bounds = new T.Box3().setFromObject(model);
  const center = bounds.getCenter(new T.Vector3());
  const size = bounds.getSize(new T.Vector3());
  model.position.sub(new T.Vector3(center.x, bounds.min.y, center.z));
  const normalized = new T.Group();
  normalized.add(model);
  normalized.scale.set(1 / Math.max(size.x, .01), 1 / Math.max(size.y, .01), 1 / Math.max(size.z, .01));
  return normalized;
}
