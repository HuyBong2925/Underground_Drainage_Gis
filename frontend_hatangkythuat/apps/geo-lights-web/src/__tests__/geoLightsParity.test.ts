/**
 * Parity test: geo-lights-web phải mirror geo-tree-web về cấu trúc,
 * nhưng dùng Streetlight DocTypes thay vì Green Tree DocTypes.
 *
 * Quy tắc:
 * 1. Danh sách file trong app/(dashboard), components, lib, models, utils phải khớp
 *    với geo-tree-web (cùng cấu trúc thư mục).
 * 2. Không còn reference đến "Green Tree Asset", "Green Tree Inspection",
 *    "Green Tree Incident", "Green Tree Plan", "Green Tree Work Order",
 *    "Green Tree Work Log", "Green Tree Acceptance", "Green Tree Species",
 *    "tree_management.api" trong các file services/models/utils.
 * 3. Phải có reference đến "Streetlight Mapping", "Streetlight Inspection",
 *    "Streetlight Incident", "Streetlight Plan", "Streetlight Work Order",
 *    "Streetlight Work Log", "Streetlight Acceptance", "Streetlight Type"
 *    trong các file services/models.
 * 4. Backend module phải là "streetlight_management" (không phải "tree_management")
 *    trong dashboardApi và reportApi.
 * 5. categoryApi phải dùng endpoint streetlight_management.api.categories.
 * 6. streetlight_management/ page phải tồn tại (thay cho tree_management/).
 * 7. Phải có streetlight-*.ts trong models.
 * 8. streetlightOptions.ts phải tồn tại trong utils/.
 */

import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const lightsRoot = path.resolve(__dirname, '..');
const treeRoot = path.resolve(lightsRoot, '../../geo-tree-web/src');

function listFiles(root: string, relativeDir: string): string[] {
  const absoluteDir = path.join(root, relativeDir);
  const files: string[] = [];
  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const absolutePath = path.join(dir, entry.name);
      if (entry.isDirectory()) { walk(absolutePath); continue; }
      files.push(path.relative(root, absolutePath).replaceAll(path.sep, '/'));
    }
  }
  walk(absoluteDir);
  return files.sort();
}

function readFile(root: string, relativePath: string): string {
  return fs.readFileSync(path.join(root, relativePath), 'utf8').replace(/\r\n/g, '\n');
}

function fileExists(root: string, relativePath: string): boolean {
  return fs.existsSync(path.join(root, relativePath));
}

// ── 1. Cấu trúc thư mục dashboard phải giống geo-tree-web ──────────────────
describe('Cấu trúc file dashboard', () => {
  it('geo-lights-web có streetlight_management/ thay cho tree_management/', () => {
    expect(fileExists(lightsRoot, 'app/(dashboard)/streetlight_management/page.tsx')).toBe(true);
    expect(fileExists(lightsRoot, 'app/(dashboard)/streetlight_management/details/[id]/page.tsx')).toBe(true);
  });

  it('geo-lights-web có types/ directory cho loại đèn đường', () => {
    expect(fileExists(lightsRoot, 'app/(dashboard)/types/page.tsx')).toBe(true);
  });

  it('geo-lights-web có đủ các page giống geo-tree-web (ngoại trừ tree_management → streetlight_management, species → types)', () => {
    const treeFiles = listFiles(treeRoot, 'app/(dashboard)');
    // Các thư mục giống nhau (không phải tree_management hay species)
    const commonPaths = ['inspections', 'incidents', 'plans', 'work-orders', 'work-logs', 'acceptances', 'areas', 'units', 'routes', 'maps', 'reports', 'categories', 'attachments', 'media'];
    for (const dir of commonPaths) {
      const treeDir = treeFiles.filter(f => f.startsWith(`app/(dashboard)/${dir}/`));
      if (treeDir.length > 0) {
        for (const f of treeDir) {
          expect(fileExists(lightsRoot, f), `Thiếu file ${f} (giống geo-tree-web)`).toBe(true);
        }
      }
    }
  });
});

// ── 2. Models: phải có streetlight-*.ts ──────────────────────────────────────
describe('Models phải dùng Streetlight DocTypes', () => {
  it('có đủ các file streetlight-*.ts trong models/', () => {
    const requiredModels = [
      'models/streetlight-mapping.ts',
      'models/streetlight-inspection.ts',
      'models/streetlight-incident.ts',
      'models/streetlight-plan.ts',
      'models/streetlight-work-order.ts',
      'models/streetlight-work-log.ts',
      'models/streetlight-acceptance.ts',
      'models/streetlight-type.ts',
    ];
    for (const f of requiredModels) {
      expect(fileExists(lightsRoot, f), `Thiếu file ${f}`).toBe(true);
    }
  });

  it('index.ts export các streetlight models (không export green-tree)', () => {
    const content = readFile(lightsRoot, 'models/index.ts');
    expect(content).not.toContain('green-tree-');
    expect(content).toContain('streetlight-');
  });
});

// ── 3. API Services: dùng Streetlight DocTypes ──────────────────────────────
describe('greenTreeApi phải dùng Streetlight DocTypes', () => {
  it('không reference "Green Tree Asset" trong greenTreeApi.ts', () => {
    const content = readFile(lightsRoot, 'lib/services/greenTreeApi.ts');
    expect(content).not.toContain('Green Tree Asset');
    expect(content).not.toContain('Green Tree Inspection');
    expect(content).not.toContain('Green Tree Incident');
    expect(content).not.toContain('Green Tree Plan');
    expect(content).not.toContain('Green Tree Work Order');
    expect(content).not.toContain('Green Tree Work Log');
    expect(content).not.toContain('Green Tree Acceptance');
    expect(content).not.toContain('Green Tree Species');
  });

  it('reference đúng "Streetlight Mapping" và các DocType trong greenTreeApi.ts', () => {
    const content = readFile(lightsRoot, 'lib/services/greenTreeApi.ts');
    expect(content).toContain('Streetlight Mapping');
    expect(content).toContain('Streetlight Inspection');
    expect(content).toContain('Streetlight Incident');
    expect(content).toContain('Streetlight Plan');
    expect(content).toContain('Streetlight Work Order');
    expect(content).toContain('Streetlight Work Log');
    expect(content).toContain('Streetlight Acceptance');
  });

  it('categoryApi dùng endpoint streetlight_management (không phải tree_management)', () => {
    const content = readFile(lightsRoot, 'lib/services/greenTreeApi.ts');
    expect(content).not.toContain('appgeo.tree_management.api.categories');
    expect(content).toContain('appgeo.streetlight_management.api.categories');
  });
});

// ── 4. Dashboard API: dùng streetlight_management ──────────────────────────
describe('dashboardApi phải dùng streetlight_management', () => {
  it('không reference "tree_management" trong dashboardApi.ts', () => {
    const content = readFile(lightsRoot, 'lib/services/dashboardApi.ts');
    expect(content).not.toContain('appgeo.tree_management.api.dashboard');
  });

  it('reference "streetlight_management.api.dashboard" trong dashboardApi.ts', () => {
    const content = readFile(lightsRoot, 'lib/services/dashboardApi.ts');
    expect(content).toContain('appgeo.streetlight_management.api.dashboard');
  });
});

// ── 5. Report API: dùng streetlight_management ─────────────────────────────
describe('reportApi phải dùng streetlight_management', () => {
  it('không reference "tree_management" trong reportApi.ts', () => {
    const content = readFile(lightsRoot, 'lib/services/reportApi.ts');
    expect(content).not.toContain('appgeo.tree_management.api');
  });

  it('reference "streetlight_management.api" trong reportApi.ts', () => {
    const content = readFile(lightsRoot, 'lib/services/reportApi.ts');
    expect(content).toContain('appgeo.streetlight_management.api');
  });
});

// ── 6. categoryConfig: dùng Streetlight category DocTypes ──────────────────
describe('categoryConfig phải dùng Streetlight categories', () => {
  it('không chứa Green Tree specific DocTypes (Leaning Status, Pest Status, Tree Part Condition, Tree Group)', () => {
    const content = readFile(lightsRoot, 'lib/categoryConfig.ts');
    expect(content).not.toContain('Leaning Status');
    expect(content).not.toContain('Pest Status');
    expect(content).not.toContain('Tree Part Condition');
    expect(content).not.toContain('Tree Group');
  });

  it('chứa Streetlight specific DocTypes (Electrical Status, Pole Condition, Wiring Condition)', () => {
    const content = readFile(lightsRoot, 'lib/categoryConfig.ts');
    expect(content).toContain('Streetlight Electrical Status');
    expect(content).toContain('Streetlight Pole Condition');
    expect(content).toContain('Streetlight Wiring Condition');
  });
});

// ── 7. Options utils: dùng streetlightOptions ──────────────────────────────
describe('Utils phải dùng streetlightOptions.ts', () => {
  it('có file utils/streetlightOptions.ts', () => {
    expect(fileExists(lightsRoot, 'utils/streetlightOptions.ts'), 'Thiếu streetlightOptions.ts').toBe(true);
  });

  it('streetlightOptions.ts không chứa TREE_GROUP_OPTIONS hoặc LEANING_STATUS_OPTIONS', () => {
    const content = readFile(lightsRoot, 'utils/streetlightOptions.ts');
    expect(content).not.toContain('TREE_GROUP_OPTIONS');
    expect(content).not.toContain('LEANING_STATUS_OPTIONS');
    expect(content).not.toContain('PEST_STATUS_OPTIONS');
  });

  it('streetlightOptions.ts chứa ELECTRICAL_STATUS_OPTIONS và POLE_CONDITION_OPTIONS', () => {
    const content = readFile(lightsRoot, 'utils/streetlightOptions.ts');
    expect(content).toContain('ELECTRICAL_STATUS_OPTIONS');
    expect(content).toContain('POLE_CONDITION_OPTIONS');
  });
});

// ── 8. Pages: dùng đúng ngôn ngữ đèn đường ────────────────────────────────
describe('Pages phải dùng ngôn ngữ đèn đường', () => {
  it('streetlight_management/page.tsx không chứa "cây xanh" (tiếng Việt cho trees)', () => {
    const content = readFile(lightsRoot, 'app/(dashboard)/streetlight_management/page.tsx');
    expect(content).not.toContain('cây xanh');
    expect(content).not.toContain('Cây xanh');
  });

  it('dashboard page.tsx không chứa "cây xanh" text', () => {
    const content = readFile(lightsRoot, 'app/(dashboard)/page.tsx');
    expect(content).not.toContain('cây xanh');
    expect(content).not.toContain('Cây xanh');
  });

  it('VerticalMenu không chứa "Cây xanh" text', () => {
    const content = readFile(lightsRoot, 'components/layout/vertical/VerticalMenu.tsx');
    expect(content).not.toContain('cây xanh');
    expect(content).not.toContain('Cây xanh');
    expect(content).not.toContain('Loại cây');
  });
});

// ── 9. Cấu trúc thư mục khác: components, lib phải giống geo-tree-web ──────
describe('Cấu trúc file components/lib/utils phải mirror geo-tree-web', () => {
  it('components/ có cùng danh sách file (ngoại trừ tên)', () => {
    const lightsFiles = listFiles(lightsRoot, 'components');
    const treeFiles = listFiles(treeRoot, 'components');
    expect(lightsFiles).toEqual(treeFiles);
  });

  it('lib/ có cùng danh sách file', () => {
    const lightsFiles = listFiles(lightsRoot, 'lib');
    const treeFiles = listFiles(treeRoot, 'lib');
    expect(lightsFiles).toEqual(treeFiles);
  });

  it('utils/ có streetlightOptions.ts và các file cơ bản', () => {
    const lightsFiles = listFiles(lightsRoot, 'utils');
    expect(lightsFiles).toContain('utils/streetlightOptions.ts');
    expect(lightsFiles).toContain('utils/apiTransformer.ts');
    expect(lightsFiles).toContain('utils/geoJsonNormalizer.tsx');
  });
});
