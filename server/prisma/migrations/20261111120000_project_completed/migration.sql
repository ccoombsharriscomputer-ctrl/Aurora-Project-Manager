-- A project can be marked completed once every task is Done or N/A (see routes/projects.ts).
ALTER TABLE "Project" ADD COLUMN "completedAt" TIMESTAMP(3);
