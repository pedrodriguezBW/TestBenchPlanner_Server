// Geometrías SVG de la referencia aprobada, sin el código del laboratorio.
const trazos = {
  dashboard: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
  user: <><circle cx="12" cy="7" r="3"/><path d="M5 21v-3a7 7 0 0 1 14 0v3"/></>,
  chart: <><path d="M3 3v18h18M7 16l5-6 4 3 5-7"/></>,
  equipment: <><rect x="3" y="5" width="18" height="12" rx="2"/><path d="M7 21h10M12 17v4M7 11h2l2-3 2 6 2-3h2"/></>,
  billing: <><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h8M8 15h3M14 15h2"/></>,
  settings: <><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="var(--surface)"/><circle cx="15" cy="17" r="3" fill="var(--surface)"/></>,
  folder: <><path d="M3 7V5h7l2 3h9v12H3z"/></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  check: <><rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 3 3 5-6"/></>,
  tools: <><path d="m14 7 3-3 3 3-3 3h-3l-9 10-2-2 10-9z"/></>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7h.01"/></>,
  activity: <><path d="M3 12h4l3-7 4 14 3-7h4"/></>,
  print: <><rect x="6" y="3" width="12" height="6"/><path d="M6 17H3V9h18v8h-3M6 14h12v7H6z"/></>,
  export: <><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></>,
  left: <><path d="m15 6-6 6 6 6"/></>,
  right: <><path d="m9 6 6 6-6 6"/></>,
  plus: <><path d="M12 5v14M5 12h14"/></>,
  search: <><circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/></>,
  link: <><path d="M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2M14 11a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2"/></>,
  more: <><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>,
  shield: <><path d="m12 3 8 3v7c0 4-8 8-8 8s-8-4-8-8V6zM8 12l3 3 5-6"/></>,
  grip: <><circle cx="9" cy="5" r=".8"/><circle cx="15" cy="5" r=".8"/><circle cx="9" cy="12" r=".8"/><circle cx="15" cy="12" r=".8"/><circle cx="9" cy="19" r=".8"/><circle cx="15" cy="19" r=".8"/></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/></>,
  move: <><path d="M4 12h16m-5-5 5 5-5 5M4 12l5-5m-5 5 5 5"/></>,
  trash: <><path d="M4 7h16M9 7V4h6v3m3 0-1 14H7L6 7m4 4v6m4-6v6"/></>,
  play: <><path d="m9 5 11 7-11 7z"/></>,
  alert: <><path d="M12 3 22 20H2zM12 9v4m0 3h.01"/></>,
  pin: (
    <g transform="rotate(38 12 12)">
      <path d="M8.8 5.5h6.4l.7 5.3c1.8.9 2.8 2.3 2.9 4.2H5.2c.1-1.9 1.1-3.3 2.9-4.2z"
        fill="currentColor" fillOpacity=".16" />
      <rect x="6.8" y="2.2" width="10.4" height="3.7" rx="1.85" fill="currentColor" stroke="none" />
      <path d="M12 15v7" strokeWidth="1.9" />
    </g>
  ),
  undo: <><path d="M9 5 4 10l5 5M4 10h10a5 5 0 0 1 5 5v4"/></>,
  close: <><path d="m6 6 12 12M18 6 6 18"/></>,
  raven: <><path d="M3 16c5-1 7-7 12-9l4-2-2 5 4 1-4 2-2 5-4 2-1-4-7 3zM14 9l2 1"/></>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></>,
  expand: <><path d="m6 9 6 6 6-6"/></>,
  collapse: <><path d="m6 15 6-6 6 6"/></>,
  record: <><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></>,
  x: <><path d="m6 6 12 12M18 6 6 18"/></>,
  list: <><path d="M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1"/></>,
  table: <><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M10 4v16M15 4v16"/></>,
  chevronDown: <><path d="m6 9 6 6 6-6"/></>,
  up: <><path d="M6 15l6-6 6 6"/></>,
  down: <><path d="M6 9l6 6 6-6"/></>,
  edit: <><path d="m14 5 5 5M4 20l5-1 12-12-5-5L4 14z"/></>,
  layers: <><rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/><path d="M7 7h.01M7 17h.01"/></>,
};

export function Icono({ nombre, titulo }: { nombre: keyof typeof trazos; titulo?: string }) {
  return <svg className="ico" viewBox="0 0 24 24" aria-hidden={!titulo} role={titulo ? 'img' : undefined}>
    {titulo && <title>{titulo}</title>}{trazos[nombre]}
  </svg>;
}

/** Logotipo trazado sobre la imagen de BorgWarner facilitada para la versión 6. */
export function Marca() {
  const r = 'M0 41V1H25.8C34.5 1 38.8 5 38.8 12.5S34.4 24 26 24H23L40 41H32L15.5 24V19H26C30.4 19 33 17 33 12.5S30.4 6 26 6H5.8V41Z';
  return (
    <div className="wordmark">
      <svg viewBox="0 0 504 42" role="img" aria-label="BorgWarner" fill="currentColor" fillRule="evenodd">
        <path d="M0 1H26Q38 1 38 11.6Q38 17.7 32.5 20Q40 22.2 40 30Q40 41 27 41H0ZM5.8 6V17.7H26Q32.3 17.7 32.3 11.7Q32.3 6 26 6ZM5.8 22.7V36H27Q34.2 36 34.2 29.5Q34.2 22.7 27 22.7Z" />
        <path d="M70 0C85 0 93.5 8.3 93.5 21S85 42 70 42 46.5 33.7 46.5 21 55 0 70 0ZM70 5C59 5 52.3 11.1 52.3 21S59 37 70 37 87.7 30.9 87.7 21 81 5 70 5Z" />
        <path transform="translate(102)" d={r} />
        <path d="M193 10Q185 5.3 174 5.3C162.5 5.3 155.5 11 155.5 21S162.5 36.7 174 36.7Q181 36.7 188 34V24H174.6V19H193.7V37.5Q185 42 174 42C158.3 42 149.4 34 149.4 21S158.3 0 174 0Q185 0 193 4Z" />
        <path d="M206.5 1H212.4V32.8L241 1H246.7V32.8L275 1H282.5L247 41H240.8V9.2L212.2 41H206.5Z" />
        <path d="M264.6 41L300.5 1H306.3V41H300.5V31.5H280.5L272 41ZM285 26.5H300.5V9.2Z" />
        <path transform="translate(319)" d={r} />
        <path d="M368.5 41V1H374.4L400.4 32.6V1H406.2V41H400.5L374.3 9.2V41Z" />
        <path d="M418.5 1H453V6H424.3V18.5H451.8V23.5H424.3V36H453V41H418.5Z" />
        <path transform="translate(464)" d={r} />
      </svg>
    </div>
  );
}
