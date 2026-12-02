import styles from './buscador.module.css';

const TEMA_BUSCADOR = {
  colorPrimario: '#bae6fd',
  colorSecundario: '#7dd3fc',
  colorTexto: '#0f172a',
  colorAcento: '#0284c7',
};

export default function Buscador({
  busqueda = '',
  setBusqueda,
  placeholder = 'Buscar socio por nombre o DNI...',
  club = {},
}) {
  const colorPrimario =
    club.colorPrimario || club.color_primario || TEMA_BUSCADOR.colorPrimario;
  const colorSecundario =
    club.colorSecundario || club.color_secundario || TEMA_BUSCADOR.colorSecundario;
  const colorTexto =
    club.colorTexto || club.color_texto || TEMA_BUSCADOR.colorTexto;
  const colorAcento =
    club.colorAcento ||
    club.color_acento ||
    club.colorPrimario ||
    club.color_primario ||
    TEMA_BUSCADOR.colorAcento;

  const estiloTema = {
    '--search-from': colorPrimario,
    '--search-to': colorSecundario,
    '--search-ink': colorTexto,
    '--search-accent': colorAcento,
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape' && busqueda) {
      setBusqueda('');
    }
  };

  return (
    <div className={styles.searchWrapper} style={estiloTema}>
      <span className={styles.searchIcon} aria-hidden="true">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
      </span>

      <input
        type="text"
        className={styles.searchInput}
        placeholder={placeholder}
        aria-label={placeholder}
        value={busqueda}
        onChange={(e) => setBusqueda(e.target.value)}
        onKeyDown={handleKeyDown}
      />

      {busqueda ? (
        <button
          type="button"
          className={styles.clearButton}
          onClick={() => setBusqueda('')}
          aria-label="Limpiar búsqueda"
          title="Limpiar"
        >
          ×
        </button>
      ) : null}
    </div>
  );
}