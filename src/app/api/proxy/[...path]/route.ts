import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL = (process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(
  /\/+$/,
  "",
);
const SERVER_API_KEY = process.env.API_KEY || "";

async function forward(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const joined = path.join("/");
  if (!joined || !(joined === "health" || joined.startsWith("api/"))) {
    return NextResponse.json({ detail: "Not found" }, { status: 404 });
  }

  const targetUrl = new URL(`${BACKEND_URL}/${joined}`);
  req.nextUrl.searchParams.forEach((value, key) => {
    targetUrl.searchParams.append(key, value);
  });

  const headers = new Headers();
  const contentType = req.headers.get("content-type");
  const accept = req.headers.get("accept");
  const reqId = req.headers.get("x-request-id");
  const authHeader = req.headers.get("authorization");
  const cookieHeader = req.headers.get("cookie");
  if (contentType) headers.set("content-type", contentType);
  if (accept) headers.set("accept", accept);
  if (reqId) headers.set("x-request-id", reqId);
  if (authHeader) headers.set("authorization", authHeader);
  if (cookieHeader) headers.set("cookie", cookieHeader);
  if (SERVER_API_KEY) {
    headers.set("X-API-Key", SERVER_API_KEY);
  } else {
    const incomingKey = req.headers.get("x-api-key");
    if (incomingKey) headers.set("X-API-Key", incomingKey);
  }

  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  const body = hasBody ? await req.arrayBuffer() : undefined;

  let upstream: Response;
  try {
    upstream = await fetch(targetUrl, {
      method: req.method,
      headers,
      body,
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ detail: "Backend service unreachable" }, { status: 502 });
  }

  const respHeaders = new Headers();
  for (const h of ["content-type", "content-disposition", "x-request-id", "retry-after", "set-cookie"]) {
    const v = upstream.headers.get(h);
    if (v) respHeaders.set(h, v);
  }

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: respHeaders,
  });
}

export const GET = forward;
export const POST = forward;
export const PATCH = forward;
export const DELETE = forward;
