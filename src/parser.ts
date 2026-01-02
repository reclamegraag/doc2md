import * as cheerio from "cheerio";
import type { AnyNode } from "domhandler";
import { resolveUrl, isUnderBaseUrl } from "./utils.js";

export interface ParseResult {
  title: string;
  content: string;
  links: string[];
}

// Selectors to try for main content (in order of priority)
const MAIN_CONTENT_SELECTORS = [
  // Common documentation selectors
  "main",
  "article",
  '[role="main"]',
  ".content",
  ".main-content",
  "#content",
  "#main-content",
  ".documentation",
  ".docs-content",
  ".markdown-body",
  // Autodesk-specific
  ".container-content",
  ".expanding-container",
  ".app-content-form",
];

// Elements to remove (navigation, sidebars, modals, etc.)
const ELEMENTS_TO_REMOVE = [
  // Navigation
  "nav",
  "header",
  "footer",
  "aside",
  ".sidebar",
  ".navigation",
  ".nav",
  ".menu",
  ".toc",
  ".breadcrumb",
  ".breadcrumbs",
  '[role="navigation"]',
  '[role="banner"]',
  '[role="contentinfo"]',
  // Scripts and styles
  "script",
  "style",
  "noscript",
  // Media (user requested removal)
  "iframe",
  "img",
  "picture",
  "video",
  "audio",
  "svg",
  "canvas",
  // Ads and social
  ".ad",
  ".advertisement",
  ".social-share",
  ".comments",
  // Cookie banners and modals
  '[role="dialog"]',
  '[role="alertdialog"]',
  '[aria-modal="true"]',
  ".modal",
  ".dialog",
  ".popup",
  ".overlay",
  ".cookie",
  ".cookie-banner",
  ".cookie-consent",
  ".consent",
  ".gdpr",
  ".privacy-banner",
  "#cookie",
  "#consent",
  "#gdpr",
  "[class*='cookie']",
  "[class*='consent']",
  "[class*='modal']",
  "[id*='cookie']",
  "[id*='consent']",
  // OneTrust (common enterprise cookie consent)
  "#onetrust-consent-sdk",
  "#onetrust-banner-sdk",
  ".onetrust-pc-dark-filter",
  ".ot-sdk-container",
  "[class*='onetrust']",
  "[id*='onetrust']",
  // Autodesk specific
  ".adsk-cookie-consent",
  ".privacy-settings",
  "[class*='privacy']",
  ".x-banner",
];

/**
 * Parse HTML and extract main content and links
 */
export function parseHtml(
  html: string,
  pageUrl: string,
  baseUrl: string,
  customSelector?: string
): ParseResult {
  const $ = cheerio.load(html);

  // Extract links before cleaning (they might be in nav elements)
  const links = extractLinks($, pageUrl, baseUrl);

  // Clean the entire document first (remove modals, cookie banners, etc.)
  cleanDocument($);

  // Get title (after cleaning to avoid picking up modal titles)
  const title = $("h1").first().text().trim() || $("title").text().trim() || "Untitled";

  // Find main content
  let $content: cheerio.Cheerio<AnyNode>;

  if (customSelector) {
    $content = $(customSelector);
    if ($content.length === 0) {
      console.warn(`Custom selector "${customSelector}" not found, falling back to heuristics`);
      $content = findMainContent($);
    }
  } else {
    $content = findMainContent($);
  }

  return {
    title,
    content: $content.html() || "",
    links,
  };
}

/**
 * Clean the entire document by removing unwanted elements
 */
function cleanDocument($: cheerio.CheerioAPI): void {
  for (const selector of ELEMENTS_TO_REMOVE) {
    $(selector).remove();
  }
}

/**
 * Find main content using heuristics
 */
function findMainContent($: cheerio.CheerioAPI): cheerio.Cheerio<AnyNode> {
  // Try predefined selectors
  for (const selector of MAIN_CONTENT_SELECTORS) {
    const $el = $(selector);
    if ($el.length > 0) {
      return $el.first();
    }
  }

  // Fallback: find the div with most text content
  let maxTextLength = 0;
  let bestElement: cheerio.Cheerio<AnyNode> = $("body");

  $("div").each((_, el) => {
    const $el = $(el);
    const textLength = $el.text().length;
    if (textLength > maxTextLength) {
      maxTextLength = textLength;
      bestElement = $el;
    }
  });

  return bestElement;
}

/**
 * Extract all links under the base URL
 */
function extractLinks(
  $: cheerio.CheerioAPI,
  pageUrl: string,
  baseUrl: string
): string[] {
  const links: Set<string> = new Set();

  $("a[href]").each((_, el) => {
    const href = $(el).attr("href");
    if (!href) return;

    // Skip anchors, javascript, mailto, etc.
    if (
      href.startsWith("#") ||
      href.startsWith("javascript:") ||
      href.startsWith("mailto:") ||
      href.startsWith("tel:")
    ) {
      return;
    }

    // Resolve relative URLs
    const resolved = resolveUrl(href, pageUrl);
    if (!resolved) return;

    // Only include URLs under the base URL
    if (isUnderBaseUrl(resolved, baseUrl)) {
      // Normalize: remove hash and trailing slash
      const normalized = resolved.split("#")[0].replace(/\/$/, "");
      links.add(normalized);
    }
  });

  return Array.from(links);
}
