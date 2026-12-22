import type { AlarmGroup, Incident } from "../types";
import { formatTime } from "../utils";
import { Loading } from "./Common";

type Props = {
  incidents: Incident[] | null;
  selectedId: number | null;
  groups: AlarmGroup[] | null;
  onSelect: (id: number) => void;
};

export function SessionList({ incidents, selectedId, groups, onSelect }: Props) {
  const active = incidents?.filter(incident => incident.status === "IN_PROGRESS") ?? [];

  return (
    <details open>
      <summary>Sesje ({active.length})</summary>

      {incidents === null && <Loading />}
      {incidents !== null && active.length === 0 && <p className="muted">Brak aktywnych sesji</p>}

      <ul className="list">
        {active.map(incident => (
          <li key={incident.id}>
            <button className="session" aria-pressed={incident.id === selectedId} onClick={() => onSelect(incident.id)}>
              <span className={groups?.some(group => group.incidentId === incident.id) ? "dot red" : "dot muted"} />
              <span>
                <strong>{incident.code}</strong>
                <small>start {formatTime(incident.startedAt)}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
