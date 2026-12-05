import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

test('installed stdio returns only synthetic readback and refuses other inputs', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'camsync-mcp-'));
  const guard = `
    import childProcess from 'node:child_process';
    import { syncBuiltinESMExports } from 'node:module';
    import net from 'node:net';

    const blocked = () => { throw new Error('the readback tool attempted network I/O or a subprocess'); };
    childProcess.execFile = blocked;
    childProcess.spawn = blocked;
    net.Socket.prototype.connect = blocked;
    net.Server.prototype.listen = blocked;
    syncBuiltinESMExports();
  `;
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [
      `--import=data:text/javascript,${encodeURIComponent(guard)}`,
      fileURLToPath(new URL('./server.mjs', import.meta.url)),
    ],
    cwd: scratch,
  });
  const client = new Client({ name: 'camsync-readback-test', version: '1.0.0' });
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map((tool) => tool.name), ['get_synthetic_readback_examples']);
    assert.equal(tools[0].annotations.readOnlyHint, true);
    assert.equal(tools[0].inputSchema.additionalProperties, false);

    const result = await client.callTool({ name: tools[0].name, arguments: {} });
    assert.notEqual(result.isError, true);
    assert.equal(result.structuredContent.kind, 'synthetic');
    assert.equal(result.structuredContent.targetFrameRateFps, 30);
    const [rotated, degraded, missing] = result.structuredContent.examples;
    assert.deepEqual(rotated, {
      slug: 'rotated-master',
      orientation: 'vertical',
      displayWidthPx: 1080,
      displayHeightPx: 1920,
      frameRateFps: 30,
      videoCodec: 'h264',
      audioCodec: 'aac',
      warnings: [],
    });
    assert.equal(degraded.frameRateFps, 16);
    assert.deepEqual(degraded.warnings, [
      'sound track is silent',
      'frame rate 16 is below the target 30',
    ]);
    assert.equal(missing.orientation, null);
    assert.deepEqual(missing.warnings, ['no video track', 'no sound track']);

    for (const [name, args] of [
      [tools[0].name, { file: 'example.mp4' }],
      ['list_takes', {}],
      ['start_recording', {}],
    ]) {
      const refusal = await client.callTool({ name, arguments: args });
      assert.equal(refusal.isError, true);
    }
    assert.deepEqual(await readdir(scratch), []);
  } finally {
    await transport.close();
    await rm(scratch, { recursive: true, force: true });
  }
});
