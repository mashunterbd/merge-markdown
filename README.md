# Merge Markdown

Merge several overlapping AI chat exports (`.md`, `.txt`) into one clean, continuous conversation.

When a chat with ChatGPT, Claude, Gemini or another assistant reaches its limit, you export it and continue elsewhere. This tool joins those exports and removes the repeated parts. It runs entirely on your computer: your files are never uploaded.

**Free and open source (MIT). Anyone can use it.**

## Quick start (one command)

Requires [Node.js](https://nodejs.org) 18 or newer and [Git](https://git-scm.com). No `npm install` needed.

```bash
npx -y github:mashunterbd/merge-markdown --open
```

This downloads the tool, starts it and opens it in your browser. The terminal shows the address.

To stop it:

```bash
npx -y github:mashunterbd/merge-markdown --stop
```

## Deploy your own copy on Cloudflare

The site is static: there is no build step, server code or database. Chat files are read and merged in the visitor's browser and are never uploaded.

First [fork this repository](https://github.com/mashunterbd/merge-markdown/fork) to your GitHub account.

### Cloudflare Pages (from GitHub)

1. In the Cloudflare dashboard, open **Workers & Pages** and select **Create application**.
2. At the bottom of the page, continue to Pages (**Get started** or **Continue to Pages**), then **Import an existing Git repository**.
3. Connect GitHub, choose your fork and select **Begin setup**.
4. Use these settings:

| Setting | Value |
|---|---|
| Production branch | `main` |
| Framework preset | None |
| Build command | leave blank |
| Build output directory | `public` |

5. Select **Save and Deploy**. Your site is published at a `*.pages.dev` address, and every push to `main` redeploys it.

### Cloudflare Workers (one click)

Cloudflare now recommends Workers for new Git-connected projects. This repository includes `wrangler.jsonc`, so you can also use:

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/mashunterbd/merge-markdown)

See the Cloudflare guides for [Pages Git integration](https://developers.cloudflare.com/pages/get-started/git-integration/) and [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/).

## Clone and run

Windows (PowerShell):

```powershell
git clone https://github.com/mashunterbd/merge-markdown.git; cd merge-markdown; .\start.bat
```

macOS / Linux:

```bash
git clone https://github.com/mashunterbd/merge-markdown.git && cd merge-markdown && node launch.js --open
```

After cloning on Windows you can double-click `start.bat` to start and `stop.bat` to stop.

## Ports

The tool tries port **4780** first. If that port is busy or reserved, it switches to another free port automatically and prints the new address. To prefer a different port, set the `MERGE_PORT` environment variable.

## How to use

1. Choose or drag and drop your files. Reorder them, or apply the suggested order.
2. Click **Merge files**.
3. Review the flagged items and removed messages. Tick a removed message to put it back.
4. Preview, then download as `.md` or `.txt`.

## How duplicates are found

- Speaker labels such as `## User`, `**Assistant:**` or `Claude:` split a file into messages.
- Only runs of matching messages **between files** are removed. Repeats inside one file are kept.
- A single short match in the middle of a chat is kept, because it may be a real repeat.
- A truncated copy is replaced by the complete one. Conflicting versions are both kept and flagged.
- Line endings, trailing spaces, `---` separators and "Exported from" footers are ignored when comparing.
- Full UTF-8 support, including Bengali.

## Limitations

- Output uses LF line endings. Message text, including code blocks, is otherwise copied as it is.
- Files without speaker labels are compared paragraph by paragraph, which is less reliable.
- An old export pasted *inside* a single message is not detected.

## Privacy

Merging happens in your browser. Chat files are never uploaded, logged or stored; only the light or dark theme choice is saved in the browser. When run locally, the server listens on `127.0.0.1` only. There is no telemetry, no external request from the page and no third-party package.

## Development

```bash
node --test
```

## License

[MIT](LICENSE)
