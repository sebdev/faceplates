import { zipSync } from 'fflate';
import { BuiltPlate3D } from './manifoldEngine';

export function buildBinaryStl(positions: Float32Array, indices: Uint32Array, headerText = 'Faceplate Studio 3D'): Uint8Array {
  const numTriangles = Math.floor(indices.length / 3);
  const buffer = new ArrayBuffer(84 + numTriangles * 50);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  // En-tête ASCII 80 octets
  const enc = new TextEncoder().encode(headerText.slice(0, 79));
  bytes.set(enc, 0);

  view.setUint32(80, numTriangles, true);

  let offset = 84;
  for (let t = 0; t < numTriangles; t++) {
    const i0 = indices[t * 3] * 3;
    const i1 = indices[t * 3 + 1] * 3;
    const i2 = indices[t * 3 + 2] * 3;

    const ax = positions[i0], ay = positions[i0 + 1], az = positions[i0 + 2];
    const bx = positions[i1], by = positions[i1 + 1], bz = positions[i1 + 2];
    const cx = positions[i2], cy = positions[i2 + 1], cz = positions[i2 + 2];

    // Produit vectoriel pour la normale facette
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-9) {
      nx /= len;
      ny /= len;
      nz /= len;
    }

    view.setFloat32(offset, nx, true);
    view.setFloat32(offset + 4, ny, true);
    view.setFloat32(offset + 8, nz, true);

    view.setFloat32(offset + 12, ax, true);
    view.setFloat32(offset + 16, ay, true);
    view.setFloat32(offset + 20, az, true);

    view.setFloat32(offset + 24, bx, true);
    view.setFloat32(offset + 28, by, true);
    view.setFloat32(offset + 32, bz, true);

    view.setFloat32(offset + 36, cx, true);
    view.setFloat32(offset + 40, cy, true);
    view.setFloat32(offset + 44, cz, true);

    view.setUint16(offset + 48, 0, true);
    offset += 50;
  }

  return bytes;
}

export function triggerDownload(data: Uint8Array | string, filename: string, mime: string) {
  const blob =
    typeof data === 'string'
      ? new Blob([data], { type: mime })
      : new Blob([data.slice()], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function sanitizeFilename(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9-_]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .toLowerCase() || 'faceplate'
  );
}

export function downloadMergedStl(built: BuiltPlate3D, projectName: string) {
  const stl = buildBinaryStl(built.mergedPositions, built.mergedIndices, projectName);
  triggerDownload(stl, `${sanitizeFilename(projectName)}.stl`, 'model/stl');
}

export function buildMultiStlZip(built: BuiltPlate3D): Uint8Array {
  const files: Record<string, Uint8Array> = {};
  built.parts.forEach((part, idx) => {
    const partSlug = sanitizeFilename(part.name);
    const filename = `${String(idx + 1).padStart(2, '0')}_${partSlug}.stl`;
    files[filename] = buildBinaryStl(part.positions, part.indices, part.name);
  });
  return zipSync(files, { level: 6 });
}

export function downloadMultiStlZip(built: BuiltPlate3D, projectName: string) {
  const baseName = sanitizeFilename(projectName);
  const zipped = buildMultiStlZip(built);
  triggerDownload(zipped, `${baseName}_multi_stl.zip`, 'application/zip');
}
