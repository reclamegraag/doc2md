import { mkdir, writeFile } from "fs/promises";
import { dirname, join } from "path";
import { URL } from "url";

/**
 * Check if a URL is under the base URL
 */
export function isUnderBaseUrl(url: string, baseUrl: string): boolean {
  try {
    const target = new URL(url);
    const base = new URL(baseUrl);

    // Must be same origin
    if (target.origin !== base.origin) {
      return false;
    }

    // Path must start with base path
    const basePath = base.pathname.replace(/\/$/, "");
    return target.pathname.startsWith(basePath);
  } catch {
    return false;
  }
}

/**
 * Normalize a URL (remove hash, trailing slash)
 */
export function normalizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    // Remove trailing slash except for root
    if (parsed.pathname !== "/") {
      parsed.pathname = parsed.pathname.replace(/\/$/, "");
    }
    return parsed.href;
  } catch {
    return url;
  }
}

/**
 * Convert a URL to a file path relative to the base URL
 */
export function urlToFilePath(url: string, baseUrl: string): string {
  const target = new URL(url);
  const base = new URL(baseUrl);

  // Get the relative path from base
  const basePath = base.pathname.replace(/\/$/, "");
  let relativePath = target.pathname.replace(basePath, "");

  // Remove leading slash
  relativePath = relativePath.replace(/^\//, "");

  // If empty, use index
  if (!relativePath) {
    relativePath = "index";
  }

  // Replace problematic characters
  relativePath = relativePath.replace(/[<>:"|?*]/g, "_");

  // Add .md extension
  return relativePath + ".md";
}

/**
 * Write content to a file, creating directories as needed
 */
export async function writeMarkdownFile(
  outputDir: string,
  relativePath: string,
  content: string
): Promise<void> {
  const fullPath = join(outputDir, relativePath);
  const dir = dirname(fullPath);

  await mkdir(dir, { recursive: true });
  await writeFile(fullPath, content, "utf-8");
}

/**
 * Resolve a potentially relative URL against a base
 */
export function resolveUrl(href: string, pageUrl: string): string | null {
  try {
    return new URL(href, pageUrl).href;
  } catch {
    return null;
  }
}
