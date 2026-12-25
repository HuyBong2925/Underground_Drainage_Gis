import { useState, useEffect } from 'react';
import { categoryApi } from '@/lib/services/greenTreeApi';

/**
 * Load a name→label map for a Frappe category doctype.
 * e.g. useCategoryMap('Incident Type', 'incident_type')
 * returns { 'Leaning Tree': 'Cây nghiêng', ... }
 */
export function useCategoryMap(
  doctype: string,
  labelField: string,
  filters?: Record<string, any>
): Record<string, string> {
  const [map, setMap] = useState<Record<string, string>>({});

  useEffect(() => {
    const activeFilters = filters !== undefined ? filters : { is_active: 1 };
    categoryApi
      .list(doctype, {
        fields: ['name', labelField, 'display_name_vi'],
        filters: activeFilters,
        limit_page_length: 500,
      })
      .then((docs) => {
        const m: Record<string, string> = {};
        docs.forEach((d: any) => {
          const val = d.display_name_vi || d[labelField] || d.name;
          if (d.name) m[d.name] = val;
          if (d[labelField]) m[d[labelField]] = val;
        });
        setMap(m);
      })
      .catch(() => {});
  }, [doctype, labelField, JSON.stringify(filters)]);

  return map;
}
