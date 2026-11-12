-- Neutral, production-style names for the extraction and quotation modes.
ALTER TYPE "ExtractionMode" RENAME VALUE 'DEMO' TO 'RULE_BASED';
ALTER TYPE "QuotationMode" RENAME VALUE 'MOCK' TO 'LOCAL';
