import { useState, useEffect, useCallback } from 'react';
import { apiFetch } from '../../services/api';
import styles from './ModalDisciplinas.module.css'

const PRESETS_CATEGORIAS = {
  Fútbol: [
    { nombre: 'Primera', monto: 0 },
    { nombre: 'Reserva', monto: 0 },
    { nombre: 'Cuarta', monto: 12000 },
    { nombre: 'Cuarta Especial', monto: 12000 },
    { nombre: 'Quinta', monto: 12000 },
    { nombre: 'Sexta', monto: 12000 },
    { nombre: 'Séptima', monto: 10000 },
    { nombre: 'Octava', monto: 10000 },
    { nombre: 'Novena', monto: 10000 },
    { nombre: 'Escuelita', monto: 8000 },
    { nombre: 'Primera Fem', monto: 0 },
    { nombre: 'Reserva Fem', monto: 0 },
  ],
  Vóley: [
    { nombre: 'Primera Masc', monto: 12000 },
    { nombre: 'Primera Fem', monto: 12000 },
    { nombre: 'Sub-18', monto: 10000 },
    { nombre: 'Sub-16', monto: 10000 },
    { nombre: 'Sub-14', monto: 9000 },
    { nombre: 'Mini Vóley', monto: 7500 },
  ],
  Hockey: [
    { nombre: 'Primera Damas', monto: 12000 },
    { nombre: 'Intermedia', monto: 12000 },
    { nombre: 'Quinta', monto: 10000 },
    { nombre: 'Sexta', monto: 10000 },
    { nombre: 'Séptima', monto: 9000 },
    { nombre: 'Escuelita', monto: 7500 },
  ],
};

export default function ModalDisciplinas({
  isOpen,
  onClose,
  club = {},
  onDisciplinasActualizadas,
}) {
  const [gruposDisciplinas, setGruposDisciplinas] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(null);
  const [mensajeOk, setMensajeOk] = useState(null);

  // Formulario de alta de nueva disciplina / nuevas categorías
  const [nombreDisciplina, setNombreDisciplina] = useState('');
  const [montoGeneral, setMontoGeneral] = useState('0');
  const [categoriasBorrador, setCategoriasBorrador] = useState([]);
  const [nuevaCatNombre, setNuevaCatNombre] = useState('');
  const [nuevaCatMonto, setNuevaCatMonto] = useState('');

  // Estado de edición individual por cada fila (id de categoría en BD)
  const [edicionesPorId, setEdicionesPorId] = useState({});
  const [guardandoId, setGuardandoId] = useState(null);

  // Alta rápida de una categoría extra dentro de una disciplina ya existente
  const [nuevaCatPorGrupo, setNuevaCatPorGrupo] = useState({});

  const cargarDisciplinas = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const data = await apiFetch('/disciplinas', { club });
      const filas = Array.isArray(data) ? data : [];

      const mapa = new Map();
      const mapaEdiciones = {};

      for (const item of filas) {
        const nombreNorm = String(item.nombre || '').trim();
        const clave = nombreNorm.toLowerCase();
        if (!clave) continue;

        mapaEdiciones[item.id] = {
          categoria: item.categoria || '',
          monto: String(item.monto ?? item.precio_mensual ?? 0),
        };

        if (!mapa.has(clave)) {
          mapa.set(clave, {
            nombre: nombreNorm,
            items: [item],
          });
        } else {
          mapa.get(clave).items.push(item);
        }
      }

      setGruposDisciplinas(Array.from(mapa.values()));
      setEdicionesPorId(mapaEdiciones);
    } catch (err) {
      setError(err.message || 'No se pudieron cargar las disciplinas.');
    } finally {
      setCargando(false);
    }
  }, [club]);

  useEffect(() => {
    if (isOpen) {
      cargarDisciplinas();
      setNombreDisciplina('');
      setMontoGeneral('0');
      setCategoriasBorrador([]);
      setNuevaCatNombre('');
      setNuevaCatMonto('');
      setError(null);
      setMensajeOk(null);
    }
  }, [isOpen, cargarDisciplinas]);

  const agregarCategoriaBorrador = () => {
    const nom = nuevaCatNombre.trim();
    if (!nom) return;

    const montoNum =
      nuevaCatMonto !== '' ? Number(nuevaCatMonto) : Number(montoGeneral || 0);

    setCategoriasBorrador((prev) => {
      if (prev.some((c) => c.nombre.toLowerCase() === nom.toLowerCase())) {
        return prev;
      }
      return [...prev, { nombre: nom, monto: Math.max(0, montoNum || 0) }];
    });

    setNuevaCatNombre('');
    setNuevaCatMonto('');
  };

  const actualizarMontoBorrador = (index, nuevoValor) => {
    setCategoriasBorrador((prev) =>
      prev.map((item, idx) =>
        idx === index
          ? { ...item, monto: Math.max(0, Number(nuevoValor || 0)) }
          : item
      )
    );
  };

  const quitarCategoriaBorrador = (index) => {
    setCategoriasBorrador((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleCrearDisciplina = async (e) => {
    e.preventDefault();
    setError(null);
    setMensajeOk(null);

    if (!nombreDisciplina.trim()) {
      setError('Ingresá el nombre de la disciplina (ej. Fútbol, Vóley, Gimnasio).');
      return;
    }

    const listaFinal = [...categoriasBorrador];
    if (nuevaCatNombre.trim()) {
      const nom = nuevaCatNombre.trim();
      const montoNum =
        nuevaCatMonto !== '' ? Number(nuevaCatMonto) : Number(montoGeneral || 0);
      if (!listaFinal.some((c) => c.nombre.toLowerCase() === nom.toLowerCase())) {
        listaFinal.push({ nombre: nom, monto: Math.max(0, montoNum || 0) });
      }
    }

    setGuardando(true);
    try {
      await apiFetch('/disciplinas', {
        method: 'POST',
        club,
        body: {
          nombre: nombreDisciplina.trim(),
          monto: Math.max(0, Number(montoGeneral || 0)),
          categorias: listaFinal,
        },
      });

      setMensajeOk(`Disciplina "${nombreDisciplina.trim()}" guardada con sus aranceles.`);
      setNombreDisciplina('');
      setMontoGeneral('0');
      setCategoriasBorrador([]);
      setNuevaCatNombre('');
      setNuevaCatMonto('');

      await cargarDisciplinas();
      onDisciplinasActualizadas?.();
    } catch (err) {
      setError(err.message || 'Error al guardar la disciplina.');
    } finally {
      setGuardando(false);
    }
  };

  const handleCambioFila = (id, campo, valor) => {
    setEdicionesPorId((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        [campo]: valor,
      },
    }));
  };

  const handleGuardarFilaIndividual = async (item) => {
    const edicion = edicionesPorId[item.id];
    if (!edicion) return;

    const montoNum = Number(edicion.monto);
    if (Number.isNaN(montoNum) || montoNum < 0) {
      setError('El arancel debe ser 0 o un importe positivo.');
      return;
    }

    setGuardandoId(item.id);
    setError(null);
    setMensajeOk(null);

    try {
      await apiFetch(`/disciplinas/${item.id}`, {
        method: 'PUT',
        club,
        body: {
          categoria: edicion.categoria.trim() || null,
          monto: montoNum,
        },
      });

      setMensajeOk(
        `Actualizado: ${item.nombre}${
          edicion.categoria ? ` - ${edicion.categoria}` : ''
        } ($${montoNum.toLocaleString('es-AR')})`
      );
      await cargarDisciplinas();
      onDisciplinasActualizadas?.();
    } catch (err) {
      setError(err.message || 'No se pudo actualizar el arancel.');
    } finally {
      setGuardandoId(null);
    }
  };

  const handleDesactivarFila = async (item) => {
    setGuardandoId(item.id);
    setError(null);
    setMensajeOk(null);
    try {
      await apiFetch(`/disciplinas/${item.id}`, {
        method: 'DELETE',
        club,
      });
      setMensajeOk(
        `Categoría "${item.categoria || item.nombre}" eliminada del listado activo.`
      );
      await cargarDisciplinas();
      onDisciplinasActualizadas?.();
    } catch (err) {
      setError(err.message || 'No se pudo eliminar la categoría.');
    } finally {
      setGuardandoId(null);
    }
  };

  const handleAgregarCategoriaAGrupo = async (nombreGrupo) => {
    const draft = nuevaCatPorGrupo[nombreGrupo] || {};
    const catNombre = String(draft.categoria || '').trim();
    const catMonto = Number(draft.monto || 0);

    if (!catNombre) {
      setError('Ingresá el nombre de la nueva categoría.');
      return;
    }

    setGuardando(true);
    setError(null);
    setMensajeOk(null);
    try {
      await apiFetch('/disciplinas', {
        method: 'POST',
        club,
        body: {
          nombre: nombreGrupo,
          categoria: catNombre,
          monto: Math.max(0, catMonto),
        },
      });

      setNuevaCatPorGrupo((prev) => ({
        ...prev,
        [nombreGrupo]: { categoria: '', monto: '' },
      }));
      setMensajeOk(`Categoría "${catNombre}" agregada a ${nombreGrupo}.`);
      await cargarDisciplinas();
      onDisciplinasActualizadas?.();
    } catch (err) {
      setError(err.message || 'No se pudo agregar la categoría.');
    } finally {
      setGuardando(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <div>
            <h3>Disciplinas, Categorías y Aranceles</h3>
            <p className={styles.sub}>
              Configurá el precio mensual de cada categoría por separado (usá $0 para categorías sin cuota como Primera o Reserva)
            </p>
          </div>
          <button type="button" className={styles.btnClose} onClick={onClose}>
            ✕
          </button>
        </div>

        {error && <div className={styles.errorBox}>{error}</div>}
        {mensajeOk && <div className={styles.okBox}>{mensajeOk}</div>}

        {/* FORMULARIO PARA AGREGAR NUEVA DISCIPLINA */}
        <form onSubmit={handleCrearDisciplina} className={styles.form}>
          <div className={styles.rowInputs}>
            <div className={styles.field}>
              <label>Nueva Disciplina *</label>
              <input
                type="text"
                placeholder="Ej: Fútbol, Hockey, Vóley, Gimnasio..."
                value={nombreDisciplina}
                onChange={(e) => setNombreDisciplina(e.target.value)}
              />
            </div>

            <div className={styles.fieldPrecio}>
              <label>Arancel base ($)</label>
              <input
                type="number"
                min="0"
                step="100"
                placeholder="0"
                value={montoGeneral}
                onChange={(e) => setMontoGeneral(e.target.value)}
              />
            </div>
          </div>

          <div className={styles.presetsRow}>
            <span>Plantillas con aranceles sugeridos:</span>
            {Object.entries(PRESETS_CATEGORIAS).map(([deporte, lista]) => (
              <button
                key={deporte}
                type="button"
                className={styles.btnPreset}
                onClick={() => {
                  if (!nombreDisciplina.trim()) setNombreDisciplina(deporte);
                  setCategoriasBorrador(lista.map((x) => ({ ...x })));
                }}
              >
                Cargar {deporte}
              </button>
            ))}
          </div>

          <div className={styles.field}>
            <label>Agregar categoría con su cuota individual</label>
            <div className={styles.catInputRow}>
              <input
                type="text"
                placeholder="Categoría (ej: Primera, Séptima, Escuelita...)"
                value={nuevaCatNombre}
                onChange={(e) => setNuevaCatNombre(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    agregarCategoriaBorrador();
                  }
                }}
              />
              <input
                type="number"
                min="0"
                step="100"
                placeholder="Cuota ($)"
                style={{ maxWidth: '130px' }}
                value={nuevaCatMonto}
                onChange={(e) => setNuevaCatMonto(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    agregarCategoriaBorrador();
                  }
                }}
              />
              <button
                type="button"
                className={styles.btnAddCat}
                onClick={agregarCategoriaBorrador}
              >
                + Agregar
              </button>
            </div>
          </div>

          {categoriasBorrador.length > 0 && (
            <div className={styles.borradorTabla}>
              {categoriasBorrador.map((cat, idx) => (
                <div key={`${cat.nombre}-${idx}`} className={styles.borradorFila}>
                  <span className={styles.borradorNombre}>{cat.nombre}</span>
                  <div className={styles.borradorPrecioBox}>
                    <span>$</span>
                    <input
                      type="number"
                      min="0"
                      step="100"
                      value={cat.monto}
                      onChange={(e) => actualizarMontoBorrador(idx, e.target.value)}
                    />
                    {Number(cat.monto) === 0 && (
                      <small className={styles.tagSinCargo}>Sin cuota</small>
                    )}
                  </div>
                  <button
                    type="button"
                    className={styles.btnQuitarMini}
                    onClick={() => quitarCategoriaBorrador(idx)}
                    title="Quitar categoría"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className={styles.formActions}>
            <button type="submit" className={styles.btnSave} disabled={guardando}>
              {guardando ? 'Guardando...' : '+ Guardar Disciplina y Categorías'}
            </button>
          </div>
        </form>

        {/* LISTADO EDITABLE CATEGORÍA POR CATEGORÍA */}
        <div className={styles.listaSection}>
          <h4>Aranceles vigentes por disciplina y categoría</h4>
          {cargando ? (
            <p className={styles.muted}>Cargando disciplinas...</p>
          ) : gruposDisciplinas.length === 0 ? (
            <p className={styles.muted}>
              Aún no hay disciplinas configuradas. Creá una arriba para empezar.
            </p>
          ) : (
            <div className={styles.gruposWrapper}>
              {gruposDisciplinas.map((grupo) => {
                const draftGrupo = nuevaCatPorGrupo[grupo.nombre] || {
                  categoria: '',
                  monto: '',
                };

                return (
                  <div key={grupo.nombre} className={styles.grupoCard}>
                    <div className={styles.grupoHeader}>
                      <strong>{grupo.nombre}</strong>
                      <span>{grupo.items.length} categoría(s)</span>
                    </div>

                    <div className={styles.filasCategorias}>
                      {grupo.items.map((item) => {
                        const ed = edicionesPorId[item.id] || {
                          categoria: item.categoria || '',
                          monto: String(item.monto ?? 0),
                        };
                        const esSinCargo = Number(ed.monto || 0) === 0;

                        return (
                          <div key={item.id} className={styles.categoriaRow}>
                            <input
                              type="text"
                              className={styles.inputCatNombre}
                              value={ed.categoria}
                              placeholder="General"
                              onChange={(e) =>
                                handleCambioFila(item.id, 'categoria', e.target.value)
                              }
                            />

                            <div className={styles.inputMontoWrapper}>
                              <span>$</span>
                              <input
                                type="number"
                                min="0"
                                step="100"
                                className={styles.inputCatMonto}
                                value={ed.monto}
                                onChange={(e) =>
                                  handleCambioFila(item.id, 'monto', e.target.value)
                                }
                              />
                              {esSinCargo && (
                                <span className={styles.badgeGratis}>Exento ($0)</span>
                              )}
                            </div>

                            <div className={styles.rowAcciones}>
                              <button
                                type="button"
                                className={styles.btnGuardarFila}
                                disabled={guardandoId === item.id}
                                onClick={() => handleGuardarFilaIndividual(item)}
                              >
                                {guardandoId === item.id ? '...' : 'Guardar'}
                              </button>
                              <button
                                type="button"
                                className={styles.btnEliminarFila}
                                disabled={guardandoId === item.id}
                                onClick={() => handleDesactivarFila(item)}
                                title="Eliminar categoría"
                              >
                                🗑️
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Agregar una categoría más a esta disciplina */}
                    <div className={styles.agregarExtraRow}>
                      <input
                        type="text"
                        placeholder={`Nueva categoría en ${grupo.nombre}...`}
                        value={draftGrupo.categoria}
                        onChange={(e) =>
                          setNuevaCatPorGrupo((prev) => ({
                            ...prev,
                            [grupo.nombre]: {
                              ...draftGrupo,
                              categoria: e.target.value,
                            },
                          }))
                        }
                      />
                      <input
                        type="number"
                        min="0"
                        step="100"
                        placeholder="Cuota ($)"
                        style={{ maxWidth: '120px' }}
                        value={draftGrupo.monto}
                        onChange={(e) =>
                          setNuevaCatPorGrupo((prev) => ({
                            ...prev,
                            [grupo.nombre]: {
                              ...draftGrupo,
                              monto: e.target.value,
                            },
                          }))
                        }
                      />
                      <button
                        type="button"
                        className={styles.btnAddExtra}
                        disabled={guardando}
                        onClick={() => handleAgregarCategoriaAGrupo(grupo.nombre)}
                      >
                        + Sumar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}