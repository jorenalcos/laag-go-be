import { prisma } from "./prisma";

export const DEFAULT_ORGANIZATION_SLUG =
  process.env.DEFAULT_ORGANIZATION_SLUG || "cj-cebu-adventures";

export async function findDefaultOrganization() {
  const organization = await prisma.organization.findUnique({
    where: { slug: DEFAULT_ORGANIZATION_SLUG },
  });

  if (!organization || organization.status !== "ACTIVE") {
    throw new Error("DEFAULT_ORGANIZATION_UNAVAILABLE");
  }

  return organization;
}
