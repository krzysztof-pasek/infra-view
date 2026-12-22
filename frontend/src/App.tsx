import { useEffect, useState } from "react";
import type { Alarm, AlarmGroup, Incident, Telemetry, Threshold } from "./types";
import { api } from "./api";
import { alarmLabels, ONLINE_TIMEOUT } from "./config";
import { groupAlarms } from "./utils";
import { usePolling } from "./usePolling";
import { AlarmList, AlarmPopups } from "./components/Alarms";
import { ArchiveDialog, RenameDialog, ThresholdsDialog } from "./components/Dialogs";
import { Confirm, Waiting } from "./components/Modal";
import { SessionBar } from "./components/SessionBar";
import { SessionList } from "./components/SessionList";
import { SessionView } from "./components/SessionView";
import { ThemeToggle } from "./components/ThemeToggle";

const SESSIONS_INTERVAL = 5000;
const ALARMS_INTERVAL = 2000;
const LIVE_INTERVAL = 1000;
const SLOW_INTERVAL = 30000;

type Confirmation = {
  title: string;
  text: string;
  button: string;
  action: () => Promise<unknown>;
};

export function App() {
  const [version, setVersion] = useState(0);
  const sessions = usePolling<Incident[]>("/incidents", SESSIONS_INTERVAL, version);
  const alarms = usePolling<Alarm[]>("/alarms/active", ALARMS_INTERVAL, version);
  const thresholds = usePolling<Threshold[]>("/alarm-thresholds", SLOW_INTERVAL, version);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedAt, setSelectedAt] = useState(0);
  const [dialog, setDialog] = useState("");
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [dismissed, setDismissed] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const incidents = sessions.data?.toSorted((first, second) => second.id - first.id) ?? null;
  const selected = incidents?.find(incident => incident.id === selectedId) ?? null;
  const live = selected?.status === "IN_PROGRESS";
  const telemetryPath = selected ? `/telemetry/incident/${selected.id}` : null;
  const historyPath = selected && !live ? `${telemetryPath}?from=${selected.startedAt}` : null;
  const telemetry = usePolling<Telemetry[]>(telemetryPath, live ? LIVE_INTERVAL : SLOW_INTERVAL);
  const history = usePolling<Telemetry[]>(historyPath, SLOW_INTERVAL);
  const rows = history.data ?? telemetry.data ?? [];
  const latest = rows.at(-1) ?? null;
  const waiting = [sessions, alarms, thresholds, telemetry, history].some(source => source.failed);
  const connecting = live && telemetry.changedAt === 0 && now - selectedAt < ONLINE_TIMEOUT;
  const online = live && latest !== null && now - telemetry.changedAt < ONLINE_TIMEOUT;
  const groups = alarms.data ? groupAlarms(alarms.data, incidents ?? []) : null;
  const renaming = dialog === "rename" && selected !== null;

  async function run(action: () => Promise<unknown>) {
    setConfirmation(null);
    setBusy(true);
    setError("");

    try {
      await action();
    } catch {
      setError("Operacja nie powiodła się");
    }

    setBusy(false);
    setVersion(value => value + 1);
  }

  function selectSession(id: number | null) {
    setSelectedId(id);
    setSelectedAt(Date.now());
  }

  function endSession(incident: Incident) {
    setConfirmation({
      title: "Zakończyć sesję?",
      text: `Sesja ${incident.code} zostanie zakończona.`,
      button: "Zakończ sesję",
      action: () => api(`/incidents/${incident.id}/end`, "PUT"),
    });
  }

  function deleteSession(incident: Incident) {
    setConfirmation({
      title: "Usunąć sesję?",
      text: `Sesja ${incident.code} zostanie usunięta razem z nagraniem, pomiarami i alarmami. Tej operacji nie można cofnąć.`,
      button: "Usuń sesję",
      action: () => api(`/incidents/${incident.id}`, "DELETE"),
    });
  }

  function resolveAlarm(group: AlarmGroup) {
    setConfirmation({
      title: "Rozwiązać alarm?",
      text: `Alarm „${alarmLabels[group.alarmType]}” (${group.name}) zostanie oznaczony jako rozwiązany.`,
      button: "Rozwiąż",
      action: () => Promise.all(group.ids.map(id => api(`/alarms/${id}/resolve`, "PUT"))),
    });
  }

  function openDialog(name: string) {
    setDialog(name);
    setError("");
  }

  function closeDialog() {
    setDialog("");
    setError("");
  }

  function saveAndClose(action: () => Promise<unknown>) {
    run(async () => {
      await action();
      setDialog("");
    });
  }

  function saveThresholds(list: Threshold[]) {
    saveAndClose(() =>
      Promise.all(list.map(threshold => api(`/alarm-thresholds/${threshold.metric}`, "PUT", threshold)))
    );
  }

  function saveCode(code: string) {
    saveAndClose(() => api(`/incidents/${selectedId}/code`, "PUT", { code }));
  }

  function openSession(id: number) {
    selectSession(id);
    closeDialog();
  }

  function dismissAlarm(group: AlarmGroup) {
    setDismissed([...dismissed, ...group.ids]);
  }

  function showAlarm(group: AlarmGroup) {
    selectSession(group.incidentId);
    dismissAlarm(group);
  }

  return (
    <>
      <header className="topbar glass">
        <h1>INFRA VIEW</h1>
        {selected !== null ? (
          <SessionBar
            incident={selected}
            latest={latest}
            online={online}
            connecting={connecting}
            now={now}
            onEnd={endSession}
            onDelete={deleteSession}
            onRename={() => openDialog("rename")}
            onClose={() => selectSession(null)}
          />
        ) : (
          <div className="session-bar" />
        )}
        <nav className="toolbar">
          <button onClick={() => openDialog("archive")}>Archiwum</button>
          <button onClick={() => openDialog("thresholds")}>Progi alarmów</button>
          <ThemeToggle />
        </nav>
      </header>

      <main className="layout">
        <aside className="pane glass">
          <SessionList
            incidents={incidents}
            selectedId={selectedId}
            groups={groups}
            onSelect={selectSession}
          />
          <AlarmList groups={groups} onShow={showAlarm} onResolve={resolveAlarm} />
        </aside>

        {selected !== null ? (
          <SessionView
            key={selectedId}
            incident={selected}
            rows={rows}
            thresholds={thresholds.data}
            waiting={waiting}
            now={now}
            online={online}
            connecting={connecting}
          />
        ) : (
          <p className="card glass muted empty">Wybierz sesję z listy, aby zobaczyć obraz z kamery i pomiary</p>
        )}
      </main>

      {groups !== null && (
        <AlarmPopups groups={groups} dismissed={dismissed} onShow={showAlarm} onDismiss={dismissAlarm} />
      )}

      {error !== "" && dialog !== "thresholds" && !renaming && (
        <div className="toast glass" role="alert">
          <span className="orange">{error}</span>
          <button onClick={() => setError("")}>Zamknij</button>
        </div>
      )}

      {dialog === "archive" && (
        <ArchiveDialog incidents={incidents} onOpen={openSession} onClose={closeDialog} />
      )}

      {dialog === "thresholds" && (
        <ThresholdsDialog
          thresholds={thresholds.data}
          busy={busy}
          error={error}
          onSave={saveThresholds}
          onClose={closeDialog}
        />
      )}

      {renaming && (
        <RenameDialog
          code={selected.code}
          busy={busy}
          error={error}
          onSave={saveCode}
          onClose={closeDialog}
        />
      )}

      {confirmation !== null && (
        <Confirm
          title={confirmation.title}
          text={confirmation.text}
          button={confirmation.button}
          onYes={() => run(confirmation.action)}
          onNo={() => setConfirmation(null)}
        />
      )}

      {waiting && <Waiting />}
    </>
  );
}
