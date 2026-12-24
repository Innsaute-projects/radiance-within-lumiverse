// A slow line: passes bytes from Lumiverse to the client at RATE bytes/s.
import net from 'node:net';
const RATE = Number(process.argv[2] ?? 125000), PORT = 7990, TARGET = 7860;
