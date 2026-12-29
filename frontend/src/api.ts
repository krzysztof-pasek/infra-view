const TIMEOUT = 5000;

export async function api(path: string, method = "GET", body: unknown = null) {
  const options: RequestInit = { method, signal: AbortSignal.timeout(TIMEOUT) };

  if (body !== null) {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(body);
  }

  const response = await fetch(`/api${path}`, options);

  if (!response.ok) {
    throw new Error(`Error ${response.status}`);
  }

  return response;
}
