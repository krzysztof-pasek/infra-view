import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { Alarm, AlarmType, Incident } from "../src/types";
import { RETRY_TIMEOUT } from "../src/config";
import { alarmTitle, formatAge, formatClock, groupAlarms } from "../src/utils";
import { SessionBar } from "../src/components/SessionBar";
import { Camera } from "../src/components/SessionView";
import { AlarmPopups } from "../src/components/Alarms";
import { ChartTooltip } from "../src/components/Charts";
import { cameraImage, jan, row, START } from "./fixtures";

function alarm(id: number, incidentId: number, alarmType: AlarmType = "FALL"): Alarm {
  return { id, incidentId, alarmType, triggeredAt: jan.startedAt };
}

function sessionBar(incident: Incident, online: boolean, connecting: boolean) {
  const handlers = { onEnd: () => {}, onDelete: () => {}, onRename: () => {}, onClose: () => {} };
  const state = { online, connecting, now: START + 25000 };
  return <SessionBar incident={incident} latest={row(0, null)} {...state} {...handlers} />;
}

function camera(path: string, live: boolean) {
  const handlers = { onSeek: () => {}, onPause: () => {}, onPlay: () => {} };
  return <Camera path={path} message="Brak obrazu z kamery" live={live} paused={false} max={10} delay={0} label="" {...handlers} />;
}

function popups(alarms: Alarm[]) {
  return <AlarmPopups groups={groupAlarms(alarms, [jan])} dismissed={[]} onShow={() => {}} onDismiss={() => {}} />;
}

function popupTitles() {
  return screen.getAllByRole("alert").map(popup => popup.children[0].textContent);
}

it("łączy alarmy tego samego typu i strażaka", () => {
  const newest = { ...alarm(4, 1), triggeredAt: "2026-09-21T10:05:00Z" };
  const groups = groupAlarms([newest, alarm(3, 1, "SOS"), alarm(2, 2), alarm(1, 1)], [jan]);

  expect(groups).toHaveLength(3);
  expect(groups[0].triggeredAt).toBe(newest.triggeredAt);
  expect(groups[1].alarmType).toBe("SOS");
  expect(groups[2].incidentId).toBe(2);
  expect(groups[0].ids).toEqual([4, 1]);
  expect(alarmTitle(groups[0])).toBe("Upadek ×2");
  expect(groups[0].name).toBe("Jan Kowalski");
  expect(groups[2].name).toBe("Sesja 2");
});

it("alarmy SOS i gazu mają czytelne nazwy", () => {
  const groups = groupAlarms([alarm(2, 1, "HIGH_GAS"), alarm(1, 1, "SOS")], []);

  expect(alarmTitle(groups[1])).toBe("SOS");
  expect(alarmTitle(groups[0])).toBe("Wysoki poziom gazów");
});

it("pokazuje czas w minutach i sekundach", () => {
  expect(formatClock(150)).toBe("2:30");
  expect(formatClock(5)).toBe("0:05");
});

it("pokazuje, jak dawno przyszedł ostatni pomiar", () => {
  expect(formatAge(25400)).toBe("25 s");
  expect(formatAge(-3000)).toBe("0 s");
  expect(formatAge(185000)).toBe("3 min");
  expect(formatAge(7300000)).toBe("2 h");

  const view = render(sessionBar(jan, false, false));

  expect(screen.getByText("Brak danych z kasku · 25 s")).toBeTruthy();
  view.rerender(sessionBar(jan, true, false));
  expect(screen.getByText("Na żywo")).toBeTruthy();
  expect(screen.getByText("Ruch: —")).toBeTruthy();

  view.rerender(sessionBar(jan, false, true));
  expect(screen.getByText("Łączenie…")).toBeTruthy();
  expect(screen.queryByText(/^Brak danych z kasku/)).toBeNull();

  view.rerender(sessionBar({ ...jan, endedAt: jan.startedAt, status: "RESOLVED" }, false, false));
  expect(screen.getByText("Zakończona")).toBeTruthy();
  expect(screen.queryByText(/^Ruch/)).toBeNull();
});

it("po błędzie obrazu kamera na żywo łączy się ponownie, a nagranie czeka na przewinięcie", () => {
  vi.useFakeTimers();
  const view = render(camera("/api/incidents/1/live", true));

  fireEvent.error(cameraImage());
  expect(screen.getByText("Brak obrazu z kamery")).toBeTruthy();
  act(() => vi.advanceTimersByTime(RETRY_TIMEOUT));
  expect(cameraImage()).toBeTruthy();

  view.rerender(camera("/api/incidents/1/recording", false));
  fireEvent.error(cameraImage());
  act(() => vi.advanceTimersByTime(RETRY_TIMEOUT));
  expect(screen.getByText("Brak obrazu z kamery")).toBeTruthy();
});

it("okienka alarmów trzymają kolejność listy, pomijają alarmy sprzed otwarcia strony i znikają razem z alarmem", () => {
  const view = render(popups([alarm(2, 1, "FALL"), alarm(1, 1, "SOS")]));
  expect(popupTitles()).toEqual(["SOS"]);

  view.rerender(popups([alarm(3, 1, "NO_MOTION"), alarm(2, 1, "FALL"), alarm(1, 1, "SOS")]));
  expect(popupTitles()).toEqual(["Brak ruchu", "SOS"]);

  view.rerender(popups([alarm(5, 1, "FALL"), alarm(4, 1, "SOS"), alarm(3, 1, "NO_MOTION"), alarm(2, 1, "FALL")]));
  expect(popupTitles()).toEqual(["Upadek ×2", "SOS", "Brak ruchu"]);

  view.rerender(popups([alarm(4, 1, "SOS")]));
  expect(popupTitles()).toEqual(["SOS"]);
});

it("dymek wykresu pokazuje czas i wartość z jednostką czujnika", () => {
  const point = { active: true, label: START, coordinate: undefined, accessibilityLayer: false, activeIndex: undefined };
  const view = render(<ChartTooltip {...point} payload={[{ graphicalItemId: "line", dataKey: "temperature", value: 33.26 }]} />);

  expect(screen.getByText("33,3 °C").closest(".tooltip.glass")).not.toBeNull();
  view.rerender(<ChartTooltip {...point} active={false} payload={[]} />);
  expect(view.container.textContent).toBe("");
});
