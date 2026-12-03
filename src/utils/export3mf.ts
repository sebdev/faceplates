import { strToU8, zipSync } from 'fflate';
import { BuiltPlate3D } from './manifoldEngine';
import { sanitizeFilename, triggerDownload } from './exportStl';

function xmlEscape(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function to3mfColor(hex: string): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 6) return `#${clean.toUpperCase()}FF`;
  if (clean.length === 8) return `#${clean.toUpperCase()}`;
  return '#FFFFFFFF';
}

/**
 * Génère un fichier 3MF multi-corps / multi-couleurs conforme à la spec 3MF Core,
 * avec un objet d'assemblage parent (<components>) afin que Bambu Studio, OrcaSlicer
 * et PrusaSlicer importent tous les filaments alignés sur la même coordonnée Z.
 */
export function buildMultiColor3mf(built: BuiltPlate3D, projectName: string): Uint8Array {
  const contentTypes = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
</Types>`;

  const rels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>`;

  const parts = built.parts;
  const baseMaterialsXml = parts
    .map(
      (p) =>
        `      <base name="${xmlEscape(p.name)}" displaycolor="${to3mfColor(p.color)}" />`
    )
    .join('\n');

  const objectXmlBlocks: string[] = [];
  const componentRefs: string[] = [];

  parts.forEach((part, idx) => {
    const objId = idx + 2; // id 1 réservé à basematerials
    const vertLines: string[] = [];
    const nVerts = part.positions.length / 3;
    for (let i = 0; i < nVerts; i++) {
      const x = part.positions[i * 3].toFixed(4);
      const y = part.positions[i * 3 + 1].toFixed(4);
      const z = part.positions[i * 3 + 2].toFixed(4);
      vertLines.push(`          <vertex x="${x}" y="${y}" z="${z}" />`);
    }

    const triLines: string[] = [];
    const nTris = part.indices.length / 3;
    for (let t = 0; t < nTris; t++) {
      const v1 = part.indices[t * 3];
      const v2 = part.indices[t * 3 + 1];
      const v3 = part.indices[t * 3 + 2];
      triLines.push(`          <triangle v1="${v1}" v2="${v2}" v3="${v3}" pid="1" p1="${idx}" />`);
    }

    objectXmlBlocks.push(`    <object id="${objId}" type="model" name="${xmlEscape(part.name)}" pid="1" pindex="${idx}">
      <mesh>
        <vertices>
${vertLines.join('\n')}
        </vertices>
        <triangles>
${triLines.join('\n')}
        </triangles>
      </mesh>
    </object>`);

    componentRefs.push(`        <component objectid="${objId}" />`);
  });

  const assemblyId = parts.length + 2;
  const buildSection =
    parts.length === 1
      ? `  <build>
    <item objectid="2" />
  </build>`
      : `  <build>
    <item objectid="${assemblyId}" />
  </build>`;

  const assemblyObjectXml =
    parts.length > 1
      ? `    <object id="${assemblyId}" type="model" name="${xmlEscape(projectName)}">
      <components>
${componentRefs.join('\n')}
      </components>
    </object>`
      : '';

  const modelXml = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="fr-FR" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
  <metadata name="Title">${xmlEscape(projectName)}</metadata>
  <metadata name="Application">Faceplate Studio 3D</metadata>
  <resources>
    <basematerials id="1">
${baseMaterialsXml}
    </basematerials>
${objectXmlBlocks.join('\n')}
${assemblyObjectXml}
  </resources>
${buildSection}
</model>`;

  return zipSync(
    {
      '[Content_Types].xml': strToU8(contentTypes),
      '_rels/.rels': strToU8(rels),
      '3D/3dmodel.model': strToU8(modelXml),
    },
    { level: 6 }
  );
}

export function downloadMultiColor3mf(built: BuiltPlate3D, projectName: string) {
  const data = buildMultiColor3mf(built, projectName);
  triggerDownload(
    data,
    `${sanitizeFilename(projectName)}.3mf`,
    'model/3mf'
  );
}
