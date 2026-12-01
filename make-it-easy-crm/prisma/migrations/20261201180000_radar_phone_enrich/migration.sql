-- Radar: teléfonos desde la web del negocio y desde Google Places (New)

ALTER TABLE "radar_businesses" ADD COLUMN "phoneSource" TEXT NOT NULL DEFAULT '';
ALTER TABLE "radar_businesses" ADD COLUMN "googlePlaceId" TEXT NOT NULL DEFAULT '';
ALTER TABLE "radar_businesses" ADD COLUMN "googleRating" REAL;
ALTER TABLE "radar_businesses" ADD COLUMN "googleReviews" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "radar_businesses" ADD COLUMN "googleMatchStatus" TEXT NOT NULL DEFAULT '';
ALTER TABLE "radar_businesses" ADD COLUMN "googleMatchedAt" DATETIME;

CREATE TABLE "radar_usage_day" (
    "day" TEXT NOT NULL PRIMARY KEY,
    "placesCalls" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" DATETIME NOT NULL
);
