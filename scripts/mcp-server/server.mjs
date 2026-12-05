import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

import { measurementsFromProbe } from '../../studio/takes.mjs';

const video = {
  codec_type: 'video',
  codec_name: 'h264',
  width: 1920,
  height: 1080,
  side_data_list: [{ rotation: -90 }],
};
const audio = { codec_type: 'audio', codec_name: 'aac' };
const targetFrameRateFps = 30;
const cases = [
  {
    slug: 'rotated-master',
    streams: [{ ...video, avg_frame_rate: '30/1' }, audio],
    loudness: { maxDb: -30 },
  },
  {
    slug: 'silent-and-slow',
    streams: [{ ...video, avg_frame_rate: '16/1' }, audio],
    loudness: { maxDb: -91 },
  },
  { slug: 'missing-tracks', streams: [], loudness: {} },
];

const exampleSchema = z.object({
  slug: z.string(),
  orientation: z.enum(['vertical', 'horizontal']).nullable(),
  displayWidthPx: z.number().int().positive().nullable(),
  displayHeightPx: z.number().int().positive().nullable(),
  frameRateFps: z.number().positive().nullable(),
  videoCodec: z.string().nullable(),
  audioCodec: z.string().nullable(),
  warnings: z.array(z.string()),
});
const server = new McpServer({ name: 'camsync-synthetic-readback', version: '0.1.0' });

server.registerTool(
  'get_synthetic_readback_examples',
  {
    description: 'Read fixed synthetic examples of camsync master measurements and warning behavior.',
    inputSchema: z.strictObject({}),
    outputSchema: z.object({
      kind: z.literal('synthetic'),
      targetFrameRateFps: z.literal(targetFrameRateFps),
      examples: z.array(exampleSchema).length(cases.length),
    }),
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  () => {
    const examples = cases.map(({ slug, streams, loudness }) => {
      const result = measurementsFromProbe({ streams }, loudness, { targetFps: targetFrameRateFps });
      return {
        slug,
        orientation: result.orientation,
        displayWidthPx: result.video?.width ?? null,
        displayHeightPx: result.video?.height ?? null,
        frameRateFps: result.video?.fps ?? null,
        videoCodec: result.video?.codec ?? null,
        audioCodec: result.audio?.codec ?? null,
        warnings: result.warnings,
      };
    });
    const structuredContent = {
      kind: 'synthetic',
      targetFrameRateFps,
      examples,
    };
    return {
      content: [{ type: 'text', text: JSON.stringify(structuredContent) }],
      structuredContent,
    };
  },
);

await server.connect(new StdioServerTransport());
