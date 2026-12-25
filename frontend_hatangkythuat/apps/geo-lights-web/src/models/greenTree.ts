// ========================
// Streetlight Management - Interfaces
// Backward-compatible aliases for legacy imports.
// ========================

export * from './index';

export type GreenTreeAsset = import('./streetlight-mapping').StreetlightMapping;
export type GreenTreeInspection = import('./streetlight-inspection').StreetlightInspection;
export type GreenTreeInspectionAction = import('./streetlight-inspection').StreetlightInspectionImage;
export type GreenTreeIncident = import('./streetlight-incident').StreetlightIncident;
export type GreenTreeIncidentAction = import('./streetlight-incident').StreetlightIncidentAction;
export type GreenTreePlan = import('./streetlight-plan').StreetlightPlan;
export type GreenTreePlanItem = import('./streetlight-plan').StreetlightPlanItem;
export type GreenTreeWorkOrder = import('./streetlight-work-order').StreetlightWorkOrder;
export type GreenTreeWorkOrderAsset = import('./streetlight-work-order').StreetlightWorkOrderAsset;
export type GreenTreeWorkLog = import('./streetlight-work-log').StreetlightWorkLog;
export type GreenTreeAcceptance = import('./streetlight-acceptance').StreetlightAcceptance;
export type GreenTreeSpecies = import('./streetlight-type').StreetlightType;
