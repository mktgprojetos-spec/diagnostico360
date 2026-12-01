import { describe, expect, it } from "vitest";
import { videoEmbedUrl } from "@shared/video";

describe("videoEmbedUrl", () => {
  it("converte links comuns", () => {
    expect(videoEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0");
    expect(videoEmbedUrl("https://youtu.be/dQw4w9WgXcQ?si=abc")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0");
    expect(videoEmbedUrl("https://youtube.com/shorts/dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0");
    expect(videoEmbedUrl("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view?usp=sharing")).toBe("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/preview");
    expect(videoEmbedUrl("https://www.loom.com/share/0123456789abcdef")).toBe("https://www.loom.com/embed/0123456789abcdef");
    expect(videoEmbedUrl("https://vimeo.com/123456789")).toBe("https://player.vimeo.com/video/123456789");
  });
  it("recusa links inválidos ou inseguros", () => {
    expect(videoEmbedUrl("http://youtube.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(videoEmbedUrl("javascript:alert(1)")).toBeNull();
    expect(videoEmbedUrl("https://exemplo.com/video.mp4")).toBeNull();
    expect(videoEmbedUrl("")).toBeNull();
  });
});
