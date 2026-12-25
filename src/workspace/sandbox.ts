// What a sandboxed frame may not do by itself: save a file or open a link. Both are handed to the window around it.

export interface Outside {
  /** A file upstream's page links to by a relative address, or null. */
  fileAt(address: string): Promise<ArrayBuffer> | null;
  download(name: string, mime: string, bytes: ArrayBuffer): void;
  link(url: string): void;
}

export function installSandboxHelpers(outside: Outside): void {
  // Upstream saves a file by clicking a link to a blob: address, and lets go of the address a second later.
  // Reading a blob: address back is not allowed here (connect-src 'none'), so its blob is remembered.
  const blobs = new Map<string, Blob>();
  const create = URL.createObjectURL.bind(URL);
  const revoke = URL.revokeObjectURL.bind(URL);
  URL.createObjectURL = (object: Blob | MediaSource) => {
    const url = create(object);
    if (object instanceof Blob) blobs.set(url, object);
    return url;
  };
  URL.revokeObjectURL = url => { blobs.delete(url); revoke(url); };

  /** Follows a link in the frame's stead. False: the page itself does something with it. */
  function follow(link: HTMLAnchorElement): boolean {
    const href = link.getAttribute('href') ?? '';
    if (!href || link.dataset.nav || link.dataset.action) return false;
    const blob = blobs.get(href), file = blob ? null : outside.fileAt(href);
    if (blob) {
      const name = link.download;
      void blob.arrayBuffer().then(bytes => outside.download(name, blob.type, bytes));
    } else if (file) {
      const name = decodeURIComponent(href.slice(href.lastIndexOf('/') + 1));
      void file.then(bytes => outside.download(name, 'application/json', bytes));
    } else if (href.startsWith('#')) {
      // This document's address is the page around it, so "#page-content" would leave the workspace.
      const target = document.getElementById(href.slice(1));
      target?.scrollIntoView();
      target?.focus({ preventScroll: true });
    } else if (/^https:\/\//i.test(href)) {
      outside.link(href);
    } else {
      console.warn('[Radiance Within] A link that leads nowhere from here:', href);
    }
    return true;
  }

  document.addEventListener('click', event => {
    const link = (event.target as Element | null)?.closest?.('a[href]');
    if (link instanceof HTMLAnchorElement && follow(link)) event.preventDefault();
  }, true);
  // Upstream's download links are never put in the document, so their clicks do not pass through it.
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    if (this.isConnected || !follow(this)) click.call(this);
  };
}
