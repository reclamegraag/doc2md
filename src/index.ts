#!/usr/bin/env node

import { Command } from "commander";
import { crawl } from "./crawler.js";

const program = new Command();

program
  .name("doc2md")
  .description("Crawl online documentation and convert to Markdown files")
  .version("1.0.0")
  .requiredOption("-u, --url <url>", "Base URL to crawl (required)")
  .requiredOption("-o, --output <directory>", "Output directory (required)")
  .option(
    "-s, --selector <selector>",
    "CSS selector for main content (optional, uses heuristics by default)"
  )
  .option(
    "-j, --js",
    "Enable JavaScript rendering using headless browser (slower, for SPAs)"
  )
  .action(async (options) => {
    const { url, output, selector, js } = options;

    // Validate URL
    try {
      new URL(url);
    } catch {
      console.error(`Error: Invalid URL "${url}"`);
      process.exit(1);
    }

    // Ensure URL ends with /
    const baseUrl = url.endsWith("/") ? url : url + "/";

    try {
      await crawl({
        baseUrl,
        outputDir: output,
        selector,
        useJavaScript: js || false,
      });
    } catch (error) {
      console.error("Error:", error instanceof Error ? error.message : error);
      process.exit(1);
    }
  });

program.parse();
