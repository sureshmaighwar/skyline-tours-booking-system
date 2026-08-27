import { isAllowedExternalImageUrl, resolveRoomImageUrls } from "@/utils/mediaUrl";

jest.mock("@/services/api", () => ({
  getApiBaseUrlResolved: () => "http://127.0.0.1:8000/api",
}));

describe("mediaUrl", () => {
  it("allows localhost media URLs after resolve", () => {
    const urls = resolveRoomImageUrls(["/media/rooms/test.jpg"]);
    expect(urls.length).toBe(1);
    expect(urls[0]).toContain("127.0.0.1:8000/media/rooms/test.jpg");
  });

  it("allows absolute URLs on API origin host", () => {
    expect(isAllowedExternalImageUrl("http://127.0.0.1:8000/media/rooms/x.jpg")).toBe(true);
    expect(isAllowedExternalImageUrl("http://localhost:8000/media/x.jpg")).toBe(true);
  });

  it("still blocks unknown external hosts", () => {
    expect(isAllowedExternalImageUrl("https://evil.example.com/x.jpg")).toBe(false);
  });

  it("keeps trusted CDN hosts", () => {
    expect(isAllowedExternalImageUrl("https://images.unsplash.com/photo-1.jpg")).toBe(true);
  });
});
