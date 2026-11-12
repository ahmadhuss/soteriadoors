-- Currency is US dollars.
ALTER TABLE "ProjectCostEstimate" ALTER COLUMN "currency" SET DEFAULT 'USD';
ALTER TABLE "Quotation" ALTER COLUMN "currency" SET DEFAULT 'USD';
UPDATE "ProjectCostEstimate" SET "currency" = 'USD' WHERE "currency" = 'NZD';
UPDATE "Quotation" SET "currency" = 'USD' WHERE "currency" = 'NZD';
