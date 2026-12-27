import {
  Building2,
  CheckSquare,
  Columns3,
  LayoutDashboard,
  Users,
} from "lucide-react";

export type Row = Record<string, any>;

export type User = {
  id: number;
  name: string;
  role: "ADMIN" | "SALES";
  email: string;
  isDemo: boolean;
  demoExpiresAt: string | null;
};

export type Page = "Overview" | "Companies" | "Contacts" | "Pipeline" | "Tasks";

export const stages = [
  "NEW",
  "CONTACTED",
  "DEMO_SCHEDULED",
  "PROPOSAL_SENT",
  "WON",
  "LOST",
];

export const label = (s: string) =>
  s
    .toLowerCase()
    .split("_")
    .map((s) => s[0].toUpperCase() + s.slice(1))
    .join(" ");

export const money = (v: unknown) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(v));

export const day = (s: string) => s?.slice(0, 10);

export let csrf = "";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public issues: string[] = [],
  ) {
    super([message, ...issues].join(" · "));
  }
}

export async function api(path: string, method = "GET", body?: unknown) {
  const requestCsrf = csrf;
  const response = await fetch("/api" + path, {
    method,
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...(method === "GET" ? {} : { "x-csrf-token": requestCsrf }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data =
    response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    const error = new ApiError(
      response.status,
      data?.message || response.statusText,
      data?.issues,
    );
    if (
      response.status === 401 &&
      path !== "/auth/login" &&
      requestCsrf === csrf
    )
      window.dispatchEvent(new Event("session-expired"));
    throw error;
  }
  return data;
}

export const endpoints: Record<Page, string> = {
  Overview: "",
  Companies: "companies",
  Contacts: "contacts",
  Pipeline: "opportunities",
  Tasks: "tasks",
};

export const icons = {
  Overview: LayoutDashboard,
  Companies: Building2,
  Contacts: Users,
  Pipeline: Columns3,
  Tasks: CheckSquare,
};

export function setCsrf(value: string) {
  csrf = value;
}
