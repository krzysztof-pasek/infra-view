import { useState } from "react";
import type { SubmitEvent } from "react";
import type { Incident, Threshold } from "../types";
import { sensors } from "../config";
import { formatDate } from "../utils";
import { Confirm, Modal } from "./Modal";
import { Loading } from "./Common";

type ArchiveProps = {
  incidents: Incident[] | null;
  onOpen: (id: number) => void;
  onClose: () => void;
};

export function ArchiveDialog({ incidents, onOpen, onClose }: ArchiveProps) {
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [status, setStatus] = useState("");

  function matches(incident: Incident) {
    const started = new Date(incident.startedAt);

    return (
      incident.code.toLowerCase().includes(query.trim().toLowerCase()) &&
      (from === "" || started >= new Date(`${from}T00:00`)) &&
      (to === "" || started <= new Date(`${to}T23:59:59.999`)) &&
      (status === "" || incident.status === status)
    );
  }

  const found = incidents?.filter(matches) ?? [];

  return (
    <Modal title="Archiwum sesji" onClose={onClose}>
      <div className="filters">
        <label>
          Szukaj
          <input value={query} placeholder="Nazwa sesji" onChange={event => setQuery(event.target.value)} />
        </label>
        <label>
          Od
          <input type="date" value={from} onChange={event => setFrom(event.target.value)} />
        </label>
        <label>
          Do
          <input type="date" value={to} onChange={event => setTo(event.target.value)} />
        </label>
        <label>
          Status
          <select value={status} onChange={event => setStatus(event.target.value)}>
            <option value="">Wszystkie</option>
            <option value="IN_PROGRESS">W trakcie</option>
            <option value="RESOLVED">Zakończone</option>
          </select>
        </label>
      </div>

      {incidents === null && <Loading />}
      {incidents !== null && found.length === 0 && <p className="muted">Brak sesji dla wybranych filtrów</p>}

      {found.length > 0 && (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Sesja</th>
                <th>Początek</th>
                <th>Koniec</th>
                <th />
              </tr>
            </thead>

            <tbody>
              {found.map(incident => (
                <tr key={incident.id}>
                  <td>{incident.code}</td>
                  <td>{formatDate(incident.startedAt)}</td>
                  <td>{incident.endedAt ? formatDate(incident.endedAt) : "W trakcie"}</td>
                  <td>
                    <button onClick={() => onOpen(incident.id)}>Otwórz</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}

type RenameProps = {
  code: string;
  busy: boolean;
  error: string;
  onSave: (code: string) => void;
  onClose: () => void;
};

export function RenameDialog({ code, busy, error, onSave, onClose }: RenameProps) {
  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSave(String(data.get("code")));
  }

  const save = (
    <button className="primary" form="rename" disabled={busy}>
      Zapisz
    </button>
  );

  return (
    <Modal title="Zmień nazwę sesji" action={save} small error={error} onClose={onClose}>
      <form id="rename" onSubmit={submit}>
        <input
          name="code"
          defaultValue={code}
          required
          maxLength={20}
          aria-label="Nazwa sesji"
          onFocus={event => event.target.select()}
        />
      </form>
    </Modal>
  );
}

type ThresholdsProps = {
  thresholds: Threshold[] | null;
  busy: boolean;
  error: string;
  onSave: (thresholds: Threshold[]) => void;
  onClose: () => void;
};

export function ThresholdsDialog({ thresholds, busy, error, onSave, onClose }: ThresholdsProps) {
  const [changed, setChanged] = useState(false);
  const [asking, setAsking] = useState(false);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);

    onSave(
      (thresholds ?? []).map(({ metric }) => ({
        metric,
        threshold: Number(data.get(`${metric}-threshold`)),
        resetMargin: Number(data.get(`${metric}-margin`)),
        enabled: data.has(`${metric}-enabled`),
      }))
    );
  }

  function close() {
    if (changed && !asking) {
      setAsking(true);
    } else {
      onClose();
    }
  }

  const save = (
    <button className="primary" form="thresholds" disabled={busy || thresholds === null}>
      Zapisz
    </button>
  );

  return (
    <>
      {asking && (
        <Confirm
          title="Porzucić zmiany?"
          text="Zmienione progi nie zostały zapisane."
          button="Porzuć"
          onYes={onClose}
          onNo={() => setAsking(false)}
        />
      )}

      <Modal title="Progi alarmów" action={save} error={error} onClose={close}>
        <p className="muted">
          Alarm włącza się, gdy pomiar przekroczy próg. Kolejny alarm tego typu pojawi się dopiero, gdy wartość
          spadnie poniżej progu o margines.
        </p>

        {thresholds === null && <Loading />}
        {thresholds !== null && (
          <form id="thresholds" onChange={() => setChanged(true)} onSubmit={submit}>
            {thresholds.map(({ metric, threshold, resetMargin, enabled }) => {
              const sensor = sensors.find(item => item.metric === metric);

              return (
                <div className="threshold" key={metric}>
                  <strong>{sensor ? `${sensor.label} (${sensor.unit})` : metric}</strong>

                  <label>
                    Próg
                    <input name={`${metric}-threshold`} type="number" step="any" required defaultValue={threshold} />
                  </label>

                  <label>
                    Margines
                    <input
                      name={`${metric}-margin`}
                      type="number"
                      step="any"
                      min={0}
                      required
                      defaultValue={resetMargin}
                    />
                  </label>

                  <label className="toggle">
                    <input name={`${metric}-enabled`} type="checkbox" defaultChecked={enabled} />
                    Włączony
                  </label>
                </div>
              );
            })}
          </form>
        )}
      </Modal>
    </>
  );
}
