// Compresses boys-shirt.glb with meshopt (lossless positions and UVs, 8-bit normals). Run after every Blender export:
//   in a scratch folder: npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
//   node compress_glb.mjs boys-shirt-export.glb ../public/models/boys-shirt.glb
// (dev tool only; all MIT licensed, nothing is added to the app)
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { reorder } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'
await MeshoptEncoder.ready; await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
const doc = await io.read(process.argv[2])
if (process.argv[4] === 'normals') {
  // normals only: 8-bit normalized (error < 0.5 degree). Positions and UVs stay exact floats.
  doc.createExtension(KHRMeshQuantization).setRequired(true)
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const acc = prim.getAttribute('NORMAL'); const a = acc.getArray()
    const out = new Int8Array(a.length + (4 - (a.length % 4)) % 0)
    for (let i = 0; i < a.length; i++) out[i] = Math.round(Math.max(-1, Math.min(1, a[i])) * 127)
    acc.setArray(out).setNormalized(true)
  }
}
await doc.transform(reorder({ encoder: MeshoptEncoder, target: 'size' }))
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER })
await io.write(process.argv[3], doc)
