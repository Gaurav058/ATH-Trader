UPDATE "User" SET "twoFactorEnabled" = false, "twoFactorSecret" = '' WHERE "twoFactorEnabled" = true;
SELECT "email", "twoFactorEnabled" FROM "User";
