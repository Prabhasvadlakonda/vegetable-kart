const API_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "http://localhost:8000/api/v1";

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type Options = Omit<RequestInit, "body"> & { body?: unknown; rawBody?: BodyInit };

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const { body, rawBody, headers, ...rest } = options;
  const requestHeaders = new Headers(headers);
  let payload = rawBody;
  if (body !== undefined && rawBody === undefined) {
    requestHeaders.set("Content-Type", "application/json");
    payload = JSON.stringify(body);
  }

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...rest,
      body: payload,
      headers: requestHeaders,
      credentials: "include",
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      "Cannot reach the Vegetable Kart server. Is the API running on port 8000?",
      0,
      "network_error",
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type") ?? "";
  const data = contentType.includes("application/json")
    ? await response.json().catch(() => null)
    : await response.text().catch(() => null);

  if (!response.ok) {
    const record = (data ?? {}) as Record<string, unknown>;
    const detail =
      typeof record.detail === "string"
        ? record.detail
        : typeof record.message === "string"
          ? record.message
          : "Something went wrong. Please try again.";
    throw new ApiError(detail, response.status, record.code as string | undefined, record);
  }

  return data as T;
}

export function apiUrl(path: string): string {
  return `${API_URL}${path}`;
}

export function wsUrl(path: string): string {
  const configured = process.env.NEXT_PUBLIC_WS_URL?.replace(/\/$/, "");
  if (configured) return `${configured}${path}`;
  return API_URL.replace(/^http/, "ws") + path;
}

export function imageUrl(path: string | null | undefined): string {
  if (!path) return "/products/tomato.jpg";
  if (path.startsWith("http") || path.startsWith("data:")) return path;
  return path.startsWith("/") ? path : `/${path}`;
}
