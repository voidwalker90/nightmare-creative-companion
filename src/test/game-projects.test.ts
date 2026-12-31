import { describe, expect, it } from "vitest";
import { savedGameSchema } from "@/lib/game-projects";

const playableHtml =
  "<!doctype html><html><head><style>body{background:#080612;color:white}</style></head><body><canvas id=\"game\"></canvas><script>function startGame(){document.querySelector('#game').textContent='Play';}startGame();</script></body></html>";

describe("saved game project format", () => {
  it("accepts playable 2D and 3D projects", () => {
    const project = {
      version: 1,
      title: "Neon Quest",
      summary: "A short quest.",
      dimension: "2d",
      html: playableHtml,
      published: false,
      updatedAt: new Date(0).toISOString(),
    };

    expect(savedGameSchema.parse(project).title).toBe("Neon Quest");
    expect(savedGameSchema.parse({ ...project, dimension: "3d" }).dimension).toBe("3d");
  });

  it("rejects non-playable or malformed projects before saving", () => {
    const project = {
      version: 1,
      title: "Broken",
      summary: "Missing game logic.",
      dimension: "2d",
      html: "<html><body>Not a game</body></html>",
      published: false,
      updatedAt: new Date(0).toISOString(),
    };

    expect(() => savedGameSchema.parse(project)).toThrow(
      "Game source must include playable logic.",
    );
    expect(() => savedGameSchema.parse({ ...project, dimension: "4d" })).toThrow();
  });
});
