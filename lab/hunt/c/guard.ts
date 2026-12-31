// First import of every script here. The other hunters have labs of their own, and with a variable missing lab/config.ts
// falls back to the usual ports, where somebody's own Lumiverse may listen.
const { LAB_NAME, LAB_PORT, LAB_FAKE_PORT } = process.env;
if (LAB_NAME !== 'hunt-c' || LAB_PORT !== '7892' || LAB_FAKE_PORT !== '7893') { console.error('Only with LAB_NAME=hunt-c LAB_PORT=7892 LAB_FAKE_PORT=7893'); process.exit(2); }
