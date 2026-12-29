import type { Incident, Telemetry } from "../types";
import { motionStates } from "../config";
import { formatAge, formatDate } from "../utils";
import { Icon } from "./Common";

type Props = {
  incident: Incident;
  latest: Telemetry | null;
  online: boolean;
  connecting: boolean;
  now: number;
  onEnd: (incident: Incident) => void;
  onDelete: (incident: Incident) => void;
  onRename: () => void;
  onClose: () => void;
};

export function SessionBar({ incident, latest, online, connecting, now, onEnd, onDelete, onRename, onClose }: Props) {
  const live = incident.status === "IN_PROGRESS";
  const motion = latest?.motionState ? motionStates[latest.motionState] : null;
  let status = "Brak danych z kasku";
  let statusClass = "status orange";

  if (!live) {
    status = "Zakończona";
    statusClass = "status muted";
  } else if (online) {
    status = "Na żywo";
    statusClass = "status";
  } else if (connecting) {
    status = "Łączenie…";
    statusClass = "status muted";
  } else if (latest !== null) {
    status = `${status} · ${formatAge(now - Date.parse(latest.recordedAt))}`;
  }

  return (
    <div className="session-bar">
      <div className="session-name">
        <h2 title={incident.code}>{incident.code}</h2>
        <small>start {formatDate(incident.startedAt)}</small>
      </div>

      <span className={statusClass}>
        <span className="dot" />
        {status}
      </span>

      {live && <span className={motion?.danger ? "status red" : "status"}>Ruch: {motion?.label ?? "—"}</span>}

      <button className="icon" aria-label="Opcje sesji" title="Opcje sesji" popoverTarget="session-menu">
        <Icon path="M5 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z" />
      </button>

      <div
        id="session-menu"
        className="menu glass"
        popover="auto"
        onClick={event => event.currentTarget.hidePopover()}
      >
        <button onClick={onRename}>Zmień nazwę</button>
        <button className="red" onClick={() => (live ? onEnd(incident) : onDelete(incident))}>
          {live ? "Zakończ sesję" : "Usuń sesję"}
        </button>
        <button onClick={onClose}>Zamknij</button>
      </div>
    </div>
  );
}
