import { describe, expect, it } from "vitest";

import { createInquirySchema } from "../../src/modules/inquiries/inquiry.validation";

describe("Public inquiry validation", () => {
  const inquiry = {
    guestName: "Taylor Guest",
    guestEmail: "taylor@example.com",
    itinerary: {
      type: "TEMPLATE",
      templateId: "published-itinerary",
      name: "Long Cebu Journey",
      durationDays: 365,
    },
  };

  it("accepts published itinerary requests up to the template duration limit", () => {
    expect(createInquirySchema.safeParse(inquiry).success).toBe(true);
  });

  it("rejects itinerary requests beyond the template duration limit", () => {
    const result = createInquirySchema.safeParse({
      ...inquiry,
      itinerary: { ...inquiry.itinerary, durationDays: 366 },
    });

    expect(result.success).toBe(false);
  });
});
