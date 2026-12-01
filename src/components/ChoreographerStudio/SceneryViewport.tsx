import { useEffect, useRef, useState } from 'react';
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { isScenicObjectActive, scenicObjectElevation, type ScenicObject } from '../../utils/scenery';
import { createModel, disposeModel, fitScenicModel, parseScenicAsset, stageDepth, stageWidth } from './scenicModels';

type Props = {
  objects: ScenicObject[];
  selectedId?: string;
  time: number;
  duration: number;
  onSelect: (id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
};

interface SceneModel {
  group: T.Group;
  source: ScenicObject;
  disposed: boolean;
}

export default function SceneryViewport(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const reset = useRef<() => void>(() => {});
  const [error, setError] = useState('');

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({ antialias: true });
    } catch {
      setError('Este navegador no pudo inicializar WebGL. Puedes editar los objetos en Planta 2D.');
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    element.append(renderer.domElement);
    const scene = new T.Scene();
    scene.background = new T.Color('#151b25');
    const camera = new T.PerspectiveCamera(42, 1, .1, 140);
    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = true;
    orbit.minDistance = 3;
    orbit.maxDistance = 60;
    orbit.maxPolarAngle = Math.PI / 2 - .05;
    reset.current = () => {
      camera.position.set(17, 15, 21);
      orbit.target.set(0, .8, 0);
      orbit.update();
    };
    reset.current();
    const floor = new T.Mesh(new T.BoxGeometry(stageWidth, .14, stageDepth),
      new T.MeshStandardMaterial({ color: '#303c4b', roughness: .92 }));
    floor.position.y = -.074;
    const grid = new T.GridHelper(stageWidth, 20, '#77919c', '#465563');
    grid.position.y = .005;
    grid.scale.z = stageDepth / stageWidth;
    const frontMark = new T.Mesh(new T.BoxGeometry(stageWidth, .022, .04), new T.MeshBasicMaterial({ color: '#d9f788' }));
    frontMark.position.set(0, .015, stageDepth / 2);
    const keyLight = new T.DirectionalLight('#fff0d5', 2.2);
    keyLight.position.set(-7, 14, 10);
    const fillLight = new T.DirectionalLight('#a9c4ff', .85);
    fillLight.position.set(8, 7, -9);
    scene.add(floor, grid, frontMark, keyLight, fillLight, new T.HemisphereLight('#d3e4ff', '#575062', 1.8));

    const root = new T.Group();
    scene.add(root);
    const gizmo = new TransformControls(camera, renderer.domElement);
    gizmo.setMode('translate');
    gizmo.showY = false;
    scene.add(gizmo.getHelper());
    gizmo.addEventListener('dragging-changed', (event) => { orbit.enabled = !event.value; });
    gizmo.addEventListener('mouseUp', () => {
      const group = gizmo.object;
      if (!group) return;
      latest.current.onMove(group.userData.id, Math.min(1, Math.max(0, group.position.x / stageWidth + .5)),
        Math.min(1, Math.max(0, group.position.z / stageDepth + .5)));
    });

    const models = new Map<string, SceneModel>();
    const removeModel = (entry: SceneModel) => {
      entry.disposed = true;
      if (gizmo.object === entry.group) gizmo.detach();
      root.remove(entry.group);
      disposeModel(entry.group);
    };
    const modelChanged = (a: ScenicObject, b: ScenicObject) => a.kind !== b.kind || a.shape !== b.shape ||
      a.finish !== b.finish || a.color !== b.color || a.asset?.data !== b.asset?.data || a.asset?.format !== b.asset?.format;
    const populate = (entry: SceneModel) => {
      const asset = entry.source.asset;
      if (!asset) {
        entry.group.add(fitScenicModel(createModel(entry.source)));
        return;
      }
      parseScenicAsset(asset).then((model) => {
        if (entry.disposed) disposeModel(model);
        else entry.group.add(fitScenicModel(model));
      }).catch(() => {
        if (!entry.disposed) entry.group.add(fitScenicModel(createModel(entry.source)));
      });
    };
    let previous: Props | undefined;
    const sync = (current: Props) => {
      const ids = new Set(current.objects.map(({ id }) => id));
      for (const [id, entry] of models) {
        if (!ids.has(id)) { removeModel(entry); models.delete(id); }
      }
      for (const item of current.objects) {
        let entry = models.get(item.id);
        if (!entry || modelChanged(entry.source, item)) {
          if (entry) removeModel(entry);
          const group = new T.Group();
          group.userData.id = item.id;
          entry = { group, source: item, disposed: false };
          root.add(group);
          models.set(item.id, entry);
          populate(entry);
        }
        const { group } = entry;
        entry.source = item;
        group.visible = item.id === current.selectedId || isScenicObjectActive(item, current.time, current.duration);
        group.position.set((item.x - .5) * stageWidth, .012, (item.y - .5) * stageDepth);
        group.scale.set(item.width * stageWidth, scenicObjectElevation(item), item.height * stageDepth);
        group.rotation.y = -(item.rotation ?? 0) * Math.PI / 180;
      }
      const selection = current.selectedId && models.get(current.selectedId);
      if (selection && gizmo.object !== selection.group) gizmo.attach(selection.group);
      else if (!selection && gizmo.object) gizmo.detach();
    };

    const resize = new ResizeObserver(() => {
      const w = Math.max(1, element.clientWidth);
      const h = Math.max(1, element.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resize.observe(element);
    const ray = new T.Raycaster();
    let down = { x: 0, y: 0 };
    let usingGizmo = false;
    const onDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY };
      usingGizmo = Boolean(gizmo.axis);
    };
    const onUp = (e: PointerEvent) => {
      if (usingGizmo || gizmo.dragging || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
      const bounds = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(new T.Vector2((e.clientX - bounds.left) / bounds.width * 2 - 1,
        -(e.clientY - bounds.top) / bounds.height * 2 + 1), camera);
      const visible = root.children.filter((group) => group.visible);
      let item: T.Object3D | undefined = ray.intersectObjects(visible, true)[0]?.object;
      while (item && item.parent !== root) item = item.parent ?? undefined;
      if (item?.userData.id) latest.current.onSelect(item.userData.id);
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);
    renderer.setAnimationLoop(() => {
      if (latest.current !== previous && !gizmo.dragging) {
        previous = latest.current;
        sync(previous);
      }
      orbit.update();
      renderer.render(scene, camera);
    });

    return () => {
      renderer.setAnimationLoop(null);
      resize.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      gizmo.dispose();
      orbit.dispose();
      for (const model of models.values()) removeModel(model);
      disposeModel(scene);
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div className="scenery-viewport">
    <div className="scenery-viewport-surface" ref={host} aria-label="Escenario 3D interactivo" />
    {error ? <p className="scenery-viewport-message" role="status">{error}</p> :
      <button className="scenery-camera-reset" type="button" onClick={() => reset.current()}>Restablecer cámara</button>}
  </div>;
}
