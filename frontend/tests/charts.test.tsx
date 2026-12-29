import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Charts, pointsUntil, toPoints } from "../src/components/Charts";
import { SessionView } from "../src/components/SessionView";
import type { Incident, Telemetry, Threshold } from "../src/types";
import { cameraImage, imagePath, jan, row, START } from "./fixtures";

const rows = [row(0, 20), row(10, 30), row(20, 40)];
const ended: Incident = { ...jan, endedAt: rows[2].recordedAt, status: "RESOLVED" };

function sessionView(incident: Incident, shownRows: Telemetry[], now: number, online = true, waiting = false, connecting = false) {
  const state = { online, waiting, connecting, now };
  return <SessionView incident={incident} rows={shownRows} thresholds={null} {...state} />;
}

function young(now: number): Incident {
  return { ...jan, startedAt: new Date(now - 30000).toISOString() };
}

function temperature() {
  return screen.getByText("Temperatura").nextElementSibling?.textContent;
}

it("gas reading above the threshold is red", () => {
  const gasRows = [{ ...row(0, 20), gasVoltage: 2.4 }];
  const gasThreshold: Threshold[] = [{ metric: "GAS_VOLTAGE", threshold: 1, resetMargin: 0.1, enabled: true }];
  const view = render(<Charts rows={gasRows} thresholds={gasThreshold} until={START} />);
  expect(screen.getByText("2,4").className).toBe("value red");

  gasThreshold[0].enabled = false;
  view.rerender(<Charts rows={gasRows} thresholds={[...gasThreshold]} until={START} />);
  expect(screen.getByText("2,4").className).toBe("value");
});

it("chart covers 5 minutes up to the camera time and leaves a gap in readings empty", () => {
  const points = toPoints([row(0, 20), row(1, 30), row(100, 40), row(301, 50), row(302, 60)]);
  const shown = pointsUntil(points, START + 301000);

  expect(shown.map(point => point.temperature)).toEqual([undefined, 40, undefined, 50]);
});

it("live pause freezes the charts and an ended session unfreezes them", () => {
  const view = render(sessionView(jan, rows.slice(0, 2), Date.now()));

  fireEvent.click(screen.getByRole("button", { name: "Wstrzymaj" }));
  view.rerender(sessionView(jan, rows, Date.now()));
  expect(temperature()).toBe("30 °C");
  view.rerender(sessionView(ended, rows, Date.now()));

  expect(temperature()).toBe("40 °C");
});

it("recording of an ended session moves the charts with the video and stops at the end", () => {
  function show(seconds: number) {
    vi.setSystemTime(START + seconds * 1000);
    return sessionView(ended, rows, Date.now());
  }

  const view = render(show(0));
  expect(temperature()).toBe("20 °C");
  expect(screen.getByText("0:00")).toBeTruthy();

  view.rerender(sessionView(ended, rows, START - 1000));
  expect(screen.getByText("0:00")).toBeTruthy();

  view.rerender(show(10));
  expect(temperature()).toBe("30 °C");
  expect(screen.getByText("0:10")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Wstrzymaj" }));
  view.rerender(show(40));
  expect(screen.getByText("0:10")).toBeTruthy();
  expect(imagePath()).toBe("/api/incidents/1/frame?at=2026-09-21T10:00:10.000Z");

  fireEvent.click(screen.getByRole("button", { name: "Wznów" }));
  view.rerender(show(100));
  expect(temperature()).toBe("40 °C");
  expect(screen.getByText("0:20")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Wznów" }));
  expect(imagePath()).toBe("/api/incidents/1/recording?from=2026-09-21T10:00:00.000Z");
});

it("live rewind slider covers only the session duration, from zero to 5 minutes", () => {
  const now = Date.now();
  const view = render(sessionView(young(now), [], now));
  const slider = screen.getByLabelText<HTMLInputElement>("Przewijanie obrazu");

  expect(slider.max).toBe("30");
  view.rerender(sessionView(young(now), [], now + 15000));
  expect(slider.max).toBe("45");

  view.rerender(sessionView({ ...jan, startedAt: new Date(now - 1000000).toISOString() }, [], now));
  expect(slider.max).toBe("300");

  view.rerender(sessionView(young(now), [], now - 60000));
  expect(slider.max).toBe("0");
});

it("live view has no time label until the camera is rewound", async () => {
  const now = Date.now();
  render(sessionView(young(now), [], now));

  expect(screen.queryByText(/^−?\d+:\d\d$/)).toBeNull();
  fireEvent.change(screen.getByLabelText("Przewijanie obrazu"), { target: { value: "10" } });
  expect(screen.getByText("−0:20")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Na żywo" }));
  await waitFor(() => expect(screen.queryByText("−0:20")).toBeNull());
});

it("pause after rewind shows the frame and reading from the visible moment and resume stays within the slider", () => {
  vi.setSystemTime(START + 30000);
  render(sessionView(jan, rows, Date.now()));

  fireEvent.change(screen.getByLabelText("Przewijanie obrazu"), { target: { value: "10" } });
  fireEvent.click(screen.getByRole("button", { name: "Wstrzymaj" }));

  expect(imagePath()).toBe("/api/incidents/1/frame?at=2026-09-21T10:00:10.000Z");
  expect(temperature()).toBe("20 °C");

  vi.setSystemTime(START + 430000);
  fireEvent.click(screen.getByRole("button", { name: "Wznów" }));
  expect(imagePath()).toBe("/api/incidents/1/replay?delaySeconds=30&online=true");
});

it("camera panel says what is happening: connecting, no image, rewound image or nothing when the server is down", () => {
  const now = Date.now();
  const view = render(sessionView(young(now), [], now, false, false, true));
  expect(screen.getByText("Łączenie…")).toBeTruthy();

  view.rerender(sessionView(young(now), [], now, false));
  expect(screen.getByText("Brak obrazu z kamery")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Przewijanie obrazu"), { target: { value: "10" } });
  expect(imagePath()).toBe("/api/incidents/1/replay?delaySeconds=20&online=false");

  view.rerender(sessionView(young(now), [], now, true, true));
  expect(screen.queryByAltText("Obraz z kamery termowizyjnej")).toBeNull();
  expect(screen.queryByText("Brak obrazu z kamery")).toBeNull();
});

it("after the connection returns the image gets a new address and the old stream is closed", () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const now = Date.now();
  const view = render(sessionView(young(now), [], now));
  const first = cameraImage();
  const firstAddress = first.getAttribute("src");
  expect(imagePath()).toBe("/api/incidents/1/live?online=true");

  view.rerender(sessionView(young(now), [], now, false));
  expect(first.hasAttribute("src")).toBe(false);

  vi.setSystemTime(now + 1000);
  view.rerender(sessionView(young(now), [], now));
  const second = cameraImage();
  expect(second.getAttribute("src")).not.toBe(firstAddress);

  view.unmount();
  expect(second.hasAttribute("src")).toBe(false);
});
