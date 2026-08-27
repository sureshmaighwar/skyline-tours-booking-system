import {
  getPublicRoomTitle,
  getPublicRoomTypeLabel,
} from "@/utils/roomDisplay";

describe("roomDisplay", () => {
  it("uses room_name for public title and never room_number", () => {
    const title = getPublicRoomTitle({
      room_name: "Single room with private bathroom",
      room_number: "S01",
      room_type: { id: 1, type: "Single" },
    });
    expect(title).toBe("Single room with private bathroom");
    expect(title).not.toContain("S01");
    expect(title).not.toMatch(/Room S01/);
  });

  it("falls back to type room when name is empty", () => {
    expect(
      getPublicRoomTitle({
        room_name: "",
        room_number: "101",
        room_type_name: "Single",
      })
    ).toBe("Single room");
  });

  it("prefers API display_name when present", () => {
    expect(
      getPublicRoomTitle({
        display_name: "Catalog label",
        room_name: "Ignored",
        room_number: "D01",
      })
    ).toBe("Catalog label");
  });

  it("never returns Type null for type label", () => {
    expect(
      getPublicRoomTypeLabel({
        room_name: "Suite",
        room_number: "101",
        room_type: null as unknown as undefined,
      })
    ).toBe("");
    expect(getPublicRoomTypeLabel({ room_number: "101", room_type_name: "Twin", room_name: null })).toBe("Twin");
  });
});
