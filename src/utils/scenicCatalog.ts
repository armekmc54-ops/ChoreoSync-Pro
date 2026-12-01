import type { ScenicKind } from './scenery';

export const scenicShapes = [
  'flat', 'pillar', 'arch', 'doorway', 'stairs', 'ramp', 'rostrum', 'drum',
  'tower', 'battlement', 'tree', 'fir', 'rock', 'planter', 'pond', 'fountain',
  'bench', 'table', 'crate', 'barrel', 'curtain', 'truss', 'spotlight', 'camera',
] as const;
export type ScenicShape = typeof scenicShapes[number];

const designs = [
  ['flat', 'Panel de fondo', 'Arquitectura', 'wall', .24, .025, 3],
  ['pillar', 'Columna', 'Arquitectura', 'wall', .06, .085, 3.4],
  ['arch', 'Arco escénico', 'Arquitectura', 'door', .22, .06, 3.5],
  ['doorway', 'Marco de puerta', 'Arquitectura', 'door', .16, .05, 2.7],
  ['stairs', 'Escalera de acceso', 'Arquitectura', 'platform', .13, .18, 1.1],
  ['ramp', 'Rampa', 'Arquitectura', 'platform', .14, .24, .8],
  ['rostrum', 'Tarima rectangular', 'Arquitectura', 'platform', .25, .23, .5],
  ['drum', 'Pedestal circular', 'Arquitectura', 'platform', .09, .13, .65],
  ['tower', 'Torre con tejado', 'Arquitectura', 'tower', .13, .18, 5],
  ['battlement', 'Muralla almenada', 'Arquitectura', 'wall', .27, .05, 2.8],
  ['tree', 'Árbol de copa', 'Paisaje', 'tree', .13, .18, 3.6],
  ['fir', 'Abeto', 'Paisaje', 'tree', .11, .15, 3.9],
  ['rock', 'Roca', 'Paisaje', 'prop', .10, .14, 1.1],
  ['planter', 'Jardinera', 'Paisaje', 'prop', .10, .12, .85],
  ['pond', 'Estanque', 'Paisaje', 'water', .25, .3, .12],
  ['fountain', 'Fuente', 'Paisaje', 'water', .16, .22, 1.5],
  ['bench', 'Banco', 'Utilería', 'prop', .12, .06, 1],
  ['table', 'Mesa', 'Utilería', 'prop', .11, .10, .9],
  ['crate', 'Cajón', 'Utilería', 'prop', .07, .10, .8],
  ['barrel', 'Barril', 'Utilería', 'prop', .05, .07, .9],
  ['curtain', 'Telón plisado', 'Teatro y rodaje', 'curtain', .28, .055, 3.3],
  ['truss', 'Pórtico técnico', 'Teatro y rodaje', 'wall', .22, .045, 3.5],
  ['spotlight', 'Foco en trípode', 'Teatro y rodaje', 'light', .06, .08, 2],
  ['camera', 'Cámara en trípode', 'Teatro y rodaje', 'camera', .06, .09, 1.6],
] as const satisfies ReadonlyArray<readonly [ScenicShape, string, string, ScenicKind, number, number, number]>;

const sizes = [['Miniatura', .55], ['Compacto', .75], ['Estándar', 1], ['Ampliado', 1.25], ['Grande', 1.5], ['Monumental', 1.8]] as const;
export const scenicFinishes = [
  ['Roble', '#aa784e', .85, .02], ['Pizarra', '#59647b', .9, .03], ['Marfil', '#e6d8b4', .5, .03],
  ['Carbón', '#363b48', .72, .16], ['Bosque', '#60836a', .86, .02], ['Cobalto', '#547bc7', .45, .12],
  ['Cobre', '#be805e', .37, .72], ['Acero', '#a7b8c5', .31, .82],
] as const;

export const scenicCatalog = designs.flatMap(([shape, label, category, kind, width, height, elevation]) =>
  sizes.flatMap(([size, scale], sizeIndex) => scenicFinishes.map(([finish, color], finishIndex) => ({
    id: shape + '-' + sizeIndex + '-' + finishIndex,
    name: label + ' · ' + size + ' · ' + finish,
    category,
    shape,
    kind,
    width: width * scale,
    height: height * scale,
    elevation: elevation * scale,
    color,
    finish: finishIndex,
  }))));

export const scenicCategories = [...new Set(scenicCatalog.map(({ category }) => category))];
