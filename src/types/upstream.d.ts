// Upstream is plain JavaScript and is never edited, so its modules are untyped here.
declare module '#up/*.js';
declare module '#up/*.json' { const value: any; export default value; }
