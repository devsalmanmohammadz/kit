import { describe, expect, it } from "vitest";
import inventory from "../data/tool-inventory.json";
import { categories, tools } from "./tools";

describe("ALLKIT inventory", () => {
  it("contains exactly 697 category entries and 548 unique tools", () => {
    expect(inventory.categoryEntries).toHaveLength(697);
    expect(inventory.uniqueTools).toHaveLength(548);
  });

  it("matches all exact category counts", () => {
    expect(categories.map((category) => [category.name, category.count])).toEqual([
      ["Images", 99],
      ["PDF", 62],
      ["Data", 38],
      ["Developer", 134],
      ["Text", 69],
      ["Design", 45],
      ["Files", 17],
      ["Utilities", 91],
      ["Business", 32],
      ["Social", 33],
      ["Security", 36],
      ["Media", 41],
    ]);
  });

  it("does not create a Career category", () => {
    expect(categories.some((category) => category.name.toLowerCase() === "career")).toBe(false);
  });

  it("marks the first implemented image batch correctly", () => {
    const slugs = [
      "photo-editor", "screenshot-studio", "image-compress", "image-convert",
      "image-resize", "remove-metadata", "images-to-pdf", "image-crop",
      "image-rotate", "image-metadata", "image-optimizer", "batch-resize",
      "batch-convert", "batch-compress", "batch-images",
    ];
    slugs.forEach((slug) => {
      expect(tools.find((tool) => tool.slug === slug)?.implementationStatus).toBe("implemented");
    });
  });

  it("marks the first implemented PDF batch correctly", () => {
    const slugs = [
      "pdf-merge", "pdf-split", "pdf-extract", "pdf-delete-pages", "pdf-reorder",
      "pdf-rotate", "pdf-duplicate", "pdf-reverse", "pdf-organizer", "pdf-watermark",
      "pdf-page-numbers", "pdf-inspector", "pdf-page-counter", "pdf-page-dimensions",
      "pdf-size-analyzer",
    ];
    slugs.forEach((slug) => {
      expect(tools.find((tool) => tool.slug === slug)?.implementationStatus).toBe("implemented");
    });
  });
});
