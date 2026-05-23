import { strict as assert } from 'node:assert'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const tempDir = await mkdtemp(join(tmpdir(), 'rm-tactics-regression-'))
const outfile = join(tempDir, 'utils.mjs')

try {
  await build({
    entryPoints: ['src/renderer/src/lib/utils.ts'],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    logLevel: 'silent',
  })

  const { computeSnapshotAt } = await import(pathToFileURL(outfile).href)

  const robotStart = { x: 0, y: 0, hp: 100, level: 1, status: 'alive' }
  const robotMidLinear = { x: 50, y: 0, hp: 100, level: 1, status: 'alive' }
  const robotEnd = { x: 100, y: 0, hp: 100, level: 1, status: 'alive' }
  const keyframes = [
    { id: 'kf-start', timeOffset: 0, states: { robot: robotStart } },
    { id: 'kf-mid', timeOffset: 1000, states: { robot: robotMidLinear } },
    { id: 'kf-end', timeOffset: 2000, states: { robot: robotEnd } },
  ]
  const transitions = [
    {
      id: 'tr-batch',
      fromKeyframeId: 'kf-start',
      toKeyframeId: 'kf-end',
      motions: {
        robot: {
          recordedPoints: [
            { x: 0, y: 0 },
            { x: 50, y: 100 },
            { x: 100, y: 0 },
          ],
          pathVersion: 2,
          duration: 2000,
          speedCurve: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
        },
      },
    },
  ]

  const quarter = computeSnapshotAt(500, keyframes, transitions).snapshot.robot
  assert.equal(Math.round(quarter.x), 25)
  assert.equal(Math.round(quarter.y), 50)

  const midpoint = computeSnapshotAt(1000, keyframes, transitions).snapshot.robot
  assert.equal(Math.round(midpoint.x), 50)
  assert.equal(Math.round(midpoint.y), 100)
} finally {
  await rm(tempDir, { recursive: true, force: true })
}
