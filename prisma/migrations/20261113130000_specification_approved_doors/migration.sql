-- Door marks of a specification draft that were approved individually.
ALTER TABLE "Specification" ADD COLUMN "approvedRefs" TEXT[] DEFAULT ARRAY[]::TEXT[];
