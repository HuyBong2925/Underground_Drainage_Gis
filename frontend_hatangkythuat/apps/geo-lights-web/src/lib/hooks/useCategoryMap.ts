import { useState, useEffect } from 'react';
import { categoryApi } from '@/lib/services/greenTreeApi';
import { getStreetlightCategoryLabel } from '@/utils/streetlightOptions';

/**
 * Load a name→label map for a Frappe category doctype.
 * e.g. useCategoryMap('Incident Type Light', 'incident_type')
 * returns { 'Leaning Tree': 'Cây nghiêng', ... }
 */
export function useCategoryMap(doctype: string, labelField: string): Record<string, string> {
  const [map, setMap] = useState<Record<string, string>>({});

  useEffect(() => {
    categoryApi
      .list(doctype, {
        fields: ['name', labelField],
        filters: { is_active: 1 },
        limit_page_length: 500,
      })
      .then((docs) => {
        const m: Record<string, string> = {};
        docs.forEach((d: any) => {
          if (d.name) m[d.name] = getStreetlightCategoryLabel(d[labelField] || d.name, doctype);
        });
        setMap(m);
      })
      .catch(() => {});
  }, [doctype, labelField]);

  return map;
}
