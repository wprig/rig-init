import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
	parseArgs,
	isWpThemesDirectory,
	detectPackageManager,
	resolveTarballUrl,
	applyParadigmConfig,
} from '../src/index.mjs';

test( 'parseArgs parses positional slug and all flags', () => {
	const opts = parseArgs( [
		'my-theme',
		'--version',
		'v3.5',
		'--pm=bun',
		'--child',
		'--paradigm',
		'block-based',
		'--no-git',
		'--force',
	] );

	assert.equal( opts.slug, 'my-theme' );
	assert.equal( opts.version, 'v3.5' );
	assert.equal( opts.pm, 'bun' );
	assert.equal( opts.child, true );
	assert.equal( opts.paradigm, 'block-based' );
	assert.equal( opts.git, false );
	assert.equal( opts.force, true );
} );

test( 'isWpThemesDirectory detects wp-content/themes accurately', () => {
	assert.equal( isWpThemesDirectory( '/var/www/site/wp-content/themes' ), true );
	assert.equal( isWpThemesDirectory( '/var/www/site/wp-content/plugins' ), false );
	assert.equal( isWpThemesDirectory( '/tmp/random' ), false );
} );

test( 'detectPackageManager respects explicit override and user-agent', () => {
	assert.equal( detectPackageManager( 'npm' ), 'npm' );
	assert.equal( detectPackageManager( 'bun' ), 'bun' );
	assert.equal(
		detectPackageManager( null, { npm_config_user_agent: 'bun/1.4.4' } ),
		'bun'
	);
	assert.equal(
		detectPackageManager( null, { npm_config_user_agent: 'npm/10.9.0' } ),
		'npm'
	);
	assert.throws( () => detectPackageManager( 'yarn' ), /Invalid --pm/ );
} );

test( 'resolveTarballUrl handles --ref, --version, and latest release API', async () => {
	const byRef = await resolveTarballUrl( { ref: 'develop' } );
	assert.match( byRef.url, /refs\/heads\/develop$/ );

	const byVersion = await resolveTarballUrl( { version: '3.5' } );
	assert.match( byVersion.url, /refs\/tags\/v3\.5$/ );

	const byLatest = await resolveTarballUrl( {}, async () => ( {
		ok: true,
		json: async () => ( {
			tag_name: 'v3.5',
			tarball_url: 'https://api.github.com/repos/wprig/wprig/tarball/v3.5',
		} ),
	} ) );
	assert.equal(
		byLatest.url,
		'https://api.github.com/repos/wprig/wprig/tarball/v3.5'
	);
} );

test( 'applyParadigmConfig writes theme.themeType to config/config.json', () => {
	const tmpDir = fs.mkdtempSync( path.join( os.tmpdir(), 'create-wprig-' ) );
	try {
		applyParadigmConfig( tmpDir, 'universal' );
		const cfg = JSON.parse(
			fs.readFileSync( path.join( tmpDir, 'config', 'config.json' ), 'utf8' )
		);
		assert.equal( cfg.theme.themeType, 'universal' );
	} finally {
		fs.rmSync( tmpDir, { recursive: true, force: true } );
	}
} );
