import { formatRoomSaveError } from "./roomFormUtils";

describe("formatRoomSaveError", () => {
  it("replaces Django debug HTML with a friendly maintenance message", () => {
    const err = {
      response: {
        data: "<!DOCTYPE html><html>ProgrammingError at /api/admin/rooms/23/\nrelation \"maintenance_schedule\" does not exist",
        status: 500,
      },
    };
    const msg = formatRoomSaveError(err);
    expect(typeof msg).toBe("string");
    expect(msg).toContain("maintenance");
    expect(msg).not.toContain("ProgrammingError at");
  });

  it("uses API JSON message when present", () => {
    const err = {
      response: {
        data: {
          success: false,
          message: "Cannot delete this room while bookings or other records still reference it.",
        },
        status: 409,
      },
    };
    expect(formatRoomSaveError(err)).toContain("bookings");
  });
});
