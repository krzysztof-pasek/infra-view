import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { App } from "../src/App";
import type { Incident, Telemetry } from "../src/types";
import { ONLINE_TIMEOUT } from "../src/config";
import { imagePath, jan, pressEscape, row, START } from "./fixtures";

vi.mock("../src/components/Charts", () => ({ Charts: ({ rows }: { rows: Telemetry[] }) => <p>Pomiary: {rows.length}</p> }));

const anna: Incident = {
  id: 3,
  code: "Anna Nowak",
  startedAt: "2026-09-20T10:00:00Z",
  endedAt: "2026-09-20T12:00:00Z",
  status: "RESOLVED",
};

type TestAlarm = {
  id: number;
  incidentId: number;
  alarmType: string;
  triggeredAt: string;
  resolvedAt: string | null;
};

function fall(id: number): TestAlarm {
  return { id, incidentId: 1, alarmType: "FALL", triggeredAt: jan.startedAt, resolvedAt: null };
}

const temperature = { metric: "TEMPERATURE", threshold: 80, resetMargin: 5, enabled: true };
const co2 = { metric: "CO2_PPM", threshold: 5000, resetMargin: 500, enabled: false };
const tvoc = { metric: "TVOC_PPB", threshold: 2000, resetMargin: 200, enabled: true };
const gas = { metric: "GAS_VOLTAGE", threshold: 1, resetMargin: 0.1, enabled: true };

type Options = {
  alarms?: TestAlarm[];
  incidents?: Incident[];
  silentHelmet?: boolean;
  unreachable?: string;
  rejected?: string;
};

function requestName(url: string, init: RequestInit = {}) {
  return `${init.method ?? "GET"} ${url}`;
}

function mockApi(options: Options = {}) {
  let incidents = options.incidents ?? [jan, anna];
  const alarms = options.alarms ?? [fall(3), fall(2), fall(1)];
  let readings = 0;

  const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
    const request = requestName(url, init);

    if (options.unreachable && request.startsWith(options.unreachable)) {
      throw new TypeError("Failed to fetch");
    }

    if (options.rejected && request.startsWith(options.rejected)) {
      return new Response(null, { status: 500 });
    }

    if (request === "GET /api/incidents") {
      return Response.json(incidents);
    }

    if (request === "GET /api/alarms/active") {
      return Response.json(alarms.filter(alarm => alarm.resolvedAt === null));
    }

    if (request.startsWith("GET /api/telemetry/incident/1")) {
      if (!options.silentHelmet) {
        readings = readings + 1;
      }

      return Response.json([row(0, readings)]);
    }

    if (request === "GET /api/alarm-thresholds") {
      return Response.json([temperature, co2, tvoc, gas]);
    }

    if (request === "PUT /api/incidents/1/end") {
      incidents = [{ ...jan, status: "RESOLVED", endedAt: jan.startedAt }, anna];
      return Response.json(incidents[0]);
    }

    if (request === "DELETE /api/incidents/3") {
      incidents = [jan];
      return new Response(null, { status: 204 });
    }

    if (request === "PUT /api/incidents/1/code") {
      incidents = [{ ...jan, code: JSON.parse(String(init.body)).code }, anna];
      return Response.json(incidents[0]);
    }

    if (request.startsWith("PUT /api/alarms/")) {
      const resolved = alarms.find(alarm => url === `/api/alarms/${alarm.id}/resolve`);

      if (resolved) {
        resolved.resolvedAt = jan.startedAt;
      }

      return Response.json({});
    }

    if (request.startsWith("PUT /api/alarm-thresholds/")) {
      return Response.json(JSON.parse(String(init.body)));
    }

    return Response.json([]);
  });

  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function calls(fetchMock: ReturnType<typeof mockApi>, part: string) {
  return fetchMock.mock.calls.filter(call => requestName(call[0], call[1]).includes(part));
}

function requestsAfter(fetchMock: ReturnType<typeof mockApi>, name: string) {
  const names = fetchMock.mock.calls.map(call => requestName(call[0], call[1]));
  return names.slice(names.indexOf(name) + 1).join(", ");
}

function body(fetchMock: ReturnType<typeof mockApi>, part: string) {
  return JSON.parse(String(calls(fetchMock, part)[0][1]?.body));
}

function findJan() {
  return screen.findByRole("button", { name: /^Jan Kowalski/ });
}

function menuButtons() {
  const options = screen.getByRole("button", { name: "Opcje sesji" });
  const menu = document.getElementById(options.getAttribute("popovertarget") ?? "");

  if (menu === null) {
    throw new Error("Przycisk opcji nie wskazuje menu");
  }

  return within(menu).getAllByRole("button", { hidden: true });
}

function clickMenuItem(item: string) {
  fireEvent.click(menuButtons().filter(button => button.textContent === item)[0]);
}

async function chooseFromMenu(item: string) {
  fireEvent.click(await findJan());
  clickMenuItem(item);
}

function openDialog(button: string, title: string) {
  fireEvent.click(screen.getByRole("button", { name: button }));
  return screen.getByRole("dialog", { name: title });
}

function openThresholds() {
  return openDialog("Progi alarmów", "Progi alarmów");
}

function openArchive() {
  return openDialog("Archiwum", "Archiwum sesji");
}

async function firstLimit(dialog: HTMLElement) {
  const limits = await within(dialog).findAllByLabelText<HTMLInputElement>("Próg");
  return limits[0];
}

async function changeFirstLimit(dialog: HTMLElement) {
  fireEvent.change(await firstLimit(dialog), { target: { value: "60" } });
}

function noDialog() {
  return waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
}

function alarmList() {
  return screen.findByRole("region", { name: "Aktywne alarmy" });
}

beforeEach(() => {
  delete document.documentElement.dataset.theme;
  localStorage.clear();
});

it("grupuje powtórzone alarmy, otwiera ich sesję i rozwiązuje je jednym kliknięciem", async () => {
  const fetchMock = mockApi();
  render(<App />);
  const list = await alarmList();

  expect(await within(list).findByText("Upadek ×3")).toBeTruthy();
  fireEvent.click(within(list).getByRole("button", { name: /^Upadek ×3/ }));
  expect(await screen.findByRole("heading", { name: "Jan Kowalski" })).toBeTruthy();
  fireEvent.click(within(list).getByRole("button", { name: "Rozwiąż" }));
  const dialog = screen.getByRole("dialog", { name: "Rozwiązać alarm?" });
  expect(calls(fetchMock, "/resolve")).toHaveLength(0);
  fireEvent.click(within(dialog).getByRole("button", { name: "Rozwiąż" }));

  await waitFor(() => expect(calls(fetchMock, "/resolve")).toHaveLength(3));
  expect(await within(list).findByText("Brak aktywnych alarmów")).toBeTruthy();
});

it("nowy alarm pojawia się jako popup, który otwiera sesję strażaka", async () => {
  const alarms = [fall(1)];
  mockApi({ alarms });
  render(<App />);
  const list = await alarmList();
  await within(list).findByText("Upadek");
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());

  alarms.unshift({ ...fall(2), alarmType: "NO_MOTION" });
  const popup = await screen.findByRole("alert");

  fireEvent.click(within(popup).getByRole("button", { name: "Pokaż" }));

  expect((await screen.findByRole("heading", { name: "Jan Kowalski" })).title).toBe("Jan Kowalski");
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
});

it("okienko rozwiązanego alarmu znika", async () => {
  const alarms = [{ ...fall(1), alarmType: "SOS" }];
  mockApi({ alarms });
  render(<App />);
  await screen.findByRole("alert");

  alarms[0].resolvedAt = jan.startedAt;

  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
});

it("SOS trwający przy otwarciu strony pokazuje okienko, które można ukryć", async () => {
  mockApi({ alarms: [{ ...fall(2), alarmType: "SOS" }, fall(1)] });
  render(<App />);

  const popup = await screen.findByRole("alert");
  expect(within(popup).getByText("SOS")).toBeTruthy();
  fireEvent.click(within(popup).getByRole("button", { name: "Ukryj" }));

  expect(screen.queryByRole("alert")).toBeNull();
});

it("ukryte okienko nie wraca, gdy nowszy alarm z grupy rozwiąże ktoś inny", async () => {
  const alarms = [{ ...fall(2), alarmType: "SOS" }, { ...fall(1), alarmType: "SOS" }];
  mockApi({ alarms });
  render(<App />);
  const popup = await screen.findByRole("alert");
  fireEvent.click(within(popup).getByRole("button", { name: "Ukryj" }));

  alarms[0].resolvedAt = jan.startedAt;
  await within(await alarmList()).findByText("SOS");

  expect(screen.queryByRole("alert")).toBeNull();
});

it("kończy sesję z menu dopiero po potwierdzeniu w oknie aplikacji", async () => {
  const fetchMock = mockApi();
  render(<App />);

  await chooseFromMenu("Zakończ sesję");
  const first = screen.getByRole("dialog", { name: "Zakończyć sesję?" });
  expect(first.querySelector(".modal-header button")).toBeNull();
  expect(first.lastElementChild).toBe(within(first).getByRole("button", { name: "Zamknij" }).parentElement);
  fireEvent.click(within(first).getByRole("button", { name: "Zamknij" }));
  await noDialog();
  expect(calls(fetchMock, "/end")).toHaveLength(0);

  clickMenuItem("Zakończ sesję");
  const second = screen.getByRole("dialog", { name: "Zakończyć sesję?" });
  fireEvent.click(within(second).getByRole("button", { name: "Zakończ sesję" }));

  expect(await screen.findByText("Zakończona")).toBeTruthy();
  expect(screen.getByText("Pomiary: 1")).toBeTruthy();
  expect(calls(fetchMock, "/end")).toHaveLength(1);
});

it("Esc zamyka okno i oddaje fokus przyciskowi, który je otworzył", async () => {
  mockApi();
  render(<App />);
  await findJan();
  const button = screen.getByRole("button", { name: "Archiwum" });

  button.focus();
  fireEvent.click(button);
  const dialog = screen.getByRole("dialog", { name: "Archiwum sesji" });
  expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Zamknij" }));
  pressEscape(dialog);

  await noDialog();
  await waitFor(() => expect(document.activeElement).toBe(button));
});

it("pauza zatrzymuje obraz na klatce, a wznowienie cofa go o czas pauzy", async () => {
  vi.setSystemTime(START + 60000);
  mockApi();
  render(<App />);
  fireEvent.click(await findJan());
  expect(screen.getAllByText("Łączenie…")).toHaveLength(2);
  expect(screen.queryByText(/^Brak danych z kasku/)).toBeNull();
  await waitFor(() => expect(imagePath()).toBe("/api/incidents/1/live?online=true"));

  fireEvent.click(screen.getByRole("button", { name: "Wstrzymaj" }));
  expect(imagePath()).toBe("/api/incidents/1/frame?at=2026-09-21T10:01:00.000Z");
  vi.setSystemTime(START + 72000);
  fireEvent.click(screen.getByRole("button", { name: "Wznów" }));

  await waitFor(() => expect(imagePath()).toBe("/api/incidents/1/replay?delaySeconds=12&online=true"));
});

it("kask, który milczy, po czasie na połączenie dostaje status braku danych", async () => {
  vi.setSystemTime(START);
  mockApi({ silentHelmet: true });
  render(<App />);
  fireEvent.click(await findJan());
  expect(screen.getAllByText("Łączenie…")).toHaveLength(2);

  vi.setSystemTime(START + ONLINE_TIMEOUT);

  expect(await screen.findByText(/^Brak danych z kasku/)).toBeTruthy();
  expect(screen.getByText("Brak obrazu z kamery")).toBeTruthy();
});

it("błąd operacji zostaje na ekranie do zamknięcia", async () => {
  mockApi({ rejected: "PUT /api/incidents/1/end" });
  render(<App />);

  await chooseFromMenu("Zakończ sesję");
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Zakończ sesję" }));
  const message = await screen.findByText("Operacja nie powiodła się");

  fireEvent.click(within(screen.getByRole("alert")).getByRole("button", { name: "Zamknij" }));

  await waitFor(() => expect(message.isConnected).toBe(false));
});

it.each(["Progi alarmów", "Zmień nazwę"])("błąd wcześniejszej operacji nie pokazuje się w oknie „%s”", async name => {
  mockApi({ rejected: "PUT /api/incidents/1/end" });
  render(<App />);

  await chooseFromMenu("Zakończ sesję");
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Zakończ sesję" }));
  await screen.findByText("Operacja nie powiodła się");
  fireEvent.click(screen.getByRole("button", { name, hidden: true }));

  expect(screen.getByRole("dialog")).toBeTruthy();
  expect(screen.queryByText("Operacja nie powiodła się")).toBeNull();
});

it("archiwum filtruje sesje, odtwarza nagranie zakończonej od początku i pobiera do niego pomiary całej sesji", async () => {
  const fetchMock = mockApi();
  vi.setSystemTime(START);
  render(<App />);
  fireEvent.click(await findJan());
  await waitFor(() => expect(screen.queryByRole("button", { name: /^Anna Nowak/ })).toBeNull());

  const archive = openArchive();
  fireEvent.change(within(archive).getByLabelText("Szukaj"), { target: { value: "anna" } });

  expect(within(archive).queryByText("Jan Kowalski")).toBeNull();
  fireEvent.click(within(archive).getByRole("button", { name: "Otwórz" }));
  expect(archive.isConnected).toBe(false);

  expect(await screen.findByRole("heading", { name: "Anna Nowak" })).toBeTruthy();
  expect(imagePath()).toBe("/api/incidents/3/recording?from=2026-09-20T10:00:00.000Z");
  await waitFor(() => expect(screen.queryByRole("button", { name: "Na żywo" })).toBeNull());
  expect(screen.getByRole("button", { name: "Wstrzymaj" })).toBeTruthy();
  expect(screen.getByText("0:00")).toBeTruthy();
  expect(calls(fetchMock, "GET /api/telemetry/incident/3?from=2026-09-20T10:00:00Z")).toHaveLength(1);
});

it("archiwum filtruje sesje po dacie i statusie", async () => {
  mockApi();
  render(<App />);
  await findJan();
  const archive = openArchive();

  function filter(label: string, value: string) {
    fireEvent.change(within(archive).getByLabelText(label), { target: { value } });
    return within(archive).getAllByRole("row").slice(1).map(line => line.children[0].textContent);
  }

  expect(filter("Od", "2026-09-21")).toEqual(["Jan Kowalski"]);
  expect(filter("Od", "")).toEqual(["Anna Nowak", "Jan Kowalski"]);
  expect(filter("Do", "2026-09-20")).toEqual(["Anna Nowak"]);
  filter("Do", "");
  expect(filter("Status", "IN_PROGRESS")).toEqual(["Jan Kowalski"]);
});

it("archiwum czeka na listę sesji, zanim napisze, że nic nie znalazło", () => {
  mockApi();
  render(<App />);
  const archive = openArchive();

  expect(within(archive).getByText("Ładowanie…")).toBeTruthy();
  expect(within(archive).queryByText("Brak sesji dla wybranych filtrów")).toBeNull();
});

it("usuwa zakończoną sesję z menu dopiero po potwierdzeniu, a trwającej usunąć się nie da", async () => {
  const fetchMock = mockApi();
  render(<App />);

  fireEvent.click(await findJan());
  expect(menuButtons().map(button => button.textContent)).toEqual(["Zmień nazwę", "Zakończ sesję", "Zamknij"]);
  fireEvent.click(within(openArchive()).getAllByRole("button", { name: "Otwórz" })[0]);
  await screen.findByRole("heading", { name: "Anna Nowak" });
  expect(menuButtons().map(button => button.textContent)).toEqual(["Zmień nazwę", "Usuń sesję", "Zamknij"]);
  clickMenuItem("Usuń sesję");
  const dialog = screen.getByRole("dialog", { name: "Usunąć sesję?" });
  expect(within(dialog).getByText(/Tej operacji nie można cofnąć/)).toBeTruthy();
  expect(calls(fetchMock, "DELETE")).toHaveLength(0);
  fireEvent.click(within(dialog).getByRole("button", { name: "Usuń sesję" }));

  await waitFor(() => expect(screen.queryByRole("heading", { name: "Anna Nowak" })).toBeNull());
  expect(calls(fetchMock, "DELETE /api/incidents/3")).toHaveLength(1);
  expect(screen.queryByRole("alert")).toBeNull();
});

it("jednym przyciskiem zapisuje wszystkie progi alarmów", async () => {
  const fetchMock = mockApi();
  render(<App />);

  const dialog = openThresholds();
  fireEvent.change(await firstLimit(dialog), { target: { value: "" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Zapisz" }));
  expect(calls(fetchMock, "PUT")).toHaveLength(0);

  await changeFirstLimit(dialog);
  fireEvent.click(within(dialog).getAllByLabelText("Włączony")[1]);
  fireEvent.click(within(dialog).getAllByLabelText("Włączony")[2]);
  expect(within(dialog).getByText("CO i gazy palne (intensywność) (V)")).toBeTruthy();

  expect(within(dialog).getAllByRole("button", { name: "Zapisz" })).toHaveLength(1);
  fireEvent.click(within(dialog).getByRole("button", { name: "Zapisz" }));

  await waitFor(() => expect(calls(fetchMock, "PUT /api/alarm-thresholds/")).toHaveLength(4));
  expect(body(fetchMock, "PUT /api/alarm-thresholds/TEMPERATURE")).toEqual({ ...temperature, threshold: 60 });
  expect(body(fetchMock, "PUT /api/alarm-thresholds/CO2_PPM")).toEqual({ ...co2, enabled: true });
  expect(body(fetchMock, "PUT /api/alarm-thresholds/TVOC_PPB")).toEqual({ ...tvoc, enabled: false });
  expect(body(fetchMock, "PUT /api/alarm-thresholds/GAS_VOLTAGE")).toEqual(gas);
  await noDialog();
  await waitFor(() => expect(calls(fetchMock, "GET /api/alarm-thresholds")).toHaveLength(2));
});

it("błąd zapisu progów pokazuje się w otwartym oknie, a okno zostaje", async () => {
  mockApi({ rejected: "PUT /api/alarm-thresholds/" });
  render(<App />);

  const dialog = openThresholds();
  await changeFirstLimit(dialog);
  fireEvent.click(within(dialog).getByRole("button", { name: "Zapisz" }));

  expect((await within(dialog).findByRole("alert")).textContent).toBe("Operacja nie powiodła się");
  expect(screen.getAllByRole("alert")).toHaveLength(1);
  expect((await firstLimit(dialog)).value).toBe("60");

  fireEvent.click(within(dialog).getByRole("button", { name: "Zamknij" }));
  fireEvent.click(screen.getByRole("button", { name: "Porzuć" }));
  await noDialog();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("pyta przed porzuceniem niezapisanych progów", async () => {
  mockApi();
  render(<App />);

  const dialog = openThresholds();
  const limit = await firstLimit(dialog);
  pressEscape(dialog);
  await noDialog();

  const again = openThresholds();
  await changeFirstLimit(again);
  pressEscape(again);
  const question = screen.getByRole("dialog", { name: "Porzucić zmiany?" });
  pressEscape(question);

  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Porzucić zmiany?" })).toBeNull());
  expect((await firstLimit(again)).value).toBe("60");
  fireEvent.click(within(again).getByRole("button", { name: "Zamknij" }));
  fireEvent.click(within(screen.getByRole("dialog", { name: "Porzucić zmiany?" })).getByRole("button", { name: "Porzuć" }));

  await noDialog();
  await waitFor(() => expect(limit.isConnected).toBe(false));
});

it("okno progów zamknięte przez przeglądarkę da się otworzyć ponownie", async () => {
  mockApi();
  render(<App />);

  const dialog = openThresholds();
  await changeFirstLimit(dialog);
  pressEscape(dialog);
  dialog.removeAttribute("open");
  fireEvent(dialog, new Event("close"));
  await noDialog();

  expect((await firstLimit(openThresholds())).value).toBe("80");
});

it("zmienia nazwę sesji z menu", async () => {
  const fetchMock = mockApi();
  render(<App />);

  await chooseFromMenu("Zmień nazwę");
  const dialog = screen.getByRole("dialog", { name: "Zmień nazwę sesji" });
  const input = within(dialog).getByLabelText<HTMLInputElement>("Nazwa sesji");
  expect(document.activeElement).toBe(input);

  fireEvent.change(input, { target: { value: "" } });
  expect(input.checkValidity()).toBe(false);
  fireEvent.change(input, { target: { value: "Zastęp 2" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Zapisz" }));

  await noDialog();
  expect(body(fetchMock, "PUT /api/incidents/1/code")).toEqual({ code: "Zastęp 2" });
  expect(await screen.findByRole("heading", { name: "Zastęp 2" })).toBeTruthy();
  await waitFor(() =>
    expect(requestsAfter(fetchMock, "PUT /api/incidents/1/code")).toContain(
      "GET /api/incidents, GET /api/alarms/active, GET /api/alarm-thresholds"
    )
  );
});

it("lista sesji jest od najnowszej, bez względu na kolejność z serwera", async () => {
  mockApi({ incidents: [jan, { ...jan, id: 5, code: "Ewa Lis" }] });
  render(<App />);
  await findJan();

  const names = screen.getAllByRole("button", { name: /start/ }).map(button => button.querySelector("strong")?.textContent);
  expect(names).toEqual(["Ewa Lis", "Jan Kowalski"]);
});

it("pozycja Zamknij w menu zamyka widok sesji", async () => {
  mockApi();
  render(<App />);

  await chooseFromMenu("Zamknij");

  await waitFor(() => expect(screen.queryByRole("heading", { name: "Jan Kowalski" })).toBeNull());
});

it("gdy serwer nie odpowiada, okno oczekiwania przykrywa resztę i znika samo po jego powrocie", async () => {
  const options: Options = { unreachable: "GET /api/alarms" };
  mockApi(options);
  render(<App />);
  const list = await alarmList();
  const archive = openArchive();

  const status = await screen.findByRole("status");
  expect(status.textContent).toBe("Oczekiwanie na połączenie z serwerem");
  expect(status.closest("dialog")).toHaveProperty("open", true);
  expect(within(list).queryByText("Brak aktywnych alarmów")).toBeNull();

  options.unreachable = undefined;
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  expect(archive).toHaveProperty("open", true);
});

it("przełącza motyw i zapamiętuje wybór", () => {
  mockApi();
  render(<App />);

  fireEvent.click(screen.getByRole("button", { name: "Włącz ciemny motyw" }));

  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(localStorage.getItem("theme")).toBe("dark");
  expect(screen.getByRole("button", { name: "Włącz jasny motyw" })).toBeTruthy();
});
