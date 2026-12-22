import type { Alarm, AlarmGroup, Incident } from "./types";
import { alarmLabels } from "./config";

export function groupAlarms(alarms: Alarm[], incidents: Incident[]) {
  const groups: AlarmGroup[] = [];

  for (const alarm of alarms) {
    const group = groups.find(
      item => item.incidentId === alarm.incidentId && item.alarmType === alarm.alarmType
    );

    if (group) {
      group.ids.push(alarm.id);
    } else {
      const incident = incidents.find(item => item.id === alarm.incidentId);
      const name = incident?.code ?? `Sesja ${alarm.incidentId}`;
      groups.push({ ...alarm, name, ids: [alarm.id] });
    }
  }

  return groups;
}

export function alarmTitle(group: AlarmGroup) {
  const label = alarmLabels[group.alarmType];
  return group.ids.length > 1 ? `${label} ×${group.ids.length}` : label;
}

export function formatNumber(value: number | null, digits: number) {
  if (value === null) {
    return "—";
  }

  return value.toLocaleString("pl-PL", { maximumFractionDigits: digits });
}

export function formatDate(value: string | number) {
  return new Date(value).toLocaleString("pl-PL");
}

export function formatTime(value: string | number) {
  return new Date(value).toLocaleTimeString("pl-PL");
}

export function formatClock(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

export function formatAge(milliseconds: number) {
  const seconds = Math.max(0, Math.round(milliseconds / 1000));

  if (seconds < 60) {
    return `${seconds} s`;
  }

  if (seconds < 3600) {
    return `${Math.floor(seconds / 60)} min`;
  }

  return `${Math.floor(seconds / 3600)} h`;
}
