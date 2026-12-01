import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Box, Layers3, Plus, Search, Upload } from 'lucide-react';
import { scenicCatalog, scenicCategories } from '../../utils/scenicCatalog';
import { createScenicObject, drawScenery, scenicAssetLimit, scenicInsertionTime, scenicKinds, scenicObjectElevation,
  scenicLabels, sceneryPresets, scenicProjectAssetLimit, type ScenicObject } from '../../utils/scenery';

const Viewport = lazy(() => import('./SceneryViewport'));
const catalogPageSize = 36;
const searchText = (value: string) => value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
const properties = [
  ['x', 'Centro X (%)', 100, 0, 100, .1],
  ['y', 'Centro Y (%)', 100, 0, 100, .1],
  ['width', 'Ancho (%)', 100, 1, 100, .1],
  ['height', 'Largo (%)', 100, 1, 100, .1],
  ['elevation', 'Altura (m)', 1, .05, 30, .01],
  ['rotation', 'Giro (°)', 1, -360, 360, 1],
] as const;

export function SceneryEditor({ objects, timeMs, durationMs, visible, onVisibilityChange, onChange }: {
  objects: ScenicObject[];
  timeMs: number;
  durationMs: number;
  visible: boolean;
  onVisibilityChange: (visible: boolean) => void;
  onChange: (objects: ScenicObject[]) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'3d' | '2d'>('3d');
  const [draft, setDraft] = useState<ScenicObject | null>(null);
  const [previewTime, setPreviewTime] = useState(0);
  const [template, setTemplate] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(0);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);
  const importVersion = useRef(0);
  const currentObjects = useRef(objects);
  currentObjects.current = objects;
  const previewObjects = useMemo(() => draft ? [...objects.filter((item) => item.id !== draft.id), draft] : objects, [objects, draft]);
  const results = useMemo(() => scenicCatalog.filter((item) =>
    (!category || item.category === category) && searchText(item.name).includes(searchText(query.trim()))
  ), [category, query]);
  const pageCount = Math.max(1, Math.ceil(results.length / catalogPageSize));

  useEffect(() => {
    const ctx = preview.current?.getContext('2d');
    if (!ctx || !open || mode !== '2d') return;
    const rect = { x: 16, y: 16, w: 568, h: 398 };
    ctx.clearRect(0, 0, 600, 430);
    ctx.fillStyle = '#18212c';
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.strokeStyle = '#667987';
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
    drawScenery(ctx, rect, previewObjects, Math.min(previewTime, Math.max(0, durationMs - 1)), false);
  }, [open, mode, previewObjects, previewTime, durationMs]);

  const allowDiscard = () => {
    const original = draft && objects.find(({ id }) => id === draft.id);
    return !draft || (original && JSON.stringify(original) === JSON.stringify(draft)) ||
      window.confirm('¿Descartar los cambios sin guardar de este objeto?');
  };

  const select = (item: ScenicObject) => {
    setDraft(item);
    setError('');
    if (previewTime < item.startMs || previewTime >= item.endMs) setPreviewTime(item.startMs);
  };

  const withTime = (definition: Parameters<typeof createScenicObject>[0]) =>
    createScenicObject(definition, scenicInsertionTime(previewTime, durationMs), durationMs);
  const availablePosition = () => {
    const positions = [0.5, 0.3, 0.7, 0.12, 0.88].flatMap((y) =>
      [0.5, 0.3, 0.7, 0.12, 0.88].map((x) => ({ x, y })));
    return positions.find(({ x, y }) => !currentObjects.current.some((item) =>
      Math.abs(item.x - x) < .12 && Math.abs(item.y - y) < .12)) ?? positions[0];
  };
  const basic = () => withTime({
    kind: 'prop', name: 'Utilería', color: '#a9c3e5', ...availablePosition(), width: .18, height: .16, elevation: 1.2,
  });
  const add = (items: ScenicObject[]) => {
    onChange([...currentObjects.current, ...items]);
    onVisibilityChange(true);
    select(items[0]);
    setStatus(items.length === 1 ? items[0].name + ' añadido.' : items.length + ' objetos añadidos.');
  };

  const importFile = async (file: File) => {
    const format = file.name.split('.').pop()?.toLowerCase();
    const used = () => currentObjects.current.reduce((sum, item) => sum + (item.asset?.data.length ?? 0), 0);
    if ((format !== 'obj' && format !== 'glb') || !file.size || file.size > scenicAssetLimit) {
      setError('Selecciona un archivo GLB u OBJ de hasta 192 KiB.');
      return;
    }
    const token = ++importVersion.current;
    setError('');
    setLoading(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (const byte of bytes) binary += String.fromCharCode(byte);
      const asset: NonNullable<ScenicObject['asset']> = { format, data: btoa(binary) };
      if (used() + asset.data.length > scenicProjectAssetLimit) throw new Error('El proyecto alcanzó su límite de modelos importados.');
      const { parseScenicAsset, disposeModel } = await import('./scenicModels');
      const model = await parseScenicAsset(asset);
      disposeModel(model);
      if (token === importVersion.current) {
        if (used() + asset.data.length > scenicProjectAssetLimit) throw new Error('El proyecto alcanzó su límite de modelos importados.');
        add([{ ...basic(), name: file.name.replace(/\.[^.]+$/, '').slice(0, 70), asset }]);
      }
    } catch (reason) {
      if (token === importVersion.current) setError(reason instanceof Error ? reason.message : 'No se pudo importar el modelo.');
    } finally {
      if (token === importVersion.current) setLoading(false);
    }
  };

  return <>
    <button type="button" className="studio-button" onClick={() => {
      setDraft(null);
      setPreviewTime(scenicInsertionTime(timeMs, durationMs));
      setError('');
      setStatus('');
      setOpen(true);
      dialog.current?.showModal();
    }}><Layers3 size={15} /> Escenografía{objects.length > 0 && ' (' + objects.length + ')'}</button>
    <dialog ref={dialog} className="studio-settings scenery-editor" aria-labelledby="scenery-title" onCancel={(event) => { if (!allowDiscard()) event.preventDefault(); }} onClose={() => {
      ++importVersion.current;
      setLoading(false);
      setOpen(false);
    }}>
      <div className="studio-tool-heading">
        <div><h2 id="scenery-title">Escenografía</h2><p>Construcción del escenario y utilería</p></div>
        <button type="button" onClick={() => { if (allowDiscard()) dialog.current?.close(); }}>Cerrar</button>
      </div>
      {open && <>
        <div className="scenery-editor-toolbar">
          <label className="studio-layer-toggle"><input type="checkbox" checked={visible}
            onChange={(event) => onVisibilityChange(event.target.checked)} />Mostrar en el estudio</label>
          <div className="studio-tool-row">
            <button type="button" onClick={() => { if (!allowDiscard()) return; select(basic()); setStatus('Ajusta el objeto y guárdalo para añadirlo.'); }}><Plus size={14} /> Nuevo objeto</button>
            <button type="button" disabled={loading} onClick={() => { if (allowDiscard()) fileInput.current?.click(); }}><Upload size={14} />{loading ? 'Importando…' : 'Importar GLB u OBJ'}</button>
            <input hidden ref={fileInput} type="file" accept=".glb,.obj" onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file) void importFile(file);
            }} />
          </div>
        </div>
        <div className="scenery-editor-grid">
          <section className="scenery-editor-catalog" aria-label="Catálogo de objetos">
            <h3>Catálogo <span>{scenicCatalog.length.toLocaleString('es-MX')}</span></h3>
            <label><span><Search size={13} /> Buscar en catálogo</span>
              <input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} />
            </label>
            <label>Categoría <select value={category} onChange={(event) => { setCategory(event.target.value); setPage(0); }}>
              <option value="">Todas</option>{scenicCategories.map((entry) => <option key={entry}>{entry}</option>)}
            </select></label>
            <div className="scenery-catalog-list">
              {results.slice(page * catalogPageSize, (page + 1) * catalogPageSize).map(({ id, category: group, ...item }) =>
                <button type="button" key={id} onClick={() => { if (allowDiscard()) add([withTime({ ...item, ...availablePosition() })]); }}>
                  <span className="scenery-swatch" style={{ backgroundColor: item.color }} aria-hidden="true" />
                  {item.name}<Plus size={13} aria-hidden="true" />
                </button>)}
              {!results.length && <p>No hay objetos que coincidan.</p>}
            </div>
            <div className="scenery-pager">
              <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</button>
              <span>{page + 1} / {pageCount}</span>
              <button type="button" disabled={page + 1 >= pageCount} onClick={() => setPage(page + 1)}>Siguiente</button>
            </div>
            <label>Plantilla de escena<select value={template} onChange={(event) => setTemplate(event.target.value)}>
              <option value="">Elegir plantilla</option>{sceneryPresets.map(({ name }) => <option key={name}>{name}</option>)}
            </select></label>
            <button type="button" disabled={!template} onClick={() => {
              const preset = sceneryPresets.find(({ name }) => name === template);
              if (preset && allowDiscard()) { add(preset.objects.map(withTime)); setTemplate(''); }
            }}>Añadir plantilla</button>
          </section>

          <section className="scenery-editor-preview" aria-label="Vista previa del escenario">
            <div className="scenery-view-tabs">
              <button type="button" aria-pressed={mode === '3d'} onClick={() => setMode('3d')}><Box size={14} /> Vista 3D</button>
              <button type="button" aria-pressed={mode === '2d'} onClick={() => setMode('2d')}>Planta 2D</button>
            </div>
            {mode === '3d' ? <Suspense fallback={<p className="scenery-viewport-message">Cargando vista 3D…</p>}>
              <Viewport objects={previewObjects} selectedId={draft?.id} time={previewTime} duration={durationMs}
                onSelect={(id) => {
                  const item = previewObjects.find((entry) => entry.id === id);
                  if (item && draft?.id !== id && allowDiscard()) select(item);
                }} onMove={(id, x, y) => setDraft((item) => item?.id === id ? { ...item, x, y } : item)} />
            </Suspense> : <canvas ref={preview} width={600} height={430} className="studio-scenery-preview"
              aria-label="Vista en planta de la escenografía" />}
            <label>Vista previa · {(previewTime / 1000).toFixed(2)} s
              <input type="range" min="0" max={durationMs} step="1" value={previewTime}
                onChange={(event) => setPreviewTime(Number(event.target.value))} />
            </label>
            {mode === '3d' && <p>Arrastra para orbitar y desplaza para acercar. Selecciona un objeto y usa las flechas para moverlo.</p>}
          </section>

          <section className="scenery-editor-inspector" aria-label="Inspector de objetos">
            <h3>Objetos en escena <span>{objects.length}</span></h3>
            <div className="scenery-object-list">
              {objects.map((item) => <button type="button" key={item.id} aria-pressed={draft?.id === item.id}
                onClick={() => { if (draft?.id !== item.id && allowDiscard()) select(item); }}>{item.name}</button>)}
              {!objects.length && <p>Añade un objeto o una plantilla para empezar.</p>}
            </div>
            {draft && <form onSubmit={(event) => {
              event.preventDefault();
              if (!draft.name.trim() || draft.endMs <= draft.startMs ||
                  properties.some(([field, , scale, min, max]) => {
                    const value = (draft[field] ?? (field === 'elevation' ? scenicObjectElevation(draft) : 0)) * scale;
                    return !Number.isFinite(value) || value < min || value > max;
                  })) {
                setError('Comprueba el nombre, las dimensiones y el intervalo.');
                return;
              }
              const saved = { ...draft, name: draft.name.trim() };
              onChange(objects.some((item) => item.id === saved.id)
                ? objects.map((item) => item.id === saved.id ? saved : item) : [...objects, saved]);
              onVisibilityChange(true);
              setDraft(saved);
              setError('');
              setStatus(saved.name + ' guardado.');
            }}>
              <label>Nombre <input value={draft.name} maxLength={70} required onChange={(event) =>
                setDraft({ ...draft, name: event.target.value })} /></label>
              <div className="studio-settings-grid">
                <label>Tipo <select value={draft.kind} onChange={(event) => setDraft({ ...draft, shape: undefined, kind: event.target.value as ScenicObject['kind'] })}>
                  {scenicKinds.map((kind) => <option key={kind} value={kind}>{scenicLabels[kind]}</option>)}
                </select></label>
                <label>Color <input type="color" value={draft.color}
                  onChange={(event) => setDraft({ ...draft, color: event.target.value })} /></label>
                {properties.map(([field, label, scale, min, max, step]) => <label key={field}>{label}
                  <input type="number" min={min} max={max} step="any" value={Number(((draft[field] ?? (field === 'elevation' ? scenicObjectElevation(draft) : 0)) * scale).toFixed(3))}
                    onChange={(event) => { if (event.target.value !== '') setDraft({ ...draft, [field]: event.target.valueAsNumber / scale }); }}
                    onBlur={() => {
                      const value = draft[field];
                      if (value !== undefined && Number.isFinite(value)) {
                        setDraft({ ...draft, [field]: Math.min(max, Math.max(min, Math.round(value * scale / step) * step)) / scale });
                      }
                    }} />
                </label>)}
                {([['startMs', 'Desde (s)'], ['endMs', 'Hasta (s)']] as const).map(([field, label]) => <label key={field}>{label}
                  <input type="number" min="0" max={durationMs / 1000} step=".001" value={draft[field] / 1000}
                    onChange={(event) => { if (event.target.value !== '') setDraft({ ...draft, [field]: Math.round(event.target.valueAsNumber * 1000) }); }} />
                </label>)}
              </div>
              {draft.asset && <p>Modelo {draft.asset.format.toUpperCase()} · {Math.ceil(draft.asset.data.length * .75 / 1024)} KiB</p>}
              <footer>
                {objects.some((item) => item.id === draft.id) && <button type="button" onClick={() => {
                  onChange(objects.filter((item) => item.id !== draft.id));
                  setDraft(null);
                  setStatus('Objeto eliminado.');
                }}>Quitar</button>}
                <button type="button" onClick={() => setDraft(null)}>Cancelar</button>
                <button type="submit">Guardar objeto</button>
              </footer>
            </form>}
          </section>
        </div>
        {error && <p className="scenery-editor-error" role="alert">{error}</p>}
        <p className="scenery-editor-status" role="status">{status}</p>
      </>}
    </dialog>
  </>;
}
