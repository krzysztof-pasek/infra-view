import { useState } from "react";
import type { AlarmGroup } from "../types";
import { alarmTitle, formatTime } from "../utils";
import { Loading } from "./Common";

function AlarmInfo({ group }: { group: AlarmGroup }) {
  return (
    <>
      <strong className="red">{alarmTitle(group)}</strong>
      <span>{group.name}</span>
      <small>{formatTime(group.triggeredAt)}</small>
    </>
  );
}

type ListProps = {
  groups: AlarmGroup[] | null;
  onShow: (group: AlarmGroup) => void;
  onResolve: (group: AlarmGroup) => void;
};

export function AlarmList({ groups, onShow, onResolve }: ListProps) {
  return (
    <section aria-label="Aktywne alarmy">
      <h2>Aktywne alarmy</h2>

      {groups === null && <Loading />}
      {groups?.length === 0 && <p className="muted">Brak aktywnych alarmów</p>}

      <ul className="list">
        {groups?.map(group => (
          <li className="alarm" key={`${group.incidentId}-${group.alarmType}`}>
            <button className="alarm-info" onClick={() => onShow(group)}>
              <AlarmInfo group={group} />
            </button>
            <button onClick={() => onResolve(group)}>Rozwiąż</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

type PopupsProps = {
  groups: AlarmGroup[];
  dismissed: number[];
  onShow: (group: AlarmGroup) => void;
  onDismiss: (group: AlarmGroup) => void;
};

export function AlarmPopups({ groups, dismissed, onShow, onDismiss }: PopupsProps) {
  const [seenAtStart] = useState(() =>
    groups.filter(group => group.alarmType !== "SOS").flatMap(group => group.ids)
  );
  const hidden = [...seenAtStart, ...dismissed];

  return (
    <div className="popups">
      {groups
        .filter(group => group.ids.some(id => !hidden.includes(id)))
        .map(group => (
          <div
            className="popup glass"
            role="alert"
            key={`${group.incidentId}-${group.alarmType}`}
          >
            <AlarmInfo group={group} />
            <div className="toolbar">
              <button className="primary" onClick={() => onShow(group)}>
                Pokaż
              </button>
              <button onClick={() => onDismiss(group)}>Ukryj</button>
            </div>
          </div>
        ))}
    </div>
  );
}
