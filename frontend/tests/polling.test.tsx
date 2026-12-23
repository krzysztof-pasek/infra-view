import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { RETRY_TIMEOUT } from "../src/config";
import { usePolling } from "../src/usePolling";

const ONE_MINUTE = 60000;

it("zachowuje dane po błędzie", async () => {
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(Response.json(1))
    .mockResolvedValueOnce(new Response(null, { status: 500 }));
  vi.stubGlobal("fetch", fetchMock);
  const { result, rerender } = renderHook(({ version }) => usePolling<number>("/test", ONE_MINUTE, version), {
    initialProps: { version: 0 },
  });
  await waitFor(() => expect(result.current.data).toBe(1));

  rerender({ version: 1 });

  await waitFor(() => expect(result.current.failed).toBe(true));
  expect(result.current.data).toBe(1);
});

it("nie pokazuje danych poprzedniego adresu", async () => {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => Response.json(url)));
  const { result, rerender } = renderHook(({ path }) => usePolling<string>(path, ONE_MINUTE), {
    initialProps: { path: "/a" },
  });
  await waitFor(() => expect(result.current.data).toBe("/api/a"));

  rerender({ path: "/b" });

  expect(result.current.data).toBeNull();
  await waitFor(() => expect(result.current.data).toBe("/api/b"));
});

it("po zerwaniu połączenia wraca do pobierania danych, nie czekając pełnego odstępu", async () => {
  vi.useFakeTimers();
  const fetchMock = vi.fn()
    .mockRejectedValueOnce(new TypeError("Failed to fetch"))
    .mockImplementation(async () => Response.json(1));
  vi.stubGlobal("fetch", fetchMock);
  const { result } = renderHook(() => usePolling<number>("/test", ONE_MINUTE));

  await act(() => vi.advanceTimersByTimeAsync(10));
  expect(result.current.failed).toBe(true);

  await act(() => vi.advanceTimersByTimeAsync(RETRY_TIMEOUT));
  expect(result.current.data).toBe(1);
  expect(result.current.failed).toBe(false);
});
