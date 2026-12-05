# camsync synthetic readback MCP

`get_synthetic_readback_examples` lets an integration check camsync's measurement fields
before processing its own takes. It runs the studio's pure measurement function over
three synthetic metadata examples for a rotated frame, slow silent media, and missing tracks.
Each response reports display dimensions, frame rate, codecs, and warnings.

This optional local tool uses the official MCP SDK for stdio and schema validation. Its npm
environment is separate from the studio and landing.

```sh
npm ci --ignore-scripts --prefix scripts/mcp-server
node scripts/mcp-server/server.mjs
```

Use an absolute path to `server.mjs` in your MCP client's configuration. The tool takes
an empty object and reads only bundled synthetic metadata.

```sh
npm test --prefix scripts/mcp-server
```
