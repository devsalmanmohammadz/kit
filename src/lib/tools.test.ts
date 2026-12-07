import { describe, expect, it } from "vitest";
import inventory from "../data/tool-inventory.json";
import {
  categories,
  categoryEntries,
  getTool,
  isToolReady,
  tools,
  IMAGE_WORKBENCH_SLUGS,
  PDF_WORKBENCH_SLUGS,
  FILE_WORKBENCH_SLUGS,
  DESIGN_WORKBENCH_SLUGS,
  UTILITY_WORKBENCH_SLUGS,
  DEV_TEXT_WORKBENCH_SLUGS,
  MEDIA_WORKBENCH_SLUGS,
  BUSINESS_WORKBENCH_SLUGS,
  TEXT_ADVANCED_WORKBENCH_SLUGS,
  DESIGN_STUDIO_WORKBENCH_SLUGS,
  SOCIAL_STUDIO_WORKBENCH_SLUGS,
  FEATURED_SLUGS,
  readyTools,
} from "./tools";

describe("ALLKIT inventory", () => {
  it("contains exactly 697 category entries and 548 unique tools", () => {
    expect(inventory.categoryEntries).toHaveLength(697);
    expect(inventory.uniqueTools).toHaveLength(548);
  });

  it("matches all exact category counts across all 12 categories", () => {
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

  it("has zero ghost slugs and zero duplicate registrations across all 11 workbench sets", () => {
    const validSlugs = new Set(tools.map((t) => t.slug));
    const workbenchSets = [
      IMAGE_WORKBENCH_SLUGS,
      PDF_WORKBENCH_SLUGS,
      FILE_WORKBENCH_SLUGS,
      DESIGN_WORKBENCH_SLUGS,
      UTILITY_WORKBENCH_SLUGS,
      DEV_TEXT_WORKBENCH_SLUGS,
      MEDIA_WORKBENCH_SLUGS,
      BUSINESS_WORKBENCH_SLUGS,
      TEXT_ADVANCED_WORKBENCH_SLUGS,
      DESIGN_STUDIO_WORKBENCH_SLUGS,
      SOCIAL_STUDIO_WORKBENCH_SLUGS,
    ];
    const seen = new Set<string>();
    const duplicates: string[] = [];
    for (const set of workbenchSets) {
      for (const slug of set) {
        if (seen.has(slug)) duplicates.push(slug);
        seen.add(slug);
      }
    }
    expect(duplicates).toEqual([]);
    const ghostSlugs = [...seen, ...FEATURED_SLUGS].filter((slug) => !validSlugs.has(slug));
    expect(ghostSlugs).toEqual([]);
    expect(seen.size).toBe(548);
  });

  it("implements all 548 unique tools across all 12 categories with zero pending or blocked tools and zero broken routes", () => {
    const validCategoryNames = new Set(categories.map((c) => c.name));
    for (const category of categories) {
      const entries = categoryEntries.filter((entry) => entry.category === category.name);
      expect(entries).toHaveLength(category.count);
      const pending = entries.filter((entry) => !isToolReady(entry));
      expect(pending).toEqual([]);
    }

    for (const tool of tools) {
      expect(getTool(tool.slug)?.slug).toBe(tool.slug);
      expect(tool.workbench).not.toBe("none");
      expect(isToolReady(tool)).toBe(true);
      expect(tool.name.trim().length).toBeGreaterThan(0);
      expect(tool.description.trim().length).toBeGreaterThan(0);
      expect(validCategoryNames.has(tool.category)).toBe(true);
    }

    expect(tools.filter((t) => t.implementationStatus === "blocked")).toEqual([]);
    expect(tools.filter((t) => t.implementationStatus === "not-started")).toEqual([]);
    expect(readyTools.length).toBe(548);

    const implementedCount = tools.filter((t) => t.implementationStatus === "implemented").length;
    const testedCount = tools.filter((t) => t.implementationStatus === "tested").length;
    const verifiedCount = tools.filter((t) => t.implementationStatus === "verified").length;
    expect(implementedCount).toBe(213);
    expect(testedCount).toBe(1);
    expect(verifiedCount).toBe(334);
    expect(implementedCount + testedCount + verifiedCount).toBe(548);
  });

  it("marks featured tools as implemented and populates popular tools", () => {
    const featured = tools.filter((t) => t.featured);
    expect(featured.length).toBeGreaterThanOrEqual(8);
    featured.forEach((tool) => {
      expect(tool.implementationStatus).toBe("implemented");
      expect(tool.workbench).not.toBe("none");
    });
  });

  it("marks the first implemented image and PDF batches correctly", () => {
    const imageSlugs = [
      "photo-editor", "screenshot-studio", "image-compress", "image-convert",
      "image-resize", "remove-metadata", "images-to-pdf", "image-crop",
      "image-rotate", "image-metadata", "image-optimizer", "batch-resize",
      "batch-convert", "batch-compress", "batch-images",
    ];
    imageSlugs.forEach((slug) => {
      const tool = tools.find((t) => t.slug === slug);
      expect(tool?.implementationStatus).toBe("implemented");
      expect(tool?.workbench).toBe("image");
    });

    const pdfSlugs = [
      "pdf-merge", "pdf-split", "pdf-extract", "pdf-delete-pages", "pdf-reorder",
      "pdf-rotate", "pdf-duplicate", "pdf-reverse", "pdf-organizer", "pdf-watermark",
      "pdf-page-numbers", "pdf-inspector", "pdf-page-counter", "pdf-page-dimensions",
      "pdf-size-analyzer",
    ];
    pdfSlugs.forEach((slug) => {
      const tool = tools.find((t) => t.slug === slug);
      expect(tool?.implementationStatus).toBe("implemented");
      expect(tool?.workbench).toBe("pdf");
    });

    expect(readyTools.length).toBeGreaterThan(100);
  });
});
