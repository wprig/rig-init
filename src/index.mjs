import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';

export const DEFAULT_REPO = 'wprig/wprig';
export const VALID_PARADIGMS = new Set( [ 'classic', 'universal', 'block-based' ] );
export const VALID_PMS = new Set( [ 'bun', 'npm' ] );

/**
 * Parses CLI arguments into a structured options object.
 *
 * @param {string[]} argv CLI args (excluding node and script path).
 * @return {Object} Parsed options.
 */
export function parseArgs( argv ) {
	const opts = {
		slug: null,
		version: null,
		ref: null,
		pm: null,
		child: false,
		paradigm: null,
		git: true,
		install: true,
		force: false,
		help: false,
		repo: DEFAULT_REPO,
	};

	for ( let i = 0; i < argv.length; i++ ) {
		const arg = argv[ i ];
		if ( arg === '-h' || arg === '--help' ) {
			opts.help = true;
		} else if ( arg === '--child' ) {
			opts.child = true;
		} else if ( arg === '--no-git' ) {
			opts.git = false;
		} else if ( arg === '--no-install' ) {
			opts.install = false;
		} else if ( arg === '-f' || arg === '--force' ) {
			opts.force = true;
		} else if ( arg === '--version' && argv[ i + 1 ] ) {
			opts.version = argv[ ++i ];
		} else if ( arg.startsWith( '--version=' ) ) {
			opts.version = arg.slice( '--version='.length );
		} else if ( arg === '--ref' && argv[ i + 1 ] ) {
			opts.ref = argv[ ++i ];
		} else if ( arg.startsWith( '--ref=' ) ) {
			opts.ref = arg.slice( '--ref='.length );
		} else if ( arg === '--pm' && argv[ i + 1 ] ) {
			opts.pm = argv[ ++i ];
		} else if ( arg.startsWith( '--pm=' ) ) {
			opts.pm = arg.slice( '--pm='.length );
		} else if ( arg === '--paradigm' && argv[ i + 1 ] ) {
			opts.paradigm = argv[ ++i ];
		} else if ( arg.startsWith( '--paradigm=' ) ) {
			opts.paradigm = arg.slice( '--paradigm='.length );
		} else if ( arg === '--repo' && argv[ i + 1 ] ) {
			opts.repo = argv[ ++i ];
		} else if ( ! arg.startsWith( '-' ) && ! opts.slug ) {
			opts.slug = arg;
		}
	}

	return opts;
}

/**
 * Checks whether a directory looks like a WordPress `wp-content/themes` directory.
 *
 * @param {string} cwd Working directory path.
 * @return {boolean} True when inside `wp-content/themes`.
 */
export function isWpThemesDirectory( cwd ) {
	const normalized = path.resolve( cwd ).split( path.sep );
	const len = normalized.length;
	return (
		len >= 2 &&
		normalized[ len - 1 ] === 'themes' &&
		normalized[ len - 2 ] === 'wp-content'
	);
}

/**
 * Auto-detects package manager (`bun` vs `npm`) from invocation env or PATH.
 *
 * @param {string|null} [override] Explicit `--pm` override.
 * @param {Object}      [env]      Process env.
 * @return {'bun'|'npm'} Selected package manager.
 */
export function detectPackageManager( override = null, env = process.env ) {
	if ( override ) {
		if ( ! VALID_PMS.has( override ) ) {
			throw new Error(
				`Invalid --pm "${ override }". Expected "bun" or "npm".`
			);
		}
		return override;
	}

	const ua = String( env.npm_config_user_agent || '' ).toLowerCase();
	if ( ua.startsWith( 'bun/' ) ) {
		return 'bun';
	}
	if ( ua.startsWith( 'npm/' ) ) {
		return 'npm';
	}

	const bunCheck = spawnSync( 'bun', [ '--version' ], { stdio: 'ignore' } );
	return bunCheck.status === 0 ? 'bun' : 'npm';
}

/**
 * Resolves the GitHub tarball URL for a given version tag, git ref, or latest release.
 *
 * @param {Object}   opts        Options ({ repo, version, ref }).
 * @param {Function} [fetchImpl] Fetch implementation.
 * @return {Promise<{ url: string, label: string }>} Tarball URL and display label.
 */
export async function resolveTarballUrl(
	{ repo = DEFAULT_REPO, version = null, ref = null } = {},
	fetchImpl = globalThis.fetch
) {
	if ( ref ) {
		return {
			url: `https://codeload.github.com/${ repo }/tar.gz/refs/heads/${ encodeURIComponent( ref ) }`,
			label: `branch "${ ref }"`,
		};
	}

	if ( version ) {
		const tag = version.startsWith( 'v' ) ? version : `v${ version }`;
		return {
			url: `https://codeload.github.com/${ repo }/tar.gz/refs/tags/${ encodeURIComponent( tag ) }`,
			label: `tag "${ tag }"`,
		};
	}

	try {
		const res = await fetchImpl(
			`https://api.github.com/repos/${ repo }/releases/latest`,
			{ headers: { 'User-Agent': '@wprig/rig-init' } }
		);
		if ( res.ok ) {
			const data = await res.json();
			if ( data.tarball_url ) {
				return {
					url: data.tarball_url,
					label: `release ${ data.tag_name || 'latest' }`,
				};
			}
		}
	} catch {
		// Fall through to master tarball.
	}

	return {
		url: `https://codeload.github.com/${ repo }/tar.gz/refs/heads/master`,
		label: 'branch "master"',
	};
}

/**
 * Applies `--paradigm` override into `<targetDir>/config/config.json`.
 *
 * @param {string} targetDir Theme directory.
 * @param {string} paradigm  'classic' | 'universal' | 'block-based'.
 */
export function applyParadigmConfig( targetDir, paradigm ) {
	if ( ! VALID_PARADIGMS.has( paradigm ) ) {
		throw new Error(
			`Invalid --paradigm "${ paradigm }". Expected: classic, universal, or block-based.`
		);
	}

	const configPath = path.join( targetDir, 'config', 'config.json' );
	let config = {};
	if ( fs.existsSync( configPath ) ) {
		config = JSON.parse( fs.readFileSync( configPath, 'utf8' ) );
	}
	config.theme = config.theme || {};
	config.theme.themeType = paradigm;

	fs.mkdirSync( path.dirname( configPath ), { recursive: true } );
	fs.writeFileSync( configPath, `${ JSON.stringify( config, null, 2 ) }\n` );
}

function printHelp() {
	console.log( `
Usage:
  npx @wprig/rig-init <theme-slug> [options]
  bunx @wprig/rig-init <theme-slug> [options]

Options:
  --version <tag>       Download a specific WP Rig release tag (e.g. v3.5)
  --ref <branch>        Download a specific branch (e.g. develop)
  --pm <bun|npm>        Package manager to use (auto-detected by default)
  --child               Scaffold as a child theme (runs setup-child)
  --paradigm <type>     Set theme.themeType (classic | universal | block-based)
  --no-git              Skip initial git init + commit
  --no-install          Download and extract only (skip rig-init)
  --force, -f           Bypass the wp-content/themes directory guardrail
  --help, -h            Show this help message
` );
}

/**
 * Main CLI entrypoint.
 *
 * @param {string[]} argv CLI arguments.
 */
export async function runCli( argv ) {
	const opts = parseArgs( argv );

	if ( opts.help ) {
		printHelp();
		return;
	}

	if ( ! opts.slug ) {
		printHelp();
		throw new Error( 'Please provide a theme slug (e.g. npx @wprig/rig-init my-theme).' );
	}

	if ( ! /^[a-z0-9][a-z0-9_-]*$/.test( opts.slug ) ) {
		throw new Error(
			`Invalid theme slug "${ opts.slug }". Use lowercase letters, numbers, hyphens, or underscores.`
		);
	}

	if ( opts.paradigm && ! VALID_PARADIGMS.has( opts.paradigm ) ) {
		throw new Error(
			`Invalid --paradigm "${ opts.paradigm }". Expected: classic, universal, or block-based.`
		);
	}

	const cwd = process.cwd();
	if ( ! isWpThemesDirectory( cwd ) && ! opts.force ) {
		if ( ! process.stdin.isTTY ) {
			throw new Error(
				'Current directory is not wp-content/themes/. Re-run with --force to scaffold here anyway.'
			);
		}
		const rl = createInterface( {
			input: process.stdin,
			output: process.stdout,
		} );
		const answer = await rl.question(
			`Warning: "${ cwd }" does not look like a wp-content/themes/ directory. Continue anyway? [y/N] `
		);
		rl.close();
		if ( ! /^y(es)?$/i.test( answer.trim() ) ) {
			console.log( 'Aborted.' );
			return;
		}
	}

	const targetDir = path.resolve( cwd, opts.slug );
	if ( fs.existsSync( targetDir ) ) {
		throw new Error( `Target directory already exists: ${ targetDir }` );
	}

	const pm = detectPackageManager( opts.pm );
	const { url, label } = await resolveTarballUrl( opts );

	console.log( `Downloading WP Rig (${ label })...` );
	const response = await fetch( url, {
		headers: { 'User-Agent': '@wprig/rig-init' },
	} );
	if ( ! response.ok ) {
		throw new Error(
			`Failed to download WP Rig tarball (${ response.status } ${ response.statusText }): ${ url }`
		);
	}

	const tmpTar = path.join(
		os.tmpdir(),
		`wprig-${ Date.now() }-${ Math.random().toString( 36 ).slice( 2 ) }.tar.gz`
	);
	try {
		const buf = Buffer.from( await response.arrayBuffer() );
		fs.writeFileSync( tmpTar, buf );
		fs.mkdirSync( targetDir, { recursive: true } );
		execFileSync( 'tar', [ '-xzf', tmpTar, '--strip-components=1', '-C', targetDir ], {
			stdio: 'inherit',
		} );
	} finally {
		if ( fs.existsSync( tmpTar ) ) {
			fs.unlinkSync( tmpTar );
		}
	}

	if ( opts.paradigm ) {
		applyParadigmConfig( targetDir, opts.paradigm );
		console.log( `Configured paradigm: ${ opts.paradigm }` );
	}

	if ( opts.install ) {
		const initScript = opts.child
			? pm === 'bun'
				? 'setup-child:bun'
				: 'setup-child'
			: pm === 'bun'
				? 'rig-init:bun'
				: 'rig-init';

		console.log( `Running ${ pm } run ${ initScript }...` );
		execFileSync( pm, [ 'run', initScript ], {
			cwd: targetDir,
			stdio: 'inherit',
		} );
	}

	if ( opts.git ) {
		console.log( 'Initializing fresh git repository...' );
		execFileSync( 'git', [ 'init' ], { cwd: targetDir, stdio: 'inherit' } );
		execFileSync( 'git', [ 'add', '-A' ], { cwd: targetDir, stdio: 'inherit' } );
		execFileSync(
			'git',
			[ 'commit', '-m', `Initial commit: scaffold ${ opts.slug } with @wprig/rig-init` ],
			{ cwd: targetDir, stdio: 'inherit' }
		);
	}

	console.log( `\n✓ WP Rig theme "${ opts.slug }" is ready at ${ targetDir }` );
}
