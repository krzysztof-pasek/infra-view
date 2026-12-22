import { useEffect, useRef, useState } from "react";
import type { Incident, Telemetry, Threshold } from "../types";
import { MAX_REPLAY_SECONDS, RETRY_TIMEOUT } from "../config";
import { formatClock } from "../utils";
import { Charts } from "./Charts";
import { Icon } from "./Common";

type Props = {
  incident: Incident;
  rows: Telemetry[];
  thresholds: Threshold[] | null;
  waiting: boolean;
  now: number;
  online: boolean;
  connecting: boolean;
};

function recordingLength(incident: Incident) {
  if (!incident.endedAt) {
    return 0;
  }

  return Math.round((Date.parse(incident.endedAt) - Date.parse(incident.startedAt)) / 1000);
}

export function SessionView({ incident, rows, thresholds, waiting, now, online, connecting }: Props) {
  const [delay, setDelay] = useState(recordingLength(incident));
  const [playedAt, setPlayedAt] = useState(() => Date.now());
  const [pausedAt, setPausedAt] = useState(0);
  const [frozenRows, setFrozenRows] = useState<Telemetry[]>([]);

  const base = `/api/incidents/${incident.id}`;
  const start = Date.parse(incident.startedAt);

  function seek(value: number) {
    setDelay(value);
    setPlayedAt(Date.now());
    setPausedAt(0);
  }

  function pause() {
    setPausedAt(Date.now());
    setFrozenRows(rows);
  }

  if (incident.status === "IN_PROGRESS") {
    const max = Math.max(0, Math.min(Math.round((now - start) / 1000), MAX_REPLAY_SECONDS));
    const paused = pausedAt !== 0;
    const shownRows = paused ? frozenRows : rows;
    const latest = shownRows.at(-1);
    const until = latest ? Date.parse(latest.recordedAt) - delay * 1000 : 0;
    const message = connecting ? "Łączenie…" : "Brak obrazu z kamery";
    let path = `${base}/live?online=${online}`;

    if (paused) {
      path = `${base}/frame?at=${new Date(pausedAt - delay * 1000).toISOString()}`;
    } else if (waiting || (!online && delay === 0)) {
      path = "";
    } else if (delay > 0) {
      path = `${base}/replay?delaySeconds=${delay}&online=${online}`;
    }

    function resume() {
      seek(Math.min(delay + Math.round((Date.now() - pausedAt) / 1000), max));
    }

    return (
      <div className="session-view">
        <Camera
          path={path}
          message={waiting ? "" : message}
          live
          paused={paused}
          max={max}
          delay={delay}
          label={delay > 0 ? `−${formatClock(delay)}` : ""}
          onSeek={seek}
          onPause={pause}
          onPlay={resume}
        />

        <section className="charts" aria-label="Wykresy">
          <Charts rows={shownRows} thresholds={thresholds} until={until} />
        </section>
      </div>
    );
  }

  const max = recordingLength(incident);
  const played = pausedAt === 0 ? Math.round((now - playedAt) / 1000) : 0;
  const remaining = delay - Math.max(0, Math.min(played, delay));
  const paused = pausedAt !== 0 || remaining === 0;
  const until = start + (max - remaining) * 1000;
  const recordingPath = `${base}/recording?from=${new Date(start + (max - delay) * 1000).toISOString()}`;
  const framePath = `${base}/frame?at=${new Date(until).toISOString()}`;

  function pauseRecording() {
    setDelay(remaining);
    pause();
  }

  function play() {
    seek(remaining === 0 ? max : Math.min(remaining, max));
  }

  return (
    <div className="session-view">
      <Camera
        path={paused ? framePath : recordingPath}
        message="Brak obrazu z kamery"
        live={false}
        paused={paused}
        max={max}
        delay={remaining}
        label={formatClock(max - remaining)}
        onSeek={seek}
        onPause={pauseRecording}
        onPlay={play}
      />

      <section className="charts" aria-label="Wykresy">
        <Charts rows={rows} thresholds={thresholds} until={until} />
      </section>
    </div>
  );
}

type StreamProps = {
  path: string;
  onError: () => void;
};

function Stream({ path, onError }: StreamProps) {
  const image = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const element = image.current;

    element?.setAttribute("src", `${path}&time=${Date.now()}`);
    return () => element?.removeAttribute("src");
  }, [path]);

  return <img ref={image} alt="Obraz z kamery termowizyjnej" onError={onError} />;
}

type CameraProps = {
  path: string;
  message: string;
  live: boolean;
  paused: boolean;
  max: number;
  delay: number;
  label: string;
  onSeek: (delay: number) => void;
  onPause: () => void;
  onPlay: () => void;
};

export function Camera({ path, message, live, paused, max, delay, label, onSeek, onPause, onPlay }: CameraProps) {
  const [failedPath, setFailedPath] = useState("");
  const toggleLabel = paused ? "Wznów" : "Wstrzymaj";

  useEffect(() => {
    if (failedPath === "" || !live) {
      return;
    }

    const timer = window.setTimeout(() => setFailedPath(""), RETRY_TIMEOUT);
    return () => clearTimeout(timer);
  }, [failedPath, live]);

  return (
    <section className="camera" aria-label="Kamera">
      {path !== "" && path !== failedPath ? (
        <Stream path={path} onError={() => setFailedPath(path)} />
      ) : (
        <p className="camera-status">{message}</p>
      )}

      <div className="camera-controls glass">
        {live && (
          <button aria-pressed={delay === 0 && !paused} onClick={() => onSeek(0)}>
            Na żywo
          </button>
        )}

        <input
          type="range"
          min={0}
          max={max}
          value={max - delay}
          aria-label="Przewijanie obrazu"
          onChange={event => onSeek(max - Number(event.target.value))}
        />

        {label !== "" && <span>{label}</span>}

        <button
          className={paused ? "icon" : "icon primary"}
          aria-label={toggleLabel}
          title={toggleLabel}
          onClick={paused ? onPlay : onPause}
        >
          <Icon path="M7 5h3v14H7zM14 5h3v14h-3z" off={paused} />
          <Icon path="M8 5v14l11-7z" off={!paused} />
        </button>
      </div>
    </section>
  );
}
