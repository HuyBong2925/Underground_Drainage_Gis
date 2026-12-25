CREATE EXTENSION IF NOT EXISTS postgis;
ALTER TABLE "tabPlanning Area" 
ADD COLUMN "geom" geometry(Geometry, 4326);

CREATE INDEX "idx_tabPlanning_Area_geom" ON "tabPlanning Area" USING GIST ("geom");

ALTER TABLE "tabModel3D App" 
ADD COLUMN "geom" geometry(Geometry, 4326);

CREATE INDEX "idx_tabModel3D_App_geom" ON "tabModel3D App" USING GIST ("geom");

ALTER TABLE "tabAdministrative Unit" 
ADD COLUMN "geom" geometry(Geometry, 4326);

CREATE INDEX "idx_tabAdministrative_Unit_geom" ON "tabAdministrative Unit" USING GIST ("geom");