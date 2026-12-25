import { useCategoryMap } from './useCategoryMap';

/**
 * Load a name→label map for a drainage category DocType.
 * Prefers display_name_vi (Vietnamese) over the original labelField.
 */
export function useDrainageCategoryMap(
  doctype: string,
  labelField: string
): Record<string, string> {
  // Empty filters object ensures no default is_active filter is applied,
  // matching original useDrainageCategoryMap behavior.
  return useCategoryMap(doctype, labelField, {});
}
