# `create-wprig`

Zero-git scaffolder for new [WP Rig](https://github.com/wprig/wprig) WordPress themes.

## Usage

From inside your site's `wp-content/themes/` directory:

```bash
# npm
npx create-wprig my-theme
# or
npm create wprig my-theme

# Bun
bunx create-wprig my-theme
# or
bun create wprig my-theme
```

## Options

| Flag | Description |
| --- | --- |
| `--version <tag>` | Download a specific WP Rig release tag (e.g. `--version v3.5`). Defaults to latest GitHub release. |
| `--ref <branch>` | Download a specific branch (e.g. `--ref develop`). |
| `--pm <bun\|npm>` | Override package manager auto-detection. |
| `--child` | Scaffold as a child theme (`setup-child` / `setup-child:bun`). |
| `--paradigm <type>` | Pre-configure `theme.themeType` (`classic`, `universal`, or `block-based`). |
| `--no-git` | Skip initializing a fresh git repository after `rig-init`. |
| `--no-install` | Download and extract only (skip `rig-init`). |
| `--force`, `-f` | Bypass the `wp-content/themes/` directory guardrail. |

## Development

```bash
npm test
```
