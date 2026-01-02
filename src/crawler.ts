import axios from "axios";
import puppeteer, { Browser, Page } from "puppeteer";
import cliProgress from "cli-progress";
import { parseHtml } from "./parser.js";
import { htmlToMarkdown } from "./converter.js";
import { normalizeUrl, urlToFilePath, writeMarkdownFile } from "./utils.js";

export interface CrawlOptions {
  baseUrl: string;
  outputDir: string;
  selector?: string;
  useJavaScript?: boolean;
}

interface PageResult {
  url: string;
  filePath: string;
  success: boolean;
  error?: string;
}

interface Fetcher {
  fetch(url: string): Promise<string | null>;
  close(): Promise<void>;
}

/**
 * Simple HTTP fetcher using axios
 */
class StaticFetcher implements Fetcher {
  async fetch(url: string): Promise<string | null> {
    try {
      const response = await axios.get(url, {
        headers: {
          "User-Agent": "doc2md/1.0 (Documentation Crawler)",
        },
        timeout: 30000,
      });

      const contentType = response.headers["content-type"] || "";
      if (!contentType.includes("text/html")) return null;

      return response.data;
    } catch {
      return null;
    }
  }

  async close(): Promise<void> {
    // Nothing to close
  }
}

/**
 * JavaScript-enabled fetcher using Puppeteer
 */
class BrowserFetcher implements Fetcher {
  private browser: Browser | null = null;

  private async getBrowser(): Promise<Browser> {
    if (!this.browser) {
      this.browser = await puppeteer.launch({
        headless: true,
        args: ["--no-sandbox", "--disable-setuid-sandbox"],
      });
    }
    return this.browser;
  }

  async fetch(url: string): Promise<string | null> {
    try {
      const browser = await this.getBrowser();
      const page = await browser.newPage();

      await page.setUserAgent("doc2md/1.0 (Documentation Crawler)");
      await page.goto(url, {
        waitUntil: "networkidle2",
        timeout: 60000,
      });

      // Wait for content to render
      await page.evaluate(() => new Promise((r) => setTimeout(r, 1000)));

      // Try to dismiss cookie banners
      await this.dismissCookieBanners(page);

      // Wait a bit more after dismissing
      await page.evaluate(() => new Promise((r) => setTimeout(r, 500)));

      const html = await page.content();
      await page.close();

      return html;
    } catch {
      return null;
    }
  }

  private async dismissCookieBanners(page: Page): Promise<void> {
    // Common button selectors for accepting/declining cookies
    const buttonSelectors = [
      // Accept buttons
      'button[id*="accept"]',
      'button[class*="accept"]',
      'a[id*="accept"]',
      'a[class*="accept"]',
      '[data-testid*="accept"]',
      // Decline/Reject buttons
      'button[id*="decline"]',
      'button[class*="decline"]',
      'button[id*="reject"]',
      'button[class*="reject"]',
      // Close buttons
      'button[class*="close"]',
      '[aria-label="Close"]',
      '[aria-label="Dismiss"]',
      // Generic consent buttons
      'button[id*="consent"]',
      'button[class*="consent"]',
      // Common text patterns
      'button:has-text("Accept")',
      'button:has-text("Decline")',
      'button:has-text("Continue")',
      'button:has-text("OK")',
    ];

    for (const selector of buttonSelectors) {
      try {
        const button = await page.$(selector);
        if (button) {
          await button.click();
          return; // Stop after first successful click
        }
      } catch {
        // Ignore errors, try next selector
      }
    }
  }

  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }
}

/**
 * Crawl all pages under the base URL and convert to Markdown
 */
export async function crawl(options: CrawlOptions): Promise<void> {
  const { baseUrl, outputDir, selector, useJavaScript } = options;

  // Normalize base URL
  const normalizedBase = normalizeUrl(baseUrl);

  console.log(`\nStarting crawl of: ${normalizedBase}`);
  console.log(`Output directory: ${outputDir}`);
  console.log(`JavaScript rendering: ${useJavaScript ? "enabled" : "disabled"}\n`);

  // Create appropriate fetcher
  const fetcher: Fetcher = useJavaScript
    ? new BrowserFetcher()
    : new StaticFetcher();

  try {
    // Phase 1: Discover all URLs
    console.log("Phase 1: Discovering pages...\n");
    const urls = await discoverUrls(normalizedBase, selector, fetcher);

    if (urls.size === 0) {
      console.log("No pages found to crawl.");
      return;
    }

    console.log(`\nFound ${urls.size} pages to convert.\n`);

    // Phase 2: Convert all pages
    console.log("Phase 2: Converting to Markdown...\n");
    const results = await convertPages(
      Array.from(urls),
      normalizedBase,
      outputDir,
      selector,
      fetcher
    );

    // Print summary
    printSummary(results);
  } finally {
    await fetcher.close();
  }
}

/**
 * Discover all URLs under the base URL
 */
async function discoverUrls(
  baseUrl: string,
  selector: string | undefined,
  fetcher: Fetcher
): Promise<Set<string>> {
  const discovered = new Set<string>();
  const queue: string[] = [baseUrl];
  const processed = new Set<string>();

  const progressBar = new cliProgress.SingleBar(
    {
      format: "Discovering | {bar} | {value} pages found | Current: {url}",
      barCompleteChar: "\u2588",
      barIncompleteChar: "\u2591",
      hideCursor: true,
    },
    cliProgress.Presets.shades_classic
  );

  progressBar.start(100, 0, { url: baseUrl.substring(0, 50) });

  while (queue.length > 0) {
    const url = queue.shift()!;

    if (processed.has(url)) continue;
    processed.add(url);

    const html = await fetcher.fetch(url);
    if (!html) continue;

    discovered.add(url);

    // Parse and extract links
    const { links } = parseHtml(html, url, baseUrl, selector);

    // Add new links to queue
    for (const link of links) {
      const normalized = normalizeUrl(link);
      if (!processed.has(normalized) && !queue.includes(normalized)) {
        queue.push(normalized);
      }
    }

    progressBar.update(discovered.size, {
      url: url.substring(0, 50) + (url.length > 50 ? "..." : ""),
    });
  }

  progressBar.stop();
  return discovered;
}

/**
 * Convert all pages to Markdown
 */
async function convertPages(
  urls: string[],
  baseUrl: string,
  outputDir: string,
  selector: string | undefined,
  fetcher: Fetcher
): Promise<PageResult[]> {
  const results: PageResult[] = [];

  const progressBar = new cliProgress.SingleBar(
    {
      format:
        "Converting | {bar} | {percentage}% | {value}/{total} | {url}",
      barCompleteChar: "\u2588",
      barIncompleteChar: "\u2591",
      hideCursor: true,
    },
    cliProgress.Presets.shades_classic
  );

  progressBar.start(urls.length, 0, { url: "" });

  for (let i = 0; i < urls.length; i++) {
    const url = urls[i];
    const filePath = urlToFilePath(url, baseUrl);

    progressBar.update(i + 1, {
      url: url.substring(0, 40) + (url.length > 40 ? "..." : ""),
    });

    try {
      const html = await fetcher.fetch(url);

      if (!html) {
        results.push({ url, filePath, success: false, error: "Failed to fetch" });
        continue;
      }

      const { title, content } = parseHtml(html, url, baseUrl, selector);
      const markdown = htmlToMarkdown(content, title);

      await writeMarkdownFile(outputDir, filePath, markdown);

      results.push({ url, filePath, success: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      results.push({ url, filePath, success: false, error: message });
    }
  }

  progressBar.stop();
  return results;
}

/**
 * Print summary of conversion results
 */
function printSummary(results: PageResult[]): void {
  const successful = results.filter((r) => r.success);
  const failed = results.filter((r) => !r.success);

  console.log("\n" + "=".repeat(60));
  console.log("SUMMARY");
  console.log("=".repeat(60));
  console.log(`Total pages:     ${results.length}`);
  console.log(`Successful:      ${successful.length}`);
  console.log(`Failed:          ${failed.length}`);

  if (failed.length > 0) {
    console.log("\nFailed pages:");
    for (const result of failed) {
      console.log(`  - ${result.url}`);
      console.log(`    Error: ${result.error}`);
    }
  }

  console.log("=".repeat(60) + "\n");
}
