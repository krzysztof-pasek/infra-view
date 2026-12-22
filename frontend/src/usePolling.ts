import { useEffect, useState } from "react";
import { api } from "./api";
import { RETRY_TIMEOUT } from "./config";

type Snapshot<T> = {
  path: string;
  data: T | null;
  failed: boolean;
  changedAt: number;
};

export function usePolling<T>(path: string | null, interval: number, version = 0) {
  const [snapshot, setSnapshot] = useState<Snapshot<T> | null>(null);

  useEffect(() => {
    if (path === null) {
      return;
    }

    let active = true;
    let timer = 0;
    let lastText = "";
    let changedAt = 0;

    async function load(currentPath: string) {
      let wait = interval;

      try {
        const response = await api(currentPath);
        const data: T = await response.json();
        const text = JSON.stringify(data);

        if (text !== lastText && lastText !== "") {
          changedAt = Date.now();
        }

        lastText = text;

        if (active) {
          setSnapshot({ path: currentPath, data, failed: false, changedAt });
        }
      } catch {
        wait = Math.min(wait, RETRY_TIMEOUT);

        if (active) {
          setSnapshot(previous => {
            if (previous !== null && previous.path === currentPath) {
              return { ...previous, failed: true };
            }

            return { path: currentPath, data: null, failed: true, changedAt: 0 };
          });
        }
      }

      if (active) {
        timer = window.setTimeout(() => load(currentPath), wait);
      }
    }

    load(path);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [path, interval, version]);

  if (snapshot === null || snapshot.path !== path) {
    return { data: null, failed: false, changedAt: 0 };
  }

  return snapshot;
}
