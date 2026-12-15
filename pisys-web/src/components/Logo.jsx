export function Marca({ tamano = 30 }) {
  return (
    <svg width={tamano} height={tamano} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill="#0c2d42" />
      <path d="M5 17c4-7 10-9 16-7l5-3-1 6 3 4-5 1c-3 4-9 5-14 2l-4 2z" fill="#ee6a52" />
      <circle cx="21" cy="13" r="1.3" fill="#0c2d42" />
    </svg>
  );
}

export default function Logo({ tamano = 30, oscuro = false }) {
  return (
    <span className={`logo ${oscuro ? 'logo-oscuro' : ''}`}>
      <Marca tamano={tamano} />
      <span className="logo-texto">PISYS</span>
    </span>
  );
}
