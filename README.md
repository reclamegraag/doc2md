# doc2md

CLI tool to crawl online documentation and convert to Markdown files.

## Installation

```bash
npm install -g doc2md
```

## Usage

```bash
doc2md --url <url> --output <directory> [options]
```

### Options

| Option | Description |
|--------|-------------|
| `-u, --url <url>` | Base URL to crawl (required) |
| `-o, --output <dir>` | Output directory (required) |
| `-s, --selector <selector>` | CSS selector for main content (optional) |
| `-j, --js` | Enable JavaScript rendering for SPAs (slower) |
| `-h, --help` | Display help |
| `-V, --version` | Display version |

## Examples

Basic usage:
```bash
doc2md --url https://docs.example.com --output ./docs
```

With custom content selector:
```bash
doc2md --url https://docs.example.com --output ./docs --selector ".main-content"
```

For JavaScript-rendered sites (SPAs):
```bash
doc2md --url https://docs.example.com --output ./docs --js
```

## How it works

1. Crawls all pages under the base URL
2. Extracts main content using heuristics or custom selector
3. Converts HTML to clean Markdown
4. Saves files preserving the URL structure

## License

MIT
