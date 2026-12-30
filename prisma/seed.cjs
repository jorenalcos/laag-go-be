
require("dotenv").config();

const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");
const { randomUUID } = require("node:crypto");

const prisma = new PrismaClient();

const permissions = [
  // Dashboard
  ["dashboard:view", "View Dashboard"],

  // Tours
  ["destination:read", "View Destinations"],
  ["destination:manage", "Manage Destinations"],
  ["tour:create", "Create Tours"],
  ["tour:read", "View Tours"],
  ["tour:update", "Update Tours"],
  ["tour:archive", "Archive Tours"],
  ["tour:delete", "Delete Tours"],

  // Itineraries
  ["itinerary:create", "Create Itineraries"],
  ["itinerary:read", "View Itineraries"],
  ["itinerary:update", "Update Itineraries"],
  ["itinerary:archive", "Archive Itineraries"],
  ["itinerary:delete", "Delete Itineraries"],

  // Inquiries
  ["inquiry:create", "Create Inquiries"],
  ["inquiry:read", "View Inquiries"],
  ["inquiry:update", "Update Inquiries"],
  ["inquiry:assign", "Assign Inquiries"],
  ["inquiry:delete", "Delete Inquiries"],

  // Provider Quotes
  ["provider_quote:create", "Create Provider Quotes"],
  ["provider_quote:read", "View Provider Quotes"],
  ["provider_quote:update", "Update Provider Quotes"],
  ["provider_quote:delete", "Delete Provider Quotes"],

  // Quotations
  ["quotation:create", "Create Quotations"],
  ["quotation:read", "View Quotations"],
  ["quotation:update", "Update Quotations"],
  ["quotation:delete", "Delete Quotations"],

  // Bookings
  ["booking:create", "Create Bookings"],
  ["booking:read", "View Bookings"],
  ["booking:update", "Update Bookings"],
  ["booking:assign", "Assign Bookings"],
  ["booking:delete", "Delete Bookings"],

  // Booking Payments
  ["booking:payment:read", "View Booking Payments"],
  ["booking:payment:record", "Record Booking Payments"],
  ["booking:payment:void", "Void Booking Payments"],

  // Guest Itineraries
  ["guest_itinerary:create", "Create Guest Itineraries"],
  ["guest_itinerary:read", "View Guest Itineraries"],
  ["guest_itinerary:update", "Update Guest Itineraries"],
  ["guest_itinerary:delete", "Delete Guest Itineraries"],

  // Commissions
  ["commission:read", "View Commissions"],
  ["commission:manage", "Manage Commissions"],

  // Users and roles
  ["user:read", "View Users"],
  ["user:manage", "Manage Users"],
  ["role:read", "View Roles"],
  ["role:manage", "Manage Roles"],

  // Settings
  ["settings:read", "View Settings"],
  ["settings:manage", "Manage Settings"],
];

const ADMIN_PERMISSIONS = permissions.map(([code]) => code);

const MANAGER_PERMISSIONS = permissions
  .map(([code]) => code)
  .filter((code) => {
    // No deletion permissions.
    if (code.endsWith(":delete")) return false;

    // No user or role administration.
    if (code.startsWith("user:")) return false;
    if (code.startsWith("role:")) return false;

    // Managers can view settings, but cannot change them.
    if (code === "settings:manage") return false;

    return true;
  });

const OPERATOR_PERMISSIONS = [
  "dashboard:view",

  "tour:read",
  "itinerary:read",

  "inquiry:read",
  "inquiry:update",

  "provider_quote:create",
  "provider_quote:read",
  "provider_quote:update",

  "quotation:create",
  "quotation:read",
  "quotation:update",

  "booking:read",
  "booking:payment:read",

  "guest_itinerary:create",
  "guest_itinerary:read",
  "guest_itinerary:update",
];

const roles = [
  {
    code: "ADMIN",
    name: "Administrator",
    description: "Full system access, including user and role administration.",
    dataScope: "ALL",
    permissions: ADMIN_PERMISSIONS,
  },
  {
    code: "MANAGER",
    name: "Manager",
    description: "Manages operational features and all records without deletion or role administration.",
    dataScope: "ALL",
    permissions: MANAGER_PERMISSIONS,
  },
  {
    code: "OPERATOR",
    name: "Operator",
    description: "Works with assigned operational records only.",
    dataScope: "ASSIGNED",
    permissions: OPERATOR_PERMISSIONS,
  },
  {
    code: "TRAVELER",
    name: "Traveler",
    description: "Public marketplace account without operational permissions.",
    dataScope: "ASSIGNED",
    permissions: [],
  },
];

async function seedPermissions(db = prisma) {
  const permissionMap = new Map();

  for (const [code, name] of permissions) {
    const permission = await db.permission.upsert({
      where: { code },
      update: {
        name,
        updatedAt: new Date(),
      },
      create: {
        id: randomUUID(),
        code,
        name,
        updatedAt: new Date(),
      },
    });

    permissionMap.set(code, permission);
  }

  console.log(`Seeded ${permissionMap.size} permissions.`);

  return permissionMap;
}

async function seedRoles(permissionMap, db = prisma) {
  const roleMap = new Map();

  for (const roleData of roles) {
    const { permissions: rolePermissions, ...roleFields } = roleData;

    const role = await db.role.upsert({
      where: { code: roleFields.code },
      update: {
        name: roleFields.name,
        description: roleFields.description,
        dataScope: roleFields.dataScope,
        isSystem: true,
        updatedAt: new Date(),
      },
      create: {
        id: randomUUID(),
        ...roleFields,
        isSystem: true,
        updatedAt: new Date(),
      },
    });

    roleMap.set(role.code, role);

    const desiredPermissions = new Set(rolePermissions);

    const existingRolePermissions = await db.rolePermission.findMany({
      where: { roleId: role.id },
      include: {
        Permission: {
          select: { code: true },
        },
      },
    });

    const stalePermissionIds = existingRolePermissions
      .filter(
        (item) => !desiredPermissions.has(item.Permission.code)
      )
      .map((item) => item.permissionId);

    if (stalePermissionIds.length > 0) {
      await db.rolePermission.deleteMany({
        where: {
          roleId: role.id,
          permissionId: { in: stalePermissionIds },
        },
      });
    }

    for (const permissionCode of rolePermissions) {
      const permission = permissionMap.get(permissionCode);

      if (!permission) {
        throw new Error(
          `Permission not found: ${permissionCode}`
        );
      }

      await db.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId: permission.id,
          },
        },
        update: {},
        create: {
          id: randomUUID(),
          roleId: role.id,
          permissionId: permission.id,
        },
      });
    }

    console.log(`Seeded role: ${role.code}`);
  }

  return roleMap;
}

async function seedOrganization() {
  const slug =
    process.env.DEFAULT_ORGANIZATION_SLUG ||
    "cj-cebu-adventures";

  const organization = await prisma.organization.upsert({
    where: { slug },
    update: {
      name: "CJ Cebu Adventures",
      status: "ACTIVE",
      type: "TOUR_OPERATOR",
      updatedAt: new Date(),
    },
    create: {
      id: randomUUID(),
      name: "CJ Cebu Adventures",
      slug,
      type: "TOUR_OPERATOR",
      status: "ACTIVE",
      updatedAt: new Date(),
    },
  });

  console.log(`Seeded organization: ${organization.name}`);

  return organization;
}

async function seedAdmin(role, organization) {
  const name = process.env.SEED_ADMIN_NAME;
  const email = process.env.SEED_ADMIN_EMAIL;
  const password = process.env.SEED_ADMIN_PASSWORD;

  if (!name || !email || !password) {
    throw new Error(
      "Missing SEED_ADMIN_NAME, SEED_ADMIN_EMAIL, or SEED_ADMIN_PASSWORD in .env"
    );
  }

  if (password.length < 12) {
    throw new Error(
      "SEED_ADMIN_PASSWORD must contain at least 12 characters."
    );
  }

  const existingAdmin = await prisma.user.findUnique({
    where: { email },
  });

  const passwordHash = await bcrypt.hash(password, 12);

  const admin = await prisma.user.upsert({
    where: { email },
    update: {
      name,
      status: "ACTIVE",
      roleId: role.id,
      updatedAt: new Date(),
    },
    create: {
      id: randomUUID(),
      name,
      email,
      passwordHash,
      status: "ACTIVE",
      roleId: role.id,
      updatedAt: new Date(),
    },
  });

  await prisma.organizationMember.upsert({
    where: {
      userId_organizationId: {
        userId: admin.id,
        organizationId: organization.id,
      },
    },
    update: {
      role: "OWNER",
      updatedAt: new Date(),
    },
    create: {
      id: randomUUID(),
      userId: admin.id,
      organizationId: organization.id,
      role: "OWNER",
      updatedAt: new Date(),
    },
  });

  console.log(`Seeded administrator: ${admin.email}`);

  return admin;
}

async function main() {
  console.log("Starting LaagGo database seeding...");

  const permissionMap = await seedPermissions();

  const roleMap = await seedRoles(permissionMap);

  const organization = await seedOrganization();

  await seedAdmin(
    roleMap.get("ADMIN"),
    organization
  );

  console.log("LaagGo database seeding completed successfully.");
}

if (require.main === module) {
  main()
    .catch((error) => {
      console.error("Database seeding failed:", error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}

module.exports = { roles, seedPermissions, seedRoles };
