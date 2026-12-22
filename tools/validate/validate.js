const fs = require('fs'); const v = require('gltf-validator');
v.validateBytes(new Uint8Array(fs.readFileSync(process.argv[2])), { maxIssues: 50 }).then(r => {
  const i = r.issues, inf = r.info || {};
  console.log(JSON.stringify({ errors: i.numErrors, warnings: i.numWarnings, infos: i.numInfos, drawCalls: inf.drawCallCount, triangles: inf.totalTriangleCount, vertices: inf.totalVertexCount, materials: inf.materialCount, extensions: inf.extensionsUsed }));
  const seen = {}; i.messages.forEach(m => { seen[m.code] = (seen[m.code] || 0) + 1 }); console.log(JSON.stringify(seen));
  fs.writeFileSync('../../logs/gltf_validation.json', JSON.stringify(r, null, 1));
  process.exit(i.numErrors ? 1 : 0);
});
