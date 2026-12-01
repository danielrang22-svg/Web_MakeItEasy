-- Lista de prospección: código estable de lead y campos de seguimiento

ALTER TABLE "radar_leads" ADD COLUMN "code" TEXT NOT NULL DEFAULT '';
ALTER TABLE "radar_leads" ADD COLUMN "nextAction" TEXT NOT NULL DEFAULT '';
ALTER TABLE "radar_leads" ADD COLUMN "lastContactAt" DATETIME;
ALTER TABLE "radar_leads" ADD COLUMN "linearIssue" TEXT NOT NULL DEFAULT '';

CREATE INDEX "radar_leads_ownerEmail_code_idx" ON "radar_leads"("ownerEmail", "code");
