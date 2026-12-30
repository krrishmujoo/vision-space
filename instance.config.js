// The one code file that differs between copies of Vision Space. Browsers keep storage apart by
// origin, and the port is part of the origin, so two copies on one computer need different ports.
// The dev server, preview, AI bridge, app and tests all read their addresses from here.
export const INSTANCE = Object.freeze({
  id: "public",
  appPort: 5173,
  previewPort: 4173,
  bridgePort: 4174
});
