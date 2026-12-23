const viteEnv = (
  import.meta as ImportMeta & {
    env?: {
      PROD?: boolean;
      VITE_API_BASE_URL?: string;
      VITE_DEPLOYMENT_TARGET?: string;
    };
  }
).env;

const configuredApiBaseUrl = (viteEnv?.VITE_API_BASE_URL ?? "")
  .trim()
  .replace(/\/+$/, "");

function getConfiguredApiBaseUrl(): string {
  if (viteEnv?.VITE_DEPLOYMENT_TARGET === "vercel" && !configuredApiBaseUrl) {
    throw new Error(
      "VITE_API_BASE_URL is required for Vercel deployment. Set it to your Render API URL.",
    );
  }
  return configuredApiBaseUrl;
}

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const baseUrl = getConfiguredApiBaseUrl();
  return baseUrl ? `${baseUrl}${normalizedPath}` : normalizedPath;
}

export function getApiOrigin(): string {
  const baseUrl = getConfiguredApiBaseUrl();
  return baseUrl || window.location.origin;
}
