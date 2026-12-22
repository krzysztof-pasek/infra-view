export function Icon({ path, off }: { path: string; off?: boolean }) {
  return (
    <svg className={off ? "off" : ""} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

export function Loading() {
  return <p className="muted">Ładowanie…</p>;
}
