import inventory from "@/data/tool-inventory.json";

export type ToolCategory =
  | "Images"
  | "PDF"
  | "Data"
  | "Developer"
  | "Text"
  | "Design"
  | "Files"
  | "Utilities"
  | "Business"
  | "Social"
  | "Security"
  | "Media";

export type ImplementationStatus =
  | "not-started"
  | "in-progress"
  | "implemented"
  | "tested"
  | "verified"
  | "blocked";

export type Tool = {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: ToolCategory;
  categories?: ToolCategory[];
  icon: string;
  keywords: string[];
  popularity: number;
  featured?: boolean;
  implementationStatus: ImplementationStatus;
  processingMode: "client" | "server" | "hybrid";
  supportedFormats: string[];
  inputTypes: string[];
  outputTypes: string[];
};

export type ToolCategoryInfo = {
  name: ToolCategory;
  slug: string;
  description: string;
  icon: string;
  count: number;
};

const implementedSlugs = new Set([
  "json-formatter", "base64", "base64-decode", "url-encoder", "url-decoder",
  "uuid-generator", "hash-generator", "password-generator", "word-counter",
  "case-converter", "text-cleaner", "duplicate-line-remover", "text-reverser",
  "slug-generator", "percentage-calculator", "age-calculator", "bmi-calculator",
  "discount-calculator", "date-difference", "timestamp-converter", "unix-timestamp",
  "color-converter", "color-tools", "gradient-generator", "qr-generator",
  "qr-code-generator", "pomodoro-timer", "random-token", "csv-to-json",
  "json-to-csv", "regex-tester", "diff-checker", "markdown-editor",
  "photo-editor", "screenshot-studio", "image-compress", "image-convert",
  "image-resize", "remove-metadata", "images-to-pdf", "image-crop",
  "image-rotate", "image-metadata", "image-optimizer", "batch-resize",
  "batch-convert", "batch-compress", "batch-images",
  "pdf-merge", "pdf-split", "pdf-extract", "pdf-delete-pages", "pdf-reorder",
  "pdf-rotate", "pdf-duplicate", "pdf-reverse", "pdf-organizer", "pdf-watermark",
  "pdf-page-numbers", "pdf-inspector", "pdf-page-counter", "pdf-page-dimensions",
  "pdf-size-analyzer",
]);

export const tools: Tool[] = (inventory.uniqueTools as Tool[]).map((tool, index) => ({
  ...tool,
  popularity: 548 - index,
  implementationStatus: implementedSlugs.has(tool.slug) ? "implemented" : "not-started",
}));

export const categoryEntries: Tool[] = (inventory.categoryEntries as Tool[]).map((tool) => ({
  ...tool,
  implementationStatus: implementedSlugs.has(tool.slug) ? "implemented" : "not-started",
}));

export const categories: ToolCategoryInfo[] = inventory.categories as ToolCategoryInfo[];

export const getTool = (id: string) => tools.find((tool) => tool.slug === id);
