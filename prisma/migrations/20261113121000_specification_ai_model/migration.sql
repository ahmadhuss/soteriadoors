-- Records which AI model produced an AI-assisted draft (null for rule-based extraction).
ALTER TABLE "Specification" ADD COLUMN "aiModel" TEXT;
