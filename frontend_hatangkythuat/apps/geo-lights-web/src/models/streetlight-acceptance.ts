export type AcceptanceResult = 'Pass' | 'Conditional Pass' | 'Fail';

export interface StreetlightAcceptance {
  name?: string;
  acceptance_code: string;
  work_order?: string;
  acceptance_date?: string;
  accepted_by?: string;
  acceptance_unit?: string;
  acceptance_result?: AcceptanceResult;
  acceptance_note?: string;
  rework_required?: boolean;
  rework_note?: string;
  close_work_order?: boolean;
}
