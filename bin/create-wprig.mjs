#!/usr/bin/env node
import { runCli } from '../src/index.mjs';

runCli( process.argv.slice( 2 ) ).catch( ( err ) => {
	console.error( `\nError: ${ err.message }` );
	process.exit( 1 );
} );
