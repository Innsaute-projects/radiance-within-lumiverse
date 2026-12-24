// The two pieces of Lumiverse the workspace window stands on, made again for the tests: createSandboxFrame
// (frontend/src/lib/spindle/sandbox-frame.ts) and showModal (loader.ts, modal-geometry.ts). The strings below
// are Lumiverse's own; lumiverse.test.ts compares them with its source when that is at hand.

export const SANDBOX = 'allow-scripts';
export const ALLOW = "accelerometer 'none'; autoplay 'none'; camera 'none'; clipboard-read 'none'; clipboard-write 'none'; display-capture 'none'; encrypted-media 'none'; geolocation 'none'; gyroscope 'none'; hid 'none'; microphone 'none'; midi 'none'; payment 'none'; serial 'none'; usb 'none'; web-share 'none'";
export const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:; connect-src 'none'; media-src data: blob:; object-src 'none'; frame-src 'none'; child-src 'none'; worker-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'; navigate-to 'none'; upgrade-insecure-requests;";
export const HEAD_STYLE = 'html,body{margin:0;padding:0;background:transparent!important}body{box-sizing:border-box;overflow-x:hidden}:root{color-scheme:dark light}';
const KEY = '__lumiverseSpindleSandbox';

export function createSandboxFrame(options: { html: string; minHeight?: number; initialHeight?: number }) {
  const token = crypto.randomUUID();
  const element = document.createElement('iframe');
  element.setAttribute('data-spindle-sandbox-frame', token);
  element.setAttribute('sandbox', SANDBOX);
  element.setAttribute('allow', ALLOW);
  element.referrerPolicy = 'no-referrer';
  element.style.cssText = `width:100%;height:${options.initialHeight ?? options.minHeight ?? 40}px;border:none;display:block;overflow:hidden;background:transparent;max-width:none;max-height:none`;
  const handlers = new Set<(payload: unknown) => void>();
  const receive = (event: MessageEvent) => {
    if (event.data?.[KEY] !== KEY || event.data.token !== token || event.source !== element.contentWindow) return;
    for (const handler of handlers) handler(event.data.payload);
  };
  window.addEventListener('message', receive);
  const head = `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${CSP}">`
    + `<meta name="color-scheme" content="dark light"><style>${HEAD_STYLE}</style><script>(function(){
      var KEY=${JSON.stringify(KEY)},TOKEN=${JSON.stringify(token)},handlers=[];
      window.addEventListener("message",function(event){var data=event.data;if(event.source!==window.parent||!data||data[KEY]!==KEY||data.token!==TOKEN||data.kind!=="host-message")return;
        for(var i=0;i<handlers.length;i++){try{handlers[i](data.payload);}catch{}}});
      window.spindleSandbox=Object.freeze({postMessage:function(payload){try{window.parent.postMessage({[KEY]:KEY,token:TOKEN,payload:payload},"*");}catch{}},
        onMessage:function(handler){handlers.push(handler);return function(){};},requestResize:function(){}});
    })();</script>`;
  // As injectIntoHead does it.
  const open = /<head\b[^>]*>/i.exec(options.html)!;
  const at = open.index + open[0].length;
  element.srcdoc = options.html.slice(0, at) + head + options.html.slice(at);
  return {
    element,
    setContent() {},
    postMessage: (payload: unknown) => element.contentWindow?.postMessage({ [KEY]: KEY, token, payload, kind: 'host-message' }, '*'),
    onMessage(handler: (payload: unknown) => void) { handlers.add(handler); return () => { handlers.delete(handler); }; },
    destroy() { handlers.clear(); window.removeEventListener('message', receive); element.remove(); },
  };
}

export function showModal(options: { title: string; width?: number; maxHeight?: number; persistent?: boolean }) {
  const root = document.createElement('div');
  root.setAttribute('data-spindle-modal', 'test');
  const handlers = new Set<() => void>();
  const backdrop = document.createElement('div'), container = document.createElement('div'), header = document.createElement('div'), body = document.createElement('div'), title = document.createElement('h3');
  Object.assign(backdrop.style, { position: 'fixed', inset: '0', zIndex: '10003', width: '100vw', height: '100dvh', background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center' });
  const size = () => {
    const gutter = window.innerWidth <= 600 ? 24 : 40;
    Object.assign(container.style, { width: `${Math.min(options.width ?? 420, window.innerWidth - gutter)}px`, maxHeight: `${Math.min(options.maxHeight ?? 520, window.innerHeight - gutter)}px` });
  };
  size();
  Object.assign(container.style, { background: 'var(--lumiverse-bg)', borderRadius: '12px', border: '1px solid var(--lumiverse-border)', display: 'flex', flexDirection: 'column', overflow: 'hidden' });
  Object.assign(header.style, { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderBottom: '1px solid var(--lumiverse-border)' });
  Object.assign(title.style, { margin: '0', fontSize: '15px', fontWeight: '600', color: 'var(--lumiverse-text)' });
  title.textContent = options.title;
  header.append(title);
  Object.assign(body.style, { padding: '16px', overflowY: 'auto', flex: '1' });
  body.append(root);
  container.append(header, body);
  backdrop.append(container);
  document.body.append(backdrop);
  window.addEventListener('resize', size);
  let dismissed = false;
  return {
    root, modalId: 'test',
    dismiss() {
      if (dismissed) return;
      dismissed = true;
      backdrop.remove();
      window.removeEventListener('resize', size);
      for (const handler of handlers) handler();
    },
    setTitle(text: string) { title.textContent = text; },
    onDismiss(handler: () => void) { handlers.add(handler); return () => { handlers.delete(handler); }; },
  };
}
